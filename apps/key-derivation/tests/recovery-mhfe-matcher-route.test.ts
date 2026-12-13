import { afterEach, describe, expect, it, vi } from "vitest";

// The tests replace the engine's classes, so the package's WebAssembly is never compiled; the
// import only needs a value.
vi.mock("@ckd/recovery-mhfe-wasm/runtime/mhfe.wasm", () => ({ default: new Uint8Array() }));

import { mnemonicToSeed } from "@ckd/core/bip39.js";
import * as registry from "@ckd/coins/registry.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import { MhfeError } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import { findDerivedAddresses } from "@ckd/recovery/address-search.js";
import { detectMultiChainMatcherTargets } from "@ckd/recovery/matcher-targets-multichain.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import { MhfeCheckTab } from "../src/ui/recovery-mhfe-check.js";
import { MhfeEngine } from "../src/ui/recovery-mhfe-engine.js";
import { MhfeRekeyTab } from "../src/ui/recovery-mhfe-rekey.js";
import type { WorkerRequest } from "../src/workers/protocol.js";
import { installPage, settle, texts, withPackageValues } from "./fake-mhfe-page.js";

// Which coins MHFE compares inside its WebAssembly and which the Wallet Matcher's search compares
// once MHFE has recovered the phrase, through the real Check and Change password tabs. The
// package is synthetic; the derivation worker runs the Deriver's own search in this process. The
// phrase is the public "abandon … about"; its first Solana and Bitcoin addresses come from
// packages/wallet-recovery/tests/single-key-matcher.test.ts and matcher-plan.test.ts.

const PHRASE = `${"abandon ".repeat(11)}about`;
const SOLANA = "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk";
const BITCOIN = "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA";

/** The derivation worker: the Deriver's own search in this process, or holding every request. */
class InProcessWorker extends EventTarget {
  static readonly instances: InProcessWorker[] = [];
  /** Whether requests stay unanswered, for a Cancel while the search runs. */
  static hold = false;
  readonly requests: WorkerRequest[] = [];
  terminated = false;

  constructor() {
    super();
    InProcessWorker.instances.push(this);
    queueMicrotask(() =>
      this.dispatchEvent(new MessageEvent("message", { data: { type: "ready" } })),
    );
  }

  postMessage(request: WorkerRequest): void {
    this.requests.push(request);
    if (request.type !== "search-many" || InProcessWorker.hold) return;
    // A worker receives its own copy of the seed, which it wipes when it is done.
    const input = { ...request.input, seed: Uint8Array.from(request.input.seed) };
    const { adapterId, requests, start, count } = request;
    void findDerivedAddresses(getRuntimeCoinAdapter(adapterId), input, requests, start, count).then(
      (result) => {
        input.seed.fill(0);
        if (!this.terminated)
          this.dispatchEvent(
            new MessageEvent("message", {
              data: { id: request.id, ok: true, type: "search-many", result },
            }),
          );
      },
    );
  }

  terminate(): void {
    this.terminated = true;
  }
}

/** The one reading of a 12-word container that the synthetic recovery gives. */
function recovery() {
  return {
    kind: "phrase",
    candidates: [
      {
        words: 12,
        verified: true,
        status: "verified",
        phrase: PHRASE,
        suiteId: "SYNTHETIC",
        fingerprintWithoutPassphrase: "73c5da0a",
        walletCheck: null,
        statedWords: null,
        otherLengths: [],
      },
    ],
  };
}

/**
 * The engine over a synthetic package that reads every address but `SOLANA` (as MHFE refuses one
 * of a coin it does not know), and a context with the Matcher's services whose seeds are kept to
 * be seen wiped.
 */
