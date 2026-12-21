// Actual controller/client/registry and public BIP39 seed; only native Worker delivery is passive.
import { afterEach, describe, expect, it, vi } from "vitest";
import { PassiveQrPage } from "../../../test/support/qr-page.js";
import { edit, settlePromises } from "./fake-recovery-page.js";
import { recoveryFeature } from "../src/ui/recovery-wallet-matcher.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";
import type { RecoveryFeatureContext } from "../src/ui/recovery-workspace-shared.js";
import type { WorkerRequest } from "../src/workers/protocol.js";
import { getCoinAdapter } from "@ckd/coins/registry.js";
import { createCoinRegistry } from "@ckd/coins/registry-base.js";
import { detectMultiChainMatcherTargets } from "@ckd/recovery/matcher-targets-multichain.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { BrowserTurn } from "@ckd/ui/browser-turn.js";
import type { DerivationResult } from "@ckd/core/types.js";
import { clearAll, clearTab } from "@ckd/test-support/clear-all.js";
import { CLEAR_SCOPE_ATTRIBUTE } from "@ckd/ui/wipe-registry.js";
import { ResultMode } from "@ckd/ui/result-mode.js";
import { MatcherSecrets } from "@ckd/recovery/matcher-secrets.js";

const trace = { download: vi.fn() };
const PHRASE = `${"abandon ".repeat(11)}about`;
const OTHER = "legal winner thank year wave sausage worth useful legal winner thank yellow";
const ADDRESS = "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA";
const PATH = "m/44'/0'/0'/0/0";
const PRIVATE = "public synthetic private result";
/** A second private field of the row, which only Advanced mode shows. */
const PRIVATE_HEX = "public synthetic private hex";

class PassiveWorker extends EventTarget {
  static readonly instances: PassiveWorker[] = [];
  readonly requests: WorkerRequest[] = [];
  stopped = false;
  constructor() {
    super();
    PassiveWorker.instances.push(this);
    queueMicrotask(() =>
      this.dispatchEvent(new MessageEvent("message", { data: { type: "ready" } })),
    );
  }
  postMessage(request: WorkerRequest): void {
    this.requests.push(request);
  }
  terminate(): void {
    this.stopped = true;
  }
  reply(result: unknown = []): void {
    const request = this.requests.at(-1);
    if (request === undefined)
      throw new Error("No actual client request reached the passive worker.");
    this.dispatchEvent(
      new MessageEvent("message", {
        data: { id: request.id, ok: true, type: request.type, result },
      }),
    );
  }
}

/** One turn of the event loop, as the Matcher takes before making each phrase's seeds. */
const nextTurn = () => BrowserTurn.yield();

