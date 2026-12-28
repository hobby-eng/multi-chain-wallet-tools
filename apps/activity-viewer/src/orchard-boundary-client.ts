// The page's side of the Orchard boundary: it gives the sandboxed frame its two ports, tells it what
// the fields are read as, mirrors what it may know of them while they are typed (kinds, no value),
// presents the fields, starts lookups, which bring a scope's checked values, asks for Orchard scans,
// and answers the frame's `shielded.page` requests, the only network operation the frame can ask
// for.
//
// What the frame does not stop (CORE-55): the frame is an element of this page's DOM, and the Evo
// SDK and every provider run in the page's realm. Code in the page (a bundled dependency, the Evo
// SDK's JavaScript) can cover the frame with a look-alike field, or replace it, and read what is
// typed there; it can start a lookup at every keystroke and so receive each value that passes the
// screen and its type's check at that moment. A frame that page code re-sandboxes with
// allow-same-origin and reloads refuses to start (orchard-boundary-frame.ts), and this client then
// fails every request; the same page code can still re-enable and read that frame's fields. The
// narrower layout is the Scanner's: the providers and the Evo SDK in a Network Worker without DOM
// access, the page a shell without third-party code. See SECURITY.md for the current limits.
import type { Theme } from "@ckd/ui/theme-switch.js";
import { PrivateMaterialError } from "@ckd/secret-boundary/private-material-error.js";
import { shieldedPageWire } from "@ckd/dash-network/shielded-page-wire.js";
import {
  SHIELDED_MAX_PAGES_PER_SCAN,
  SHIELDED_PAGE_SIZE,
} from "@ckd/dash-network/shielded-stream-policy.js";
import type {
  ActivitySnapshot,
  ShieldedPageSource,
  ViewerNetwork,
} from "@ckd/dash-network/types.js";
import {
  validateNetworkRequest,
  validateShieldedPagePayload,
} from "@ckd/network-boundary/request-validation.js";
import { serveNetworkBoundaryPort } from "@ckd/network-boundary/worker-runtime.js";
import type { OrchardScanView } from "./dash-orchard-activity.js";
import {
  ORCHARD_BOUNDARY_ATTACH,
  ORCHARD_BOUNDARY_HELLO,
  ORCHARD_BOUNDARY_READY,
  readBoundaryEvent,
  type BoundaryEvent,
  type DashLookupType,
  type FieldRoute,
  type OrchardKeyMode,
  type OrchardRefusal,
  type OrchardSelfTestOutcome,
  type PageCommand,
  type QueryBatchEntry,
  type QueryBatchSummary,
  type QueryFieldSummary,
  type QueryFieldValue,
} from "./orchard-boundary-protocol.js";
import type { QueryScope, ViewerQueryFields } from "./query-fields.js";

/** Why a lookup of a public type does not take a value that the Orchard boundary keeps. */
export const ORCHARD_VALUE_KEPT =
  "This value is read as an Orchard viewing key, so it stays in its field and is not sent. Choose Auto detect or Dash Orchard · viewing key to scan it.";

/**
 * What a lookup's start brings back: the keys the boundary opened and those it refused, and the
 * scope's values as the page may see them (the single field's, or the batch's distinct lines).
 */
export interface BoundaryPreparation {
  readonly prepared: readonly string[];
  readonly refused: readonly OrchardRefusal[];
  readonly single: QueryFieldValue | null;
  readonly batch: readonly QueryBatchEntry[];
}

/** No field typed yet, or both emptied. */
const NO_BATCH: QueryBatchSummary = Object.freeze({ lines: 0, orchard: false });

/** How the frame's fields look; the page changes parts of it and the frame shows the whole. */
interface FieldPresentation {
  queryMode: QueryScope;
  label: string;
  placeholders: { single: string; batch: string };
  concealed: { single: boolean; batch: boolean };
  disabled: boolean;
  theme: Theme | null;
}

/** What the fields are read as: a coin besides Dash, or the Dash type, on a network. */
interface RouteState {
  coin: string | null;
  dashType: DashLookupType;
  network: ViewerNetwork;
}