function services(client: Record<string, unknown>, words = 12) {
  vi.stubGlobal("Worker", InProcessWorker);
  vi.stubGlobal("__DERIVATION_WORKER_SOURCE__", "public in-process worker fixture");
  InProcessWorker.instances.length = 0;
  InProcessWorker.hold = false;
  const gate = new RecoveryJobGate();
  gate.setReady(true);
  const engine = new MhfeEngine();
  withPackageValues(engine);
  engine.cancelCore = () => undefined;
  engine.repair = (async () => ({
    inspectContainer: async () => ({ reading: "container", wordCount: words, unreadable: [] }),
  })) as never;
  engine.client = (async () => ({
    readContainer: async (container: string) => ({
      container,
      suiteId: "SYNTHETIC",
      containerFingerprint: "00000000",
      builtInCheckLengths: [],
      phraseLengths: [12],
      confirmationFor: { 12: "walletOrOwner" },
      offersWalletCheck: false,
    }),
    ...client,
  })) as never;
  engine.passwords = (async () => ({
    review: async () => ({
      profile: "MHFE-PASSWORD-CHECK-1",
      reading: "notThisShape",
      correction: null,
      correctionText: null,
      offersCorrection: false,
      repairsFirst: false,
      repairs: [],
    }),
    strength: async () => ({ weak: false }),
  })) as never;
  engine.wallet = (async () => ({
    describeAddress: async ({ address }: { address: string }) => {
      if (address === SOLANA) throw new MhfeError("INVALID_ADDRESS", "The address cannot be used");
      return {
        coins: ["bitcoin"],
        type: null,
        search: "m/44'/0'/…",
        addresses: 2000,
        onlyPath: false,
      };
    },
  })) as never;
  const seeds: Uint8Array[] = [];
  const context = {
    jobs: gate,
    writeClipboard: async () => undefined,
    registry,
    detectTargets: detectMultiChainMatcherTargets,
    mnemonicToSeed: (phrase: string, passphrase: string) => {
      const seed = mnemonicToSeed(phrase, passphrase);
      seeds.push(seed);
      return seed;
    },
  } as never;
  const wiped = (): boolean =>
    seeds.length > 0 && seeds.every((seed) => seed.every((byte) => byte === 0));
  return { gate, engine, context, seeds, wiped };
}

/** Lets the work run until `done`, as long as a search of the derivation worker takes. */
async function until(done: () => boolean): Promise<void> {
  for (let turn = 0; turn < 200 && !done(); turn += 1) await settle();
  if (!done()) throw new Error("The work did not end.");
}

/** Chooses an address of `coin` as a person does, once the coins have loaded. */
async function chooseAddress(
  element: ReturnType<typeof installPage>,
  prefix: string,
  coin: string,
  address: string,
): Promise<void> {
  const kind = element(`#mhfe-${prefix}-reference-kind`);
  kind.value = "address";
  kind.dispatchEvent(new Event("change"));
  await settle();
  element(`#mhfe-${prefix}-coin`).value = coin;
  element(`#mhfe-${prefix}-coin`).dispatchEvent(new Event("change"));
  element(`#mhfe-${prefix}-address`).value = address;
}

