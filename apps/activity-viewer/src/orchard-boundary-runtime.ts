// The Orchard work inside the Viewer's boundary: it opens the kept values as viewing keys, scans the
// pool pages the page fetches for it, and keeps every key until its scan ends or the page cancels,
// releases or clears them, or prepares other keys.
import { isPrivateMaterialError } from "@ckd/secret-boundary/private-material-error.js";
import type { ShieldedActivityLedger } from "@ckd/dash-network/activity.js";
import type { OrchardViewingCapability } from "@ckd/dash-network/viewing-capability.js";
import type {
  ActivitySnapshot,
  ShieldedPage,
  ShieldedPageSource,
  ViewerNetwork,
} from "@ckd/dash-network/types.js";
import { readShieldedPageWire } from "@ckd/dash-network/shielded-page-wire.js";
import {
  checkPageKeyByKey,
  type ShieldedKeyTurns,
} from "@ckd/dash-network/shielded-stream-policy.js";
import { networkBoundaryClient } from "@ckd/network-boundary/client.js";
import { runDashOrchardActivity, type OrchardScanView } from "./dash-orchard-activity.js";
import { openOrchardInput } from "./orchard-input.js";
import {
  boundedMessage,
  SINGLE_INPUT_ID,
  type OrchardKeyMode,
  type OrchardRefusal,
  type OrchardSelfTestOutcome,
} from "./orchard-boundary-protocol.js";

/** The library code the runtime runs, passed in so that a test can run it without WASM. */
export interface OrchardRuntimeDependencies {
  ShieldedActivityLedger: typeof import("@ckd/dash-network/activity.js").ShieldedActivityLedger;
  normalizeViewingKey: typeof import("@ckd/dash-network/viewing-key.js").normalizeViewingKey;
  assertCanonicalViewingKey: typeof import("@ckd/dash-network/orchard-scanner.js").assertCanonicalViewingKey;
  scanEncryptedPage: typeof import("@ckd/dash-network/orchard-scanner.js").scanEncryptedPage;
  streamShieldedPages: typeof import("@ckd/dash-network/shielded-stream-policy.js").streamShieldedPages;
  runOrchardRuntimeSelfTest: typeof import("@ckd/dash-network/orchard-scanner.js").runOrchardRuntimeSelfTest;
  /** Fetches one verified page through the network port; never given key material. */
  fetchPage(
    network: ViewerNetwork,
    position: bigint,
    count: number,
    signal: AbortSignal,
  ): Promise<ShieldedPage>;
  pageSize: number;
  emptyConfirmations: number;
  maxPagesPerScan: number;
  /** A turn of the event loop, taken between two pages and between two keys' checks of a page. */
  yieldTurn: () => Promise<void>;
}

/** A kept value of a field: the single field's, or a batch line's with its input id. */
export interface KeptValue {
  readonly input: string;
  readonly value: string;
}

interface PreparedKey {
  readonly input: string;
  readonly key: OrchardViewingCapability;
  readonly ledger: ShieldedActivityLedger;
}

/** What a batch scan hands back: a snapshot per key that did not fail. */
export interface OrchardBatchOutcome {
  complete: boolean;
  snapshots: Array<{ input: string; snapshot: ActivitySnapshot }>;
}

/**
 * Fetches pool pages through the boundary's network port and reads each back with its checks; the
 * request names the network, a pool position and a count, nothing else.
 */
export function networkPortPages(port: MessagePort): OrchardRuntimeDependencies["fetchPage"] {
  const network = networkBoundaryClient(port);
  return async (name, position, count, signal) =>
    readShieldedPageWire(
      await network.shieldedPage(name, position.toString(), count, signal),
      count,
    );
}

/**
 * The outcome of `run`, the Orchard WASM's known answers, as the boundary reports it: a failure's
 * message is cut where it is made, so that the page never refuses the report for its length.
 */
export function orchardSelfTestOutcome(
  run: OrchardRuntimeDependencies["runOrchardRuntimeSelfTest"],
): OrchardSelfTestOutcome {
  try {
    const report = run();
    return { passed: report.passed, checks: report.checks, message: "" };
  } catch (cause) {
    return { passed: false, checks: [], message: boundedMessage(cause) };
  }
}

const cancelledError = (): DOMException =>
  new DOMException("Viewer query cancelled.", "AbortError");
/** The refusal of a scan without a prepared key. */
const NO_PREPARED_KEY = "No Orchard viewing key was prepared.";
/** The refusal of a scan whose keys another scan uses: only a page that breaks its order asks. */
const KEY_IN_USE = "Another scan is using this Orchard viewing key.";