interface PendingRequest {
  /** The network of a scan, whose pool pages the page fetches while it runs; null otherwise. */
  readonly scanNetwork: ViewerNetwork | null;
  /**
   * Whether Clear and Cancel end the request. The full self-test's rerun reads no field and the
   * boundary answers it whatever the page clears, so a Clear during the run does not fail it.
   */
  readonly abandonable: boolean;
  onEvent(event: BoundaryEvent): void;
  /** Ends the request with `cause`: a cancellation, a refused answer, silence or a lost frame. */
  fail(cause: Error): void;
  /** Starts the request's silence limit again. */
  restart(): void;
}

/** The network side's pool sources, one per network, each connected on its first page. */
class ShieldedPageService {
  readonly #sources = new Map<ViewerNetwork, ShieldedPageSource>();
  readonly #create: (network: ViewerNetwork) => ShieldedPageSource;

  constructor(create: (network: ViewerNetwork) => ShieldedPageSource) {
    this.#create = create;
  }

  async page(network: ViewerNetwork, startPosition: string, count: number) {
    let source = this.#sources.get(network);
    if (source === undefined) {
      source = this.#create(network);
      this.#sources.set(network, source);
    }
    await source.connect();
    return shieldedPageWire(await source.fetchPage(BigInt(startPosition), count));
  }
}

/** The pool positions a scan can ask for: below its page ceiling, as the stream never passes it. */
const SHIELDED_SCAN_END = BigInt(SHIELDED_MAX_PAGES_PER_SCAN) * BigInt(SHIELDED_PAGE_SIZE);

/**
 * A `shielded.page` request as a scan's stream asks it, and no other: a page of SHIELDED_PAGE_SIZE
 * at a position aligned to it, below the scan's page ceiling, on the network of a scan that the page
 * asked for and has not seen end (`scanNetworks`). Code in the frame still chooses which of the 4,096
 * aligned positions it asks, some 12 bits a request, and how many requests it sends and when
 * (CORE-55, network access and isolation in SECURITY.md).
 */
function validateStreamPage(value: unknown, scanNetworks: ReadonlySet<ViewerNetwork>): void {
  validateShieldedPagePayload(value);
  const { network, startPosition, count } = value as {
    network: ViewerNetwork;
    startPosition: string;
    count: number;
  };
  const position = BigInt(startPosition);
  if (
    !scanNetworks.has(network) ||
    count !== SHIELDED_PAGE_SIZE ||
    position % BigInt(SHIELDED_PAGE_SIZE) !== 0n ||
    position >= SHIELDED_SCAN_END
  )
    throw new Error("The Orchard boundary asked for a pool page that no scan reads.");
}
/** How long the page waits for the boundary's self-test, which loads the Orchard WASM first. */
const BOUNDARY_START_TIMEOUT_MS = 15_000;
/**
 * How long a request waits for the boundary's next message while the page owes the boundary no
 * pool page: a boundary that stopped (a crashed frame process, say) ends the request then.
 */
export const BOUNDARY_SILENCE_LIMIT_MS = 60_000;
/** Why requests fail after the frame reloaded: its new document holds none of the ports. */
const BOUNDARY_RELOADED =
  "The lookup field reloaded and lost its link to this page. Reload the Viewer to look up or scan again.";
/**
 * Why a request fails at its silence limit. It ends that request alone and the boundary stays
 * linked, so a new lookup can work at once; only a boundary that stays silent needs a reload.
 */
const BOUNDARY_SILENT = `The lookup field did not answer within ${BOUNDARY_SILENCE_LIMIT_MS / 1000} seconds, so this lookup or scan was stopped. Try it again, and reload the Viewer if the field stays silent.`;
/** Why the full self-test's rerun fails at its silence limit; no lookup or scan was stopped. */
const BOUNDARY_SILENT_SELF_TEST = `The lookup field did not answer the full self-test within ${BOUNDARY_SILENCE_LIMIT_MS / 1000} seconds. Reload the Viewer and run it again.`;
const BOUNDARY_UNREADABLE = "The Orchard boundary sent an answer the page does not accept.";

/**
 * Answers the boundary's network port: `shielded.page` is the one operation it admits, validated
 * as the Scanner's Network Worker validates it and only for the networks of the scans the page asked
 * for and has not seen end (`scanNetworks`); every other request is refused.
 */