function checkTab() {
  const calls = {
    check: vi.fn(async () => ({
      matches: true,
      outcome: "matches",
      path: "m/44'/0'/0'/0/0",
      withoutPassphrase: false,
      evidence: { builtInCheck: 12, otherLengths: [], walletCheck: null },
    })),
    decrypt: vi.fn(async () => recovery()),
  };
  const page = services(calls);
  const element = installPage();
  new MhfeCheckTab(page.context, page.engine);
  element("#mhfe-check-container").value = "synthetic container a";
  element("#mhfe-check-password").value = "synthetic password";
  return { ...page, element, calls, result: () => element("#mhfe-check-result") };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Check compares every coin of the Wallet Matcher's list", () => {
  it("compares an address of a coin MHFE has inside MHFE, as before", async () => {
    const tab = checkTab();
    await chooseAddress(tab.element, "check", "bitcoin", BITCOIN);
    tab.element("#mhfe-check").click();
    await until(() => tab.gate.runningJob === null && tab.calls.check.mock.calls.length > 0);
    expect(tab.calls.check).toHaveBeenCalledWith(
      expect.objectContaining({ reference: { address: BITCOIN, coin: "bitcoin" } }),
    );
    expect(tab.calls.decrypt).not.toHaveBeenCalled();
    expect(InProcessWorker.instances).toHaveLength(0);
    expect(tab.result().text).toContain("✓ Matches");
  });

  it("recovers the phrase for any other coin and finds the address with the Matcher's search", async () => {
    const tab = checkTab();
    await chooseAddress(tab.element, "check", "solana", SOLANA);
    tab.element("#mhfe-check").click();
    await until(() => tab.gate.runningJob === null);
    expect(tab.calls.check).not.toHaveBeenCalled();
    expect(tab.calls.decrypt).toHaveBeenCalledOnce();
    const shown = tab.result().text;
    expect(shown).toContain("✓ Matches");
    expect(shown).toContain("Found at m/44'/501'/0'/0'");
    // The phrase is never shown, and its seeds are wiped once the search ends.
    for (const part of [shown, tab.element("#mhfe-check-status").textContent])
      expect(part).not.toContain("abandon");
    expect(tab.wiped()).toBe(true);
    expect(InProcessWorker.instances.every((worker) => worker.terminated)).toBe(true);
  });

  it("searches with the passphrase, then without it, and says the passphrase is not confirmed", async () => {
    const tab = checkTab();
    await chooseAddress(tab.element, "check", "solana", SOLANA);
    tab.element("#mhfe-check-passphrase").value = "TREZOR";
    tab.element("#mhfe-check").click();
    await until(() => tab.gate.runningJob === null);
    // The wallet without the passphrase holds the address: the phrase matches, not the passphrase.
    expect(tab.result().text).toContain("✓ Matches");
    expect(texts(tab.result()).join(" ")).toContain("passphrase typed is not confirmed");
    expect(tab.wiped()).toBe(true);
  });

  it("ends the worker at once when a field is edited during the search", async () => {
    const tab = checkTab();
    await chooseAddress(tab.element, "check", "solana", SOLANA);
    InProcessWorker.hold = true;
    tab.element("#mhfe-check").click();
    await until(() => InProcessWorker.instances.some((worker) => worker.requests.length > 0));
    tab.element("#mhfe-check-panel").dispatchEvent(new Event("input"));
    expect(InProcessWorker.instances.every((worker) => worker.terminated)).toBe(true);
    await until(() => tab.gate.runningJob === null);
    expect(tab.wiped()).toBe(true);
    expect(tab.result().text).not.toContain("Matches");
  });

  it("wipes the seeds and ends the worker when Cancel stops the search", async () => {
    const tab = checkTab();
    await chooseAddress(tab.element, "check", "solana", SOLANA);
    InProcessWorker.hold = true;
    tab.element("#mhfe-check").click();
    await until(() => InProcessWorker.instances.some((worker) => worker.requests.length > 0));
    tab.element("#mhfe-check-stop").onclick?.();
    await until(() => tab.gate.runningJob === null);
    expect(InProcessWorker.instances.every((worker) => worker.terminated)).toBe(true);
    expect(tab.wiped()).toBe(true);
    expect(tab.result().text).not.toContain("Matches");
  });
});