function mount(seedOf: RecoveryFeatureContext["mnemonicToSeed"] = mnemonicToSeed) {
  const page = new PassiveQrPage();
  const panel = page.add("wallet-matcher-panel", "section");
  panel.setAttribute(CLEAR_SCOPE_ATTRIBUTE, "Wallet Matcher");
  panel.className = "backup-operation";
  for (const id of [
    "toggle-matcher-secrets",
    "matcher-coin",
    "matcher-force-all",
    "matcher-search-change",
    "matcher-seeds",
    "matcher-passphrases",
    "matcher-addresses",
    "matcher-seed-lines",
    "matcher-passphrase-lines",
    "matcher-address-lines",
    "run-wallet-matcher",
    "cancel-wallet-matcher",
    "wallet-matcher-status",
    "wallet-matcher-results",
    "matcher-network",
    "matcher-account-start",
    "matcher-account-end",
    "matcher-index-start",
    "matcher-index-count",
  ])
    page.add(
      id,
      id.includes("seeds") || id.includes("addresses") || id.includes("passphrases")
        ? "textarea"
        : "input",
      panel,
    );
  page.add("matcher-scope-note", "p", panel);
  page.add("matcher-dash-identity-label", "span", panel);
  page.require("matcher-coin").value = "bitcoin";
  page.require("matcher-network").value = "mainnet";
  page.require("matcher-seeds").value = PHRASE;
  page.require("matcher-addresses").value = ADDRESS;
  for (const id of ["matcher-account-start", "matcher-account-end", "matcher-index-start"])
    page.require(id).value = "0";
  page.require("matcher-index-count").value = "1";
  vi.stubGlobal("Worker", PassiveWorker);
  vi.stubGlobal("__DERIVATION_WORKER_SOURCE__", "public passive worker fixture");
  const jobs = new RecoveryJobGate();
  jobs.setReady(true);
  const context: RecoveryFeatureContext = {
    registry: createCoinRegistry([getCoinAdapter("bitcoin-legacy")]),
    detectTargets: detectMultiChainMatcherTargets,
    mnemonicToSeed: seedOf,
    linkedValue: () => null,
    linkedSourceRevealed: () => false,
    writeClipboard: vi.fn(async () => undefined),
    downloadText: trace.download,
    readMnemonic: () => PHRASE,
    useMnemonicInDeriver: () => undefined,
    jobs,
  };
  recoveryFeature.install(context);
  const result = page.require("wallet-matcher-results");
  const action = (text: string) => {
    const button = result.querySelectorAll("button").find((button) => button.textContent === text);
    if (button === undefined) throw new Error(`Missing actual Matcher action ${text}.`);
    return button;
  };
  return {
    page,
    result,
    jobs,
    context,
    action,
    async start() {
      page.require("run-wallet-matcher").click();
      // The phrase's seeds are made in a turn of the event loop of their own.
      await nextTurn();
      await settlePromises();
      const worker = PassiveWorker.instances.at(-1);
      if (worker?.requests[0]?.type !== "search-many")
        throw new Error("Matcher did not reach search-many.");
      return worker;
    },
    async match() {
      const worker = await this.start();
      worker.reply([{ id: "address-1", index: 0, path: PATH, address: ADDRESS }]);
      await settlePromises();
    },
    async reveal() {
      action("Show private keys").click();
      await settlePromises();
      const worker = PassiveWorker.instances.at(-1);
      if (worker?.requests[0]?.type !== "derive")
        throw new Error("Matcher did not reach private derive.");
      return worker;
    },
  };
}

function privateResult(): DerivationResult {
  return {
    id: "bitcoin-legacy",
    title: "Public synthetic row",
    networkLabel: "mainnet",
    pathTemplate: PATH,
    basicSummary: [],
    summary: [],
    notices: [],
    rows: [
      {
        index: 0,
        path: PATH,
        title: "Public fixture",
        basic: [
          {
            key: "address",
            label: "Address",
            value: ADDRESS,
            secret: false,
            role: "paymentAddress",
          },
          { key: "wif", label: "WIF", value: PRIVATE, secret: true },
        ],
        advanced: [{ key: "hex", label: "Private key hex", value: PRIVATE_HEX, secret: true }],
      },
    ],
  };
}