export function serveShieldedPages(
  port: MessagePort,
  createSource: (network: ViewerNetwork) => ShieldedPageSource,
  scanNetworks: () => ReadonlySet<ViewerNetwork>,
): void {
  const operations = {
    "shielded.page": (value: unknown) => validateStreamPage(value, scanNetworks()),
  };
  serveNetworkBoundaryPort(
    port,
    new ShieldedPageService(createSource),
    (service, request) => {
      const payload = request.payload as {
        network: ViewerNetwork;
        startPosition: string;
        count: number;
      };
      return service.page(payload.network, payload.startPosition, payload.count);
    },
    (value) => validateNetworkRequest(value, operations),
  );
}

function refusalError(event: Extract<BoundaryEvent, { type: "failed" }>): Error {
  if (event.aborted) return new DOMException(event.message, "AbortError");
  if (event.privateMaterial) return new PrivateMaterialError(event.message);
  return new Error(event.message);
}

/** The public value of `field`, or the refusal of a value the boundary keeps. */
function publicValue(field: QueryFieldValue): string {
  if (field.kind === "public") return field.value;
  if (field.kind === "orchard") throw new Error(ORCHARD_VALUE_KEPT);
  throw field.privateMaterial ? new PrivateMaterialError(field.message) : new Error(field.message);
}

/**
 * The public text of `scope` in a lookup's start: the single field's value, or the batch's distinct
 * lines, each at its line so that a refusal names the line the person typed. Throws for the first
 * value the boundary keeps: ORCHARD_VALUE_KEPT for Orchard input, else the message of the check
 * that refused it (PrivateMaterialError for private material).
 */
export function scopeText(preparation: BoundaryPreparation, scope: QueryScope): string {
  if (scope === "single") return preparation.single === null ? "" : publicValue(preparation.single);
  const lines: string[] = [];
  for (const entry of preparation.batch) {
    while (lines.length < entry.line - 1) lines.push("");
    lines[entry.line - 1] = publicValue(entry);
  }
  return lines.join("\n");
}

/** The id of a message the reader refused, when it names one. */
function messageId(data: unknown): string | null {
  return typeof data === "object" && data !== null && "id" in data && typeof data.id === "string"
    ? data.id
    : null;
}

/** The boundary fields as the page's view and controller use them; a test passes a fake. */
export type OrchardBoundaryFields = {
  [Member in keyof OrchardBoundaryClient]: OrchardBoundaryClient[Member];
};