export class OrchardBoundaryRuntime {
  readonly #dependencies: OrchardRuntimeDependencies;
  #prepared: PreparedKey[] = [];
  /** The prepared keys a scan uses now: each key is scanned once. */
  readonly #scanning = new Set<PreparedKey>();
  #controller = new AbortController();

  constructor(dependencies: OrchardRuntimeDependencies) {
    this.#dependencies = dependencies;
  }

  /** The Orchard WASM's known answers, run again for the page's full self-test. */
  selfTest(): OrchardSelfTestOutcome {
    return orchardSelfTestOutcome(this.#dependencies.runOrchardRuntimeSelfTest);
  }

  /**
   * Opens each kept value of a screened scope as a viewing key for `network`, unless `mode` is
   * `none`. The keys prepared before are dropped, and a scan still running with them stops at its
   * next step. The single field's failure, and private material anywhere, throw; a batch line that
   * is no valid key is refused by message.
   */
  prepare(
    kept: readonly KeptValue[],
    mode: OrchardKeyMode | "none",
    network: ViewerNetwork,
    scope: "single" | "batch",
  ): { prepared: string[]; refused: OrchardRefusal[] } {
    this.release();
    this.#controller = new AbortController();
    if (mode === "none") return { prepared: [], refused: [] };
    const refused: OrchardRefusal[] = [];
    for (const { input, value } of kept) {
      try {
        const key = openOrchardInput(value, mode, network, {
          normalize: this.#dependencies.normalizeViewingKey,
          canonical: this.#dependencies.assertCanonicalViewingKey,
        });
        this.#prepared.push({
          input,
          key,
          ledger: new this.#dependencies.ShieldedActivityLedger(key.kind),
        });
      } catch (cause) {
        if (scope === "single" || isPrivateMaterialError(cause)) {
          this.release();
          throw cause;
        }
        refused.push({ input, message: boundedMessage(cause) });
      }
    }
    return { prepared: this.#prepared.map(({ input }) => input), refused };
  }

  /**
   * Scans with the single field's prepared key, showing the single lookup's progress. The key stays
   * among the prepared ones while it scans, so that Cancel, Clear, a release or the next prepare
   * drop it and stop the scan; the scan disposes it when it ends, and removes it from the list it
   * is in, which keys prepared since keep. A key that a scan uses already is refused.
   */
  async scanSingle(network: ViewerNetwork, view: OrchardScanView): Promise<void> {
    const prepared = this.#prepared.find(({ input }) => input === SINGLE_INPUT_ID);
    if (prepared === undefined) throw new Error(NO_PREPARED_KEY);
    if (this.#scanning.has(prepared)) throw new Error(KEY_IN_USE);
    const list = this.#prepared;
    this.#scanning.add(prepared);
    try {
      await this.#scanSingle(prepared, network, view);
    } finally {
      this.#scanning.delete(prepared);
      const at = list.indexOf(prepared);
      if (at >= 0) list.splice(at, 1);
    }
  }

  async #scanSingle(
    prepared: PreparedKey,
    network: ViewerNetwork,
    view: OrchardScanView,
  ): Promise<void> {
    const signal = this.#controller.signal;
    await runDashOrchardActivity(
      {
        view,
        ShieldedActivityLedger: this.#dependencies.ShieldedActivityLedger,
        source: this.#source(network, signal),
        streamPages: this.#dependencies.streamShieldedPages,
        scanEncryptedPage: this.#dependencies.scanEncryptedPage,
        emptyConfirmations: this.#dependencies.emptyConfirmations,
        maxPagesPerScan: this.#dependencies.maxPagesPerScan,
        pageSize: this.#dependencies.pageSize,
        cancelled: () => signal.aborted,
        checkCancellation: () => {
          if (signal.aborted) throw cancelledError();
        },
        yieldTurn: this.#dependencies.yieldTurn,
      },
      network,
      prepared.key,
    );
  }