afterEach(() => {
  for (const worker of PassiveWorker.instances) worker.terminate();
  PassiveWorker.instances.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it.each([
  ["matcher-seeds", OTHER],
  ["matcher-passphrases", "TREZOR"],
  ["matcher-network", "testnet"],
  ["matcher-addresses", "1BitcoinEaterAddressDontSendf59kuE"],
  ["matcher-account-start", "1"],
  ["matcher-account-end", "1"],
  ["matcher-index-start", "1"],
  ["matcher-index-count", "2"],
  ["matcher-coin", "dash"],
  ["matcher-force-all", "true"],
  ["matcher-search-change", "true"],
])("revokes a pending Matcher result when %s changes", async (id, value) => {
  const view = mount();
  const worker = await view.start();
  edit(view.page.require(id), value);
  worker.reply();
  await settlePromises();
  expect(view.result.textContent).toBe("");
  expect(view.result.children).toHaveLength(0);
  expect(worker.stopped).toBe(true);
});

// The registry here has Bitcoin alone; the browser case chooses Dash itself.
it("names a Dash Identity in the addresses' label only while Dash is searched", () => {
  const view = mount();
  const label = view.page.require("matcher-dash-identity-label");
  const forceAll = view.page.require("matcher-force-all");
  expect(label.hidden).toBe(true);
  for (const every of [true, false]) {
    forceAll.checked = every;
    forceAll.dispatchEvent(new Event("change", { bubbles: true }));
    expect(label.hidden).toBe(!every);
  }
});

it.each(["clear", "tab clear", "pagehide", "linked", "gate"])(
  "revokes pending search on %s",
  async (reason) => {
    const view = mount();
    const worker = await view.start();
    if (reason === "clear") clearAll(view.page);
    if (reason === "tab clear") clearTab(view.page, "Wallet Matcher");
    if (reason === "pagehide") view.page.window.dispatchEvent(new Event("pagehide"));
    if (reason === "linked")
      view.page.dispatchEvent(new CustomEvent("recovery-source-change", { detail: "matcher" }));
    if (reason === "gate") {
      view.jobs.setReady(false);
      view.jobs.setReady(true);
    }
    worker.reply();
    await settlePromises();
    expect(view.result.textContent).toBe("");
    expect(worker.stopped).toBe(true);
  },
);

it("keeps its search running when another tab is cleared", async () => {
  const view = mount();
  const worker = await view.start();
  clearTab(view.page, "MHFE");
  expect(worker.stopped).toBe(false);
});

it("shows the seeds' progress at once, and Cancel stops the search before any request", async () => {
  const view = mount();
  const status = view.page.require("wallet-matcher-status");
  view.page.require("run-wallet-matcher").click();
  expect(status.textContent).toBe("Preparing 0/1 seed phrases…");
  view.page.require("cancel-wallet-matcher").click();
  await nextTurn();
  await settlePromises();
  expect(status.textContent).toBe("Search cancelled.");
  // The run's worker starts with the run, so that it is ready when the seeds are; Cancel stops it.
  expect(PassiveWorker.instances.map(({ requests, stopped }) => [requests, stopped])).toEqual([
    [[], true],
  ]);
});

it("wipes the seeds made so far in the pagehide handler, before the next turn", async () => {
  // A page hidden into the back-forward cache fires no later timer: the wipe cannot wait for one.
  const seeds: Uint8Array[] = [];
  const view = mount((phrase, passphrase) => {
    const seed = mnemonicToSeed(phrase, passphrase);
    seeds.push(seed);
    return seed;
  });
  view.page.require("matcher-seeds").value = `${PHRASE}\n${OTHER}`;
  view.page.require("run-wallet-matcher").click();
  await nextTurn();
  expect(view.page.require("wallet-matcher-status").textContent).toBe(
    "Preparing 1/2 seed phrases…",
  );
  expect(seeds.map((seed) => seed.some((byte) => byte !== 0))).toEqual([true]);
  view.page.window.dispatchEvent(new Event("pagehide"));
  expect(seeds.map((seed) => seed.every((byte) => byte === 0))).toEqual([true]);
  // The loop ends at its turn without making the second phrase's seed or publishing anything.
  await nextTurn();
  await settlePromises();
  expect(seeds).toHaveLength(1);
  expect(view.page.require("wallet-matcher-status").textContent).toBe("");
  expect(PassiveWorker.instances.map(({ requests, stopped }) => [requests, stopped])).toEqual([
    [[], true],
  ]);
});

it("still publishes a current public no-match result", async () => {
  const view = mount();
  const worker = await view.start();
  worker.reply();
  await settlePromises();
  expect(view.result.textContent).toContain("No supplied address was found");
  expect(worker.stopped).toBe(true);
});

it("drops and retires late private rows after an input edit", async () => {
  const view = mount();
  await view.match();
  const worker = await view.reveal();
  const derived = privateResult();
  const field = derived.rows[0]!.advanced[0]!;
  // Resolve native delivery, then revoke before the await continuation consumes its rows.
  worker.reply(derived);
  edit(view.page.require("matcher-seeds"), OTHER);
  await settlePromises();
  expect(view.result.querySelectorAll("code")).toHaveLength(0);
  expect(view.result.children).toHaveLength(0);
  expect(worker.stopped).toBe(true);
  expect(field.value).toBe("");
});

it.each(["blur", "hidden"] as const)(
  "conceals Matcher private output and refuses forged export on %s",
  async (reason) => {
    const view = mount();
    await view.match();
    const worker = await view.reveal();
    const derived = privateResult();
    const field = derived.rows[0]!.advanced[0]!;
    worker.reply(derived);
    await settlePromises();
    expect(view.result.classList.contains("revealed")).toBe(true);
    const copy = view.action("Copy private matches");
    const save = view.action("Save private matches");
    view.page.hideOrBlur(reason);
    expect(view.result.classList.contains("revealed")).toBe(false);
    copy.dispatchEvent(new Event("click"));
    save.dispatchEvent(new Event("click"));
    expect(view.context.writeClipboard).not.toHaveBeenCalled();
    expect(trace.download).not.toHaveBeenCalled();
    expect(field.value).toBe("");
  },
);

it.each(["edit", "clear", "gate"])(
  "revokes already published private callbacks on %s",
  async (reason) => {
    const view = mount();
    await view.match();
    const worker = await view.reveal();
    worker.reply(privateResult());
    await settlePromises();
    const copy = view.action("Copy private matches");
    const save = view.action("Save private matches");
    if (reason === "edit") edit(view.page.require("matcher-passphrases"), "TREZOR");
    if (reason === "clear") clearAll(view.page);
    if (reason === "gate") {
      view.jobs.setReady(false);
      view.jobs.setReady(true);
    }
    copy.dispatchEvent(new Event("click"));
    save.dispatchEvent(new Event("click"));
    expect(view.result.children).toHaveLength(0);
    expect(view.context.writeClipboard).not.toHaveBeenCalled();
    expect(trace.download).not.toHaveBeenCalled();
  },
);

it("exports current revealed values and can reveal the byte-owned values again after concealment", async () => {
  const view = mount();
  await view.match();
  const worker = await view.reveal();
  worker.reply(privateResult());
  await settlePromises();
  const copy = view.action("Copy private matches");
  const save = view.action("Save private matches");
  // The private actions come before the Simple/Advanced switch, which stays last in its row.
  const last = [...(copy.parentElement?.children ?? [])].at(-1) as HTMLElement | undefined;
  expect(last?.dataset.resultModeSwitch).toBe("");
  expect((save.nextElementSibling as HTMLElement | null)?.dataset.resultModeSwitch).toBe("");
  copy.click();
  save.click();
  expect(view.context.writeClipboard).toHaveBeenCalledWith(expect.stringContaining(PRIVATE));
  expect(trace.download).toHaveBeenCalledWith(
    expect.stringContaining(PRIVATE),
    "wallet-matcher-PRIVATE-results.tsv",
    "text/tab-separated-values",
  );
  view.page.hideOrBlur("blur");
  expect(view.result.querySelectorAll("code")).toHaveLength(0);
  view.action("Show private keys").click();
  expect(view.result.querySelector("code")?.textContent).toBe(PRIVATE);
  expect(PassiveWorker.instances).toHaveLength(2);
  copy.click();
  expect(view.context.writeClipboard).toHaveBeenCalledTimes(2);
});

it("copies and saves the private fields of the mode shown, and the same public matches in both", async () => {
  const view = mount();
  await view.match();
  const worker = await view.reveal();
  worker.reply(privateResult());
  await settlePromises();
  const copied = (action: string): string => {
    view.action(action).click();
    return String(vi.mocked(view.context.writeClipboard).mock.calls.at(-1)?.[0]);
  };
  const header = (tsv: string) => tsv.split("\n")[0]?.split("\t");
  const saved = (tsv: string) =>
    expect(trace.download).toHaveBeenLastCalledWith(
      tsv,
      "wallet-matcher-PRIVATE-results.tsv",
      "text/tab-separated-values",
    );
  const simple = { keys: copied("Copy private matches"), matches: copied("Copy public matches") };
  expect(header(simple.keys)).toEqual([...MatcherSecrets.COLUMNS, "WIF"]);
  expect([simple.keys.includes(PRIVATE), simple.keys.includes(PRIVATE_HEX)]).toEqual([true, false]);
  view.action("Save private matches").click();
  saved(simple.keys);
  ResultMode.of(document).set("advanced");
  const advanced = { keys: copied("Copy private matches"), matches: copied("Copy public matches") };
  expect(header(advanced.keys)).toEqual([...MatcherSecrets.COLUMNS, "WIF", "Private key hex"]);
  expect(advanced.keys).toContain(PRIVATE_HEX);
  view.action("Save private matches").click();
  saved(advanced.keys);
  expect(advanced.matches).toBe(simple.matches);
  expect(simple.matches).not.toContain(PRIVATE);
});

it("does not publish private values when concealment arrives before their await continuation", async () => {
  const view = mount();
  await view.match();
  const worker = await view.reveal();
  const derived = privateResult();
  const field = derived.rows[0]!.advanced[0]!;
  worker.reply(derived);
  view.page.hideOrBlur("blur");
  await settlePromises();
  expect(view.result.querySelectorAll("code")).toHaveLength(0);
  expect(view.result.classList.contains("revealed")).toBe(false);
  expect(field.value).toBe("");
  expect(view.action("Show private keys").disabled).toBe(false);
});

it("an older cancelled job's finalizer never terminates the newer worker", async () => {
  const view = mount();
  const first = await view.start();
  view.page.require("cancel-wallet-matcher").click();
  const second = await view.start();
  expect(first.stopped).toBe(true);
  expect(second.stopped).toBe(false);
  second.reply();
  await settlePromises();
  expect(view.result.textContent).toContain("No supplied address was found");
});

it("refuses a forged search click while readiness is closed", () => {
  const view = mount();
  view.jobs.setReady(false);
  view.page.require("run-wallet-matcher").dispatchEvent(new Event("click"));
  expect(PassiveWorker.instances).toEqual([]);
  expect(view.result.children).toHaveLength(0);
});

it("refuses an oversized pasted list unchanged and retires the previous Matcher result", async () => {
  const view = mount();
  await view.match();
  expect(view.result.children.length).toBeGreaterThan(0);
  const seeds = view.page.require("matcher-seeds");
  const pasted = "public-oversize-marker" + "x".repeat(65_536);
  seeds.value = pasted;
  seeds.dispatchEvent(new Event("blur"));
  expect(seeds.value).toBe(pasted);
  expect(view.result.children).toHaveLength(0);
  expect(view.page.require("wallet-matcher-status").textContent).toContain("65536");
  expect(view.page.require("wallet-matcher-status").textContent).not.toContain(
    "public-oversize-marker",
  );
  view.page.require("run-wallet-matcher").click();
  await settlePromises();
  expect(PassiveWorker.instances).toHaveLength(1);
  expect(view.page.require("wallet-matcher-status").textContent).toContain("65536");
  expect(view.page.require("run-wallet-matcher").disabled).toBe(false);
});

describe("passphrases on the numbered lines of their phrases (R63 L-1)", () => {
  const THIRD = `${"zoo ".repeat(11)}wrong`;
  const [FIRST_HALF, SECOND_HALF] = [OTHER.split(" ").slice(0, 6), OTHER.split(" ").slice(6)].map(
    (words) => words.join(" "),
  );

  /** The phrase and passphrase of every seed the run makes, by the phrase's first word. */
  function pairedView() {
    const pairs: string[] = [];
    const view = mount((phrase, passphrase) => {
      pairs.push(`${phrase.split(" ")[0]}+${passphrase}`);
      return mnemonicToSeed(phrase, passphrase);
    });
    return { ...view, pairs };
  }

  async function run(view: ReturnType<typeof mount>): Promise<void> {
    view.page.require("run-wallet-matcher").click();
    for (let turn = 0; turn < 4; turn += 1) {
      await nextTurn();
      await settlePromises();
    }
  }

  it.each([
    { line: "a blank", listed: `${PHRASE}\n\n${OTHER}\n${THIRD}`, problem: "is empty" },
    {
      line: "a wrapped",
      listed: `${PHRASE}\n${FIRST_HALF}\n${SECOND_HALF}\n${THIRD}`,
      problem: "does not hold one whole phrase",
    },
  ])(
    "keeps a list with $line line as typed beside a passphrase, and refuses it",
    async ({ listed, problem }) => {
      const view = pairedView();
      const seeds = view.page.require("matcher-seeds");
      seeds.value = listed;
      view.page.require("matcher-passphrases").value = "\n\npublic-marker-passphrase";
      seeds.dispatchEvent(new Event("blur"));
      expect(seeds.value).toBe(listed);
      await run(view);
      expect(view.page.require("wallet-matcher-status").textContent).toBe(
        `Phrase line 2 ${problem}. Each passphrase belongs to the phrase on its numbered line.`,
      );
      expect(view.pairs).toEqual([]);
    },
  );

  it("pairs each passphrase with the phrase on its line, and still compacts a list without passphrases", async () => {
    const view = pairedView();
    const seeds = view.page.require("matcher-seeds");
    seeds.value = `${PHRASE}\n\n${OTHER}\n${THIRD}`;
    seeds.dispatchEvent(new Event("blur"));
    expect(seeds.value).toBe(`${PHRASE}\n${OTHER}\n${THIRD}`);
    view.page.require("matcher-passphrases").value = "\npublic-marker-passphrase";
    seeds.dispatchEvent(new Event("blur"));
    expect(seeds.value).toBe(`${PHRASE}\n${OTHER}\n${THIRD}`);
    await run(view);
    expect(view.pairs).toEqual(["abandon+", "legal+public-marker-passphrase", "zoo+"]);
  });
});