export class OrchardBoundaryClient implements ViewerQueryFields {
  readonly #control: MessagePort;
  readonly #ports: readonly MessagePort[];
  readonly #pending = new Map<string, PendingRequest>();
  readonly #inputListeners: Array<() => void> = [];
  readonly #submitListeners: Array<() => void> = [];
  readonly #selfTest: Promise<OrchardSelfTestOutcome>;
  #single: QueryFieldSummary | null = null;
  #batch: QueryBatchSummary = NO_BATCH;
  #sequence = 0;
  #route: RouteState = { coin: null, dashType: "auto", network: "mainnet" };
  #sentRoute = "";
  /** The pool pages the page is fetching for the boundary now; no silence counts meanwhile. */
  #owedPages = 0;
  /** Why the boundary is lost for good (its frame reloaded), or null. */
  #lost: string | null = null;
  #presentation: FieldPresentation = {
    queryMode: "single",
    label: "",
    placeholders: { single: "", batch: "" },
    concealed: { single: false, batch: false },
    disabled: false,
    theme: null,
  };

  /**
   * The page's end of a boundary that holds the other ends of `control` and `network`: it serves
   * the network port's `shielded.page` requests from `createSource`'s sources.
   */
  constructor(
    control: MessagePort,
    network: MessagePort,
    createSource: (network: ViewerNetwork) => ShieldedPageSource,
  ) {
    this.#control = control;
    this.#ports = [control, network];
    let resolveSelfTest: (report: OrchardSelfTestOutcome) => void = () => {};
    this.#selfTest = new Promise((resolve) => {
      resolveSelfTest = resolve;
      // A frame that never starts (a browser that refuses the srcdoc) keeps queries closed.
      setTimeout(
        () =>
          resolve({
            passed: false,
            checks: [],
            message: "The Orchard boundary did not start; Orchard viewing keys cannot be scanned.",
          }),
        BOUNDARY_START_TIMEOUT_MS,
      );
    });
    this.#control.addEventListener("message", (event: MessageEvent<unknown>) => {
      let message: BoundaryEvent;
      try {
        message = readBoundaryEvent(event.data);
      } catch {
        // An answer the page refuses ends its request, which would otherwise wait for nothing.
        const id = messageId(event.data);
        if (id !== null) this.#pending.get(id)?.fail(new Error(BOUNDARY_UNREADABLE));
        return;
      }
      if (message.type === "self-test") resolveSelfTest(message);
      else this.#receive(message);
    });
    this.#control.start();
    serveShieldedPages(
      network,
      (name) => this.#counted(createSource(name)),
      () => this.#scanNetworks(),
    );
  }

  /**
   * Gives `frame`, the sandboxed srcdoc boundary, a control port and a network port once it
   * announces itself, and serves the network port's `shielded.page` requests from
   * `createSource`'s sources. An announcement with another document's token comes from a new
   * document in the frame (a reload), which holds none of the ports: every request then fails.
   */
  static attach(
    frame: HTMLIFrameElement,
    createSource: (network: ViewerNetwork) => ShieldedPageSource,
  ): OrchardBoundaryClient {
    const control = new MessageChannel();
    const network = new MessageChannel();
    const client = new OrchardBoundaryClient(control.port1, network.port1, createSource);
    let attachedTo: string | null = null;
    window.addEventListener("message", (event: MessageEvent<unknown>) => {
      if (event.source !== frame.contentWindow) return;
      const ready = event.data as { type?: unknown; document?: unknown } | null;
      if (ready?.type !== ORCHARD_BOUNDARY_READY || typeof ready.document !== "string") return;
      // The same document announces itself twice when it also answers the page's hello.
      if (attachedTo !== null) {
        if (ready.document !== attachedTo) client.#lose(BOUNDARY_RELOADED);
        return;
      }
      attachedTo = ready.document;
      frame.contentWindow?.postMessage({ type: ORCHARD_BOUNDARY_ATTACH }, "*", [
        control.port2,
        network.port2,
      ]);
      client.#send({ type: "present", ...client.#presentation });
      client.#sendRoute(true);
    });
    // The frame may have started first: it then answers this with its announcement.
    frame.contentWindow?.postMessage({ type: ORCHARD_BOUNDARY_HELLO }, "*");
    return client;
  }

  /** The Orchard WASM's startup self-test, once the boundary has run it. */
  selfTest(): Promise<OrchardSelfTestOutcome> {
    return this.#selfTest;
  }

  /** The Orchard WASM's known answers, which the boundary runs again for the full self-test. */
  async rerunSelfTest(): Promise<OrchardSelfTestOutcome> {
    const { passed, checks, message } = await this.#request(
      { type: "self-test", id: this.#nextId() },
      "self-tested",
    );
    return { passed, checks, message };
  }

  /** What the page may know of the single field while it is typed, or null when it is empty. */
  singleSummary(): QueryFieldSummary | null {
    return this.#single;
  }

  /** What the page may know of the batch while it is typed. */
  batchSummary(): QueryBatchSummary {
    return this.#batch;
  }

  async lookupText(network: ViewerNetwork, scope: QueryScope): Promise<string> {
    // The boundary screens the scope's raw text, repeated lines included, before any value crosses.
    return scopeText(await this.prepare(network, "none", scope), scope);
  }

  selectCoin(coin: string | null, network: ViewerNetwork): void {
    this.#route = { ...this.#route, coin, network };
    this.#sendRoute(false);
  }

  /** Reads the fields, while Dash is selected, as the Dash type `dashType` on `network`. */
  selectDashType(dashType: DashLookupType, network: ViewerNetwork): void {
    this.#route = { ...this.#route, dashType, network };
    this.#sendRoute(false);
  }

  onInput(listener: () => void): void {
    this.#inputListeners.push(listener);
  }

  /** Calls `listener` when Enter is pressed in the single field. */
  onSubmit(listener: () => void): void {
    this.#submitListeners.push(listener);
  }

  refresh(): void {
    for (const listener of this.#inputListeners) listener();
  }

  /**
   * Resolves once every change typed so far is in `singleSummary` and `batchSummary`. A lookup needs
   * no such wait, since the frame reads its own fields when one starts; code that waits for typed
   * text to reach the summaries uses it, the tests and the browser cases among them.
   */
  async settle(): Promise<void> {
    await this.#request({ type: "settle", id: this.#nextId() }, "settled");
  }

  setPlaceholders(single: string, batch: string): void {
    this.#present({ placeholders: { single, batch } });
  }

  setDisabled(disabled: boolean): void {
    this.#present({ disabled });
  }

  setQueryMode(queryMode: QueryScope): void {
    this.#present({ queryMode });
  }

  setLabel(label: string): void {
    this.#present({ label });
  }

  setConcealed(single: boolean, batch: boolean): void {
    this.#present({ concealed: { single, batch } });
  }

  /** Gives the fields the theme chosen on the page. */
  setTheme(theme: Theme): void {
    this.#present({ theme });
  }

  clear(): void {
    this.#single = null;
    this.#batch = NO_BATCH;
    this.#abandon();
    this.#send({ type: "clear" });
  }

  /** Ends the running scan; the boundary drops the keys it prepared. */
  cancel(): void {
    this.#abandon();
    this.#send({ type: "cancel" });
  }

  /** Drops the keys the boundary prepared. */
  release(): void {
    this.#send({ type: "release" });
  }

  /**
   * Starts a lookup of `scope`: the boundary screens its whole text for private material as the type
   * the fields are read as needs, then opens its kept values as viewing keys, unless `mode` is
   * `none`, and answers with the scope's values as the page may see them. Private material
   * anywhere, a batch over its limit and a failure of the single field's key reject; a refusal of
   * one batch line is listed in `refused`.
   */
  async prepare(
    network: ViewerNetwork,
    mode: OrchardKeyMode | "none",
    scope: QueryScope,
  ): Promise<BoundaryPreparation> {
    const event = await this.#request(
      { type: "prepare", id: this.#nextId(), network, mode, scope },
      "prepared",
    );
    return {
      prepared: event.prepared,
      refused: event.refused,
      single: event.single,
      batch: event.batch,
    };
  }

  /** Scans with the prepared single key; `view` shows its progress. */
  async scanSingle(network: ViewerNetwork, view: OrchardScanView): Promise<void> {
    await this.#request(
      { type: "scan", id: this.#nextId(), network, scope: "single", diagnostics: false },
      "scanned",
      view,
    );
  }

  /**
   * Scans with the prepared batch keys at once. `advanced` shows a one-type batch's texts and page
   * diagnostics; a key that fails during the scan is reported to `failedKey`.
   */
  async scanBatch(
    network: ViewerNetwork,
    advanced: boolean,
    view: OrchardScanView,
    failedKey: (refusal: OrchardRefusal) => void,
  ): Promise<{
    complete: boolean;
    snapshots: ReadonlyArray<{ input: string; snapshot: ActivitySnapshot }>;
  }> {
    const event = await this.#request(
      { type: "scan", id: this.#nextId(), network, scope: "batch", diagnostics: advanced },
      "scanned",
      view,
      failedKey,
    );
    return { complete: event.complete, snapshots: event.snapshots };
  }

  /**
   * Ends every pending lookup and scan as cancelled: what the boundary still sends for them (a late
   * page, a snapshot already on its way) is dropped, so that no lookup returns after Clear or
   * Cancel. The full self-test's rerun is not abandonable and still takes its answer.
   */
  #abandon(): void {
    // A request removes itself from the map when it fails; the iteration goes on past it.
    for (const request of this.#pending.values())
      if (request.abandonable)
        request.fail(new DOMException("Viewer query cancelled.", "AbortError"));
  }

  /**
   * Gives up the boundary for good: every pending request and every later one fails with `reason`,
   * the mirrored values are dropped and the ports closed.
   */
  #lose(reason: string): void {
    if (this.#lost !== null) return;
    this.#lost = reason;
    for (const request of this.#pending.values()) request.fail(new Error(reason));
    this.#single = null;
    this.#batch = NO_BATCH;
    for (const port of this.#ports) port.close();
    for (const listener of this.#inputListeners) listener();
  }

  /** The networks of the scans that the page asked for and has not seen end. */
  #scanNetworks(): Set<ViewerNetwork> {
    const networks = new Set<ViewerNetwork>();
    for (const { scanNetwork } of this.#pending.values())
      if (scanNetwork !== null) networks.add(scanNetwork);
    return networks;
  }

  /** `source` with its requests counted, so that no request goes silent while a page is owed. */
  #counted(source: ShieldedPageSource): ShieldedPageSource {
    const owed = async <T>(work: () => Promise<T>): Promise<T> => {
      this.#owedPages += 1;
      try {
        return await work();
      } finally {
        this.#owedPages -= 1;
        // The boundary has had nothing to do while it waited for the page: its silence starts now.
        for (const request of this.#pending.values()) request.restart();
      }
    };
    return {
      connect: () => owed(() => source.connect()),
      fetchPage: (position, count) => owed(() => source.fetchPage(position, count)),
    };
  }

  #nextId(): string {
    this.#sequence += 1;
    return `viewer-${this.#sequence}`;
  }

  #present(change: Partial<FieldPresentation>): void {
    this.#presentation = { ...this.#presentation, ...change };
    this.#send({ type: "present", ...this.#presentation });
  }

  /** Sends the route the fields are read as when it changed, or `always`. */
  #sendRoute(always: boolean): void {
    const { coin, dashType, network } = this.#route;
    const route: FieldRoute = coin === null ? { kind: "dash", dashType } : { kind: "coin", coin };
    const key = JSON.stringify([route, network]);
    if (!always && key === this.#sentRoute) return;
    this.#sentRoute = key;
    this.#send({ type: "route", route, network });
  }

  #send(command: PageCommand): void {
    if (this.#lost === null) this.#control.postMessage(command);
  }

  #receive(event: BoundaryEvent): void {
    if (event.type === "input") {
      this.#single = event.single;
      this.#batch = event.batch;
      for (const listener of this.#inputListeners) listener();
    } else if (event.type === "submit") {
      for (const listener of this.#submitListeners) listener();
    } else if ("id" in event) this.#pending.get(event.id)?.onEvent(event);
  }

  #request<Type extends BoundaryEvent["type"]>(
    command: Extract<PageCommand, { id: string }>,
    answer: Type,
    view?: OrchardScanView,
    failedKey?: (refusal: OrchardRefusal) => void,
  ): Promise<Extract<BoundaryEvent, { type: Type }>> {
    if (this.#lost !== null) return Promise.reject(new Error(this.#lost));
    return new Promise((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const end = (): void => {
        clearTimeout(timer);
        this.#pending.delete(command.id);
      };
      const pending: PendingRequest = {
        scanNetwork: command.type === "scan" ? command.network : null,
        abandonable: command.type !== "self-test",
        restart: () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            // Decided when the limit ends: a page the page still fetches is no silence.
            if (this.#owedPages > 0) pending.restart();
            else if (!pending.abandonable) pending.fail(new Error(BOUNDARY_SILENT_SELF_TEST));
            else {
              pending.fail(new Error(BOUNDARY_SILENT));
              // The boundary ends what the request started: a scan stops and its keys are dropped.
              this.#send({ type: "cancel" });
            }
          }, BOUNDARY_SILENCE_LIMIT_MS);
        },
        fail: (cause) => {
          end();
          reject(cause);
        },
        onEvent: (event) => {
          if (event.type === "view") applyViewCall(view, event.call);
          else if (event.type === "key-failed") failedKey?.(event.refusal);
          else {
            end();
            if (event.type === answer) resolve(event as Extract<BoundaryEvent, { type: Type }>);
            else if (event.type === "failed") reject(refusalError(event));
            else reject(new Error("The Orchard boundary answered out of order."));
            return;
          }
          pending.restart();
        },
      };
      this.#pending.set(command.id, pending);
      pending.restart();
      this.#send(command);
    });
  }
}

/** Applies one forwarded step of a scan to the page's view. */
function applyViewCall(
  view: OrchardScanView | undefined,
  call: Extract<BoundaryEvent, { type: "view" }>["call"],
): void {
  if (view === undefined) return;
  switch (call.method) {
    case "setDiagnosticRemoteTime":
      view.setDiagnosticRemoteTime(call.value);
      return;
    case "addRemoteDuration":
    case "addLocalDuration":
      view[call.method](call.ms);
      return;
    case "recordRequest":
    case "updateTiming":
      view[call.method]();
      return;
    case "renderShielded":
      view.renderShielded(call.snapshot);
      return;
    default:
      view[call.method](call.text);
  }
}