  /**
   * Scans the pool once for every prepared batch key: each verified page is fetched once and tried
   * with every key that has not failed, one key per turn, and with none after a Cancel, a Clear or
   * a release. A key that fails is reported through `failedKey` and dropped; when all have failed
   * the scan stops with the first failure. `advanced` gives the texts and page diagnostics of a
   * batch of one chosen type, as against a mixed batch. The keys this scan uses are dropped when it
   * ends, however it ends; keys prepared since (after a Cancel) stay. A scan without a prepared key,
   * or of keys that a scan uses already, is refused.
   */
  async scanBatch(
    network: ViewerNetwork,
    view: OrchardScanView,
    advanced: boolean,
    failedKey: (refusal: OrchardRefusal) => void,
  ): Promise<OrchardBatchOutcome> {
    const prepared = this.#prepared;
    if (prepared.length === 0) throw new Error(NO_PREPARED_KEY);
    if (prepared.some((item) => this.#scanning.has(item))) throw new Error(KEY_IN_USE);
    for (const item of prepared) this.#scanning.add(item);
    try {
      return await this.#scanPrepared(prepared, network, view, advanced, failedKey);
    } finally {
      for (const item of prepared) {
        this.#scanning.delete(item);
        item.key.dispose();
      }
      if (this.#prepared === prepared) this.#prepared = [];
    }
  }

  async #scanPrepared(
    prepared: readonly PreparedKey[],
    network: ViewerNetwork,
    view: OrchardScanView,
    advanced: boolean,
    failedKey: (refusal: OrchardRefusal) => void,
  ): Promise<OrchardBatchOutcome> {
    const signal = this.#controller.signal;
    const turns: ShieldedKeyTurns = {
      yieldTurn: this.#dependencies.yieldTurn,
      isCancelled: () => signal.aborted,
    };
    const failed = new Set<string>();
    let firstScanFailure: unknown;
    const count = prepared.length.toLocaleString();
    view.setStatus(
      advanced
        ? `Connecting once to scan the Orchard pool for ${count} viewing key(s)…`
        : `Connecting once to scan Orchard for ${count} detected viewing key(s)…`,
    );
    if (advanced)
      view.setDiagnosticDetail(
        "Every viewing key was validated locally. Verified encrypted pool pages are fetched once and reused across the batch.",
      );
    const source = this.#source(network, signal);
    const outcome = await this.#dependencies.streamShieldedPages({
      fetchPage: async (position) => {
        view.setStatus(
          `Fetching shared verified Orchard page at aligned position ${position} for ${prepared.length - failed.size} active key(s)…`,
        );
        const fetchStarted = performance.now();
        const page = await source.fetchPage(position, this.#dependencies.pageSize);
        if (!signal.aborted) {
          view.addRemoteDuration(performance.now() - fetchStarted);
          view.recordRequest();
        }
        return page;
      },
      onPage: async (page, visit) => {
        if (signal.aborted) throw cancelledError();
        if (advanced) {
          view.setDiagnosticProof(`${page.proofHeight} · protocol ${page.protocolVersion}`);
          view.setDiagnosticRemoteTime(page.timeMs);
        }
        const active = prepared.filter(({ input }) => !failed.has(input));
        if (page.notes.length === 0) {
          // An empty page has nothing to decrypt, but its proof height and protocol are the ones
          // that show the pool complete, so every active key's ledger takes it too
          // (AUD-042-FUN013).
          for (const item of active) item.ledger.applyPage(visit.position, page, []);
        } else {
          // One key's trial decryption of the page per turn: the frame runs on the page's thread,
          // and Cancel and Clear reach it as messages, which wait for the key being checked, not
          // for all of a batch's up to 100 keys (R67 M-1).
          await checkPageKeyByKey(active, turns, (item) => {
            const scanStarted = performance.now();
            try {
              const matches = this.#dependencies.scanEncryptedPage(
                item.key.normalized,
                visit.position,
                page.notes,
                network,
              );
              item.ledger.applyPage(visit.position, page, matches);
            } catch (cause) {
              failed.add(item.input);
              firstScanFailure ??= cause;
              failedKey({ input: item.input, message: boundedMessage(cause) });
            } finally {
              view.addLocalDuration(performance.now() - scanStarted);
            }
          });
          if (failed.size === prepared.length && firstScanFailure !== undefined)
            throw firstScanFailure;
        }
        view.updateTiming();
      },
      ...turns,
    });
    if (signal.aborted) throw cancelledError();
    return {
      complete: outcome.complete,
      snapshots: prepared
        .filter(({ input }) => !failed.has(input))
        .map(({ input, ledger }) => ({ input, snapshot: ledger.snapshot(outcome.complete) })),
    };
  }

  /**
   * Drops every prepared key, and stops a scan that still uses one at its next step: each key's hex
   * text is replaced and the key let go. The string itself cannot be erased; the garbage collector
   * frees it when it runs (TS-07).
   */
  release(): void {
    this.#controller.abort();
    for (const { key } of this.#prepared) key.dispose();
    this.#prepared = [];
  }

  /** The pool pages of `network`, fetched by the page; there is no connection of its own. */
  #source(network: ViewerNetwork, signal: AbortSignal): Pick<ShieldedPageSource, "fetchPage"> {
    return {
      fetchPage: (position, count) =>
        this.#dependencies.fetchPage(network, position, count, signal),
    };
  }
}