describe("Change password confirms by an address of any coin of the Matcher's list", () => {
  function rekeyTab() {
    const requests: Record<string, unknown>[] = [];
    const rekey = vi.fn(async (request: Record<string, unknown>) => {
      requests.push(request);
      const { owner } = request["confirmation"] as {
        owner?: (check: unknown) => Promise<boolean>;
      };
      const check = { phrase: PHRASE, words: 12, fingerprintWithoutPassphrase: "73c5da0a" };
      // A confirmation by the fingerprint or an address MHFE compares needs no owner's step.
      if (owner !== undefined && !(await owner(check)))
        throw new MhfeError("NOT_CONFIRMED_BY_OWNER", "The owner did not confirm the phrase");
      return {
        container: "synthetic new container",
        containerFingerprint: "00000000",
        suiteId: "SYNTHETIC",
        builtInCheck: false,
        otherLengths: [],
        repairWords: null,
        repairProfile: null,
        keep: [{ item: "password" }],
        walletCheck: null,
      };
    });
    const page = services({ rekey });
    const element = installPage();
    element("#mhfe-rekey-repair-count").value = "0";
    new MhfeRekeyTab(page.context, page.engine);
    element("#mhfe-rekey-words").value = "12";
    element("#mhfe-rekey-container").value = "synthetic old container";
    element("#mhfe-rekey-password").value = "synthetic old password";
    element("#mhfe-rekey-new-password").value = "synthetic new password";
    element("#mhfe-rekey-new-password-confirm").value = "synthetic new password";
    const answer = (hasPassphrase: boolean): void => {
      element("#mhfe-rekey-wallet-passphrase-answer").value = hasPassphrase ? "yes" : "no";
      element("#mhfe-rekey-wallet-passphrase-answer").dispatchEvent(new Event("change"));
    };
    return { ...page, element, rekey, requests, answer };
  }

  it("hands the recovered phrase to the Matcher's search in the owner's place and seals on a match", async () => {
    const tab = rekeyTab();
    tab.answer(false);
    await chooseAddress(tab.element, "rekey", "solana", SOLANA);
    tab.element("#mhfe-rekey").click();
    await until(() => tab.gate.runningJob === null);
    expect(tab.requests[0]).toMatchObject({ walletHasPassphrase: false });
    expect(tab.requests[0]).not.toHaveProperty("passphrase");
    const status = tab.element("#mhfe-rekey-status").textContent;
    expect(status).toContain("Password changed");
    expect(status).toContain("73c5da0a");
    expect(tab.wiped()).toBe(true);
  });

  it("refuses the change when the address is not the wallet's with the passphrase given", async () => {
    const tab = rekeyTab();
    tab.answer(true);
    await chooseAddress(tab.element, "rekey", "solana", SOLANA);
    tab.element("#mhfe-rekey-passphrase").value = "TREZOR";
    tab.element("#mhfe-rekey").click();
    await until(() => tab.gate.runningJob === null);
    expect(tab.element("#mhfe-rekey-status").textContent).toBe(
      "✗ Does not match. The address was not found in the searched range: the password, a " +
        "setting, the container, the passphrase or the address is wrong. Nothing was changed.",
    );
    expect(tab.wiped()).toBe(true);
  });

  it("ends the search's worker and wipes the seeds when Cancel stops a password change", async () => {
    const tab = rekeyTab();
    tab.answer(false);
    await chooseAddress(tab.element, "rekey", "solana", SOLANA);
    InProcessWorker.hold = true;
    tab.element("#mhfe-rekey").click();
    await until(() => InProcessWorker.instances.some((worker) => worker.requests.length > 0));
    tab.element("#mhfe-rekey-stop").onclick?.();
    await until(() => tab.gate.runningJob === null);
    expect(InProcessWorker.instances.every((worker) => worker.terminated)).toBe(true);
    expect(tab.wiped()).toBe(true);
    expect(tab.element("#mhfe-rekey-status").textContent).not.toContain("Password changed");
  });

  it("names only this run's confirmed fingerprint after two password changes in a row", async () => {
    const tab = rekeyTab();
    tab.answer(false);
    await chooseAddress(tab.element, "rekey", "solana", SOLANA);
    tab.element("#mhfe-rekey").click();
    await until(() => tab.gate.runningJob === null);
    expect(tab.element("#mhfe-rekey-status").textContent).toContain("73c5da0a");
    // The second change is confirmed by the fingerprint, inside MHFE: no rehearsal hint of the first.
    tab.answer(false);
    tab.element("#mhfe-rekey-reference-kind").value = "fingerprint";
    tab.element("#mhfe-rekey-reference-kind").dispatchEvent(new Event("change"));
    tab.element("#mhfe-rekey-fingerprint").value = "73c5da0a";
    tab.element("#mhfe-rekey-new-password").value = "synthetic new password";
    tab.element("#mhfe-rekey-new-password-confirm").value = "synthetic new password";
    tab.element("#mhfe-rekey-password").value = "synthetic old password";
    tab.element("#mhfe-rekey").click();
    await until(() => tab.gate.runningJob === null && tab.requests.length === 2);
    const status = tab.element("#mhfe-rekey-status").textContent;
    expect(status).toContain("Password changed");
    expect(status).not.toContain("must show fingerprint");
  });
});
