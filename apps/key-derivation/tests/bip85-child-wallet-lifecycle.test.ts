import { ResultMode } from "@ckd/ui/result-mode.js";
import { afterEach, expect, it, vi } from "vitest";
import { CompleteIdPage } from "@ckd/test-support/complete-id-page.js";
import {
  COIN_FAMILIES,
  getCoinAdapter,
  getDefaultCoinAdapter,
  getAdapterFamilyId,
  type CoinDerivationInput,
} from "@ckd/coins/registry.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { MAX_BIP32_INDEX } from "@ckd/core/bip32-limits.js";
import { Bip85 } from "@ckd/core/bip85.js";
import type { Bip85RequestOptions } from "@ckd/core/bip85-parameters.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import { field, type DerivationResult } from "@ckd/core/types.js";
import { DerivationWorkerClient } from "../src/workers/derive-client.js";
import { FakeRecoveryWorker } from "./fake-recovery-worker.js";
import { installBip85ChildWallet } from "../src/ui/bip85-child-wallet-feature.js";
import { installBip85Feature } from "../src/ui/bip85-feature.js";
import { AccountDescriptorFixture } from "@ckd/test-support/account-descriptor-fixture.js";
import { DeriverViewFixture } from "@ckd/test-support/deriver-view.js";
import { updateSecretVisibility } from "../src/ui/results.js";

const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

function fixture(accountFormat?: string, cryptoReady = () => true) {
  const page = new CompleteIdPage();
  // The range's text fields are native inputs on the page; FieldEdits compares their text.
  for (const id of ["account", "branch-input", "start", "count"])
    page.add(`bip85-wallet-${id}`, "input");
  if (accountFormat !== undefined) {
    const dialog = page.add("bip85-wallet-account-export-dialog", "dialog");
    const format = page.add("bip85-wallet-account-export-format", "select", dialog);
    format.value = accountFormat;
    for (const action of ["publicCopy", "privateCopy"]) {
      const button = page.add(`fixture-${action}`, "button", dialog);
      button.dataset.bip85Descriptor = action;
    }
  }
  vi.stubGlobal("Worker", FakeRecoveryWorker);
  vi.stubGlobal("__DERIVATION_WORKER_SOURCE__", "Synthetic passive worker, never executed");
  const createUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:synthetic-child");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const seeds: Uint8Array[] = [];
  let sourceReads = 0;
  const errors: string[] = [];
  const copyText = vi.fn<Parameters<typeof installBip85ChildWallet>[0]["copyText"]>(async () => {});
  let revealed = false;
  const child = installBip85ChildWallet({
    document: page.asDocument(),
    coinFamilies: COIN_FAMILIES,
    getCoinAdapter,
    getDefaultCoinAdapter,
    getAdapterFamilyId,
    mnemonic: () => {
      sourceReads += 1;
      return PHRASE;
    },
    cryptoReady,
    secretsRevealed: () => revealed,
    setSecretsRevealed: (value) => {
      revealed = value;
    },
    mnemonicToSeed: (...args) => {
      const seed = mnemonicToSeed(...args);
      seeds.push(seed);
      return seed;
    },
    createWorker: () => new DerivationWorkerClient(),
    copyText,
    copyBulkFrom: async () => {},
    downloadRowsFrom: async () => {},
    downloadText: () => {},
    showError: (text) => {
      errors.push(text);
    },
    showStatus: () => {},
  });
  child.initialize();
  child.cancelScheduledRefresh();
  const controls = child.controls();
  if (controls === null) throw new Error("The native fixture must expose derivation controls.");
  controls.count.value = "1";
  sourceReads = 0;
  return {
    child,
    page,
    seeds,
    errors,
    controls,
    createUrl,
    copyText,
    sourceReads: () => sourceReads,
  };
}

function reply(child: ReturnType<typeof fixture>, accountDescriptors = false) {
  const worker = FakeRecoveryWorker.latest;
  worker.reply({ type: "ready" });
  const request: unknown = worker.postMessage.mock.calls[0]?.[0];
  if (
    typeof request !== "object" ||
    request === null ||
    !("id" in request) ||
    typeof request.id !== "number"
  )
    throw new Error("The actual worker client must post its admitted request.");
  const result: DerivationResult = {
    id: child.child.adapter()?.id ?? "synthetic",
    title: "Synthetic",
    networkLabel: "mainnet",
    pathTemplate: "m/i",
    basicSummary: [],
    summary: [],
    notices: [],
    ...(accountDescriptors ? { accountDescriptors: AccountDescriptorFixture.create() } : {}),
    rows: [
      {
        index: 0,
        path: "m/0",
        title: "Synthetic row",
        basic: [field("address", "Address", "synthetic public address")],
        advanced: [],
      },
    ],
  };
  worker.reply({ id: request.id, type: "derive", ok: true, result });
  return { worker, result };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("unlocks the child operation when native worker construction fails", async () => {
  const f = fixture();
  vi.stubGlobal(
    "Worker",
    class {
      constructor() {
        throw new Error("Synthetic native constructor fault");
      }
    },
  );
  await expect(f.child.derive()).resolves.toBeUndefined();
  expect(f.page.require("derive-bip85-wallet").disabled).toBe(false);
  expect(f.page.require("bip85-wallet-error").hidden).toBe(false);
  f.child.clear();
});

it("wipes the owned child seed synchronously when Clear revokes active work", async () => {
  const f = fixture();
  const pending = f.child.derive();
  FakeRecoveryWorker.latest.reply({ type: "ready" });
  f.child.clear();
  try {
    expect(f.seeds[0]?.every((byte) => byte === 0)).toBe(true);
  } finally {
    await pending;
  }
  expect(f.child.hasResults()).toBe(false);
});

it("unlocks a completed child operation even if native worker cleanup fails", async () => {
  const f = fixture();
  const pending = f.child.derive();
  const { worker } = reply(f);
  worker.terminate.mockImplementationOnce(() => {
    throw new Error("Synthetic native teardown fault");
  });
  await expect(pending).resolves.toBeUndefined();
  expect(f.page.require("derive-bip85-wallet").disabled).toBe(false);
  expect(f.seeds.every((seed) => seed.every((byte) => byte === 0))).toBe(true);
  f.child.clear();
});

it("keeps a complete child result and releases its seed after normal derivation", async () => {
  const f = fixture();
  const pending = f.child.derive();
  reply(f);
  await pending;
  expect(f.child.hasResults()).toBe(true);
  expect(f.page.require("bip85-wallet-results").hidden).toBe(false);
  expect(f.page.require("derive-bip85-wallet").disabled).toBe(false);
  expect(f.seeds.every((seed) => seed.every((byte) => byte === 0))).toBe(true);
  f.child.clear();
});

it("revokes rendered child secrets when Clear removes their native nodes", async () => {
  const f = fixture();
  // ID fixtures create siblings by default; match the real result-root ancestry for disclosure.
  f.page
    .require("bip85-wallet-results")
    .append(
      f.page.require("bip85-wallet-summary"),
      f.page.require("bip85-wallet-list"),
      f.page.require("bip85-wallet-notices"),
    );
  const pending = f.child.derive();
  const { result } = reply(f);
  result.rows[0]!.advanced.push(field("privateKey", "Private key", "synthetic private", true));
  await pending;
  // The page's one Basic/Advanced mode, which the child wallet's switch sets too.
  ResultMode.of(f.page.asDocument()).set("advanced");
  f.page.require("bip85-wallet-toggle-secrets").click();
  f.child.setSecretsVisible(true);
  const nodes = f.page.require("bip85-wallet-results").querySelectorAll(".secret-value");
  expect(nodes.length).toBeGreaterThan(0);
  expect(nodes.every((node) => node.textContent === "synthetic private")).toBe(true);
  f.child.clear();
  expect(nodes.every((node) => node.textContent === "")).toBe(true);
  for (const node of nodes) updateSecretVisibility(node as unknown as HTMLElement, true);
  expect(nodes.every((node) => node.textContent === "")).toBe(true);
});

it("does not read a concealed child field before the clipboard owner admits the copy", async () => {
  const f = fixture();
  const pending = f.child.derive();
  const { result } = reply(f);
  await pending;
  let reads = 0;
  let value = "public synthetic private-field fixture";
  result.rows[0]!.advanced.push({
    key: "privateKey",
    label: "Private key",
    secret: true,
    get value() {
      reads += 1;
      return value;
    },
    set value(next: string) {
      value = next;
    },
  });
  const button = f.page.add(
    "synthetic-forged-copy",
    "button",
    f.page.require("bip85-wallet-results"),
  );
  Object.assign(button.dataset, { copyField: "privateKey", copyScope: "row", copyRow: "0" });
  try {
    button.click();
    expect(reads).toBe(0);
  } finally {
    f.child.clear();
  }
});

it("refuses an oversized child range before any seed or native worker is allocated", async () => {
  const f = fixture();
  f.controls.count.value = "201";
  await f.child.derive();
  expect(f.seeds).toHaveLength(0);
  expect(f.sourceReads()).toBe(0);
  expect(f.createUrl).not.toHaveBeenCalled();
  expect(f.page.require("bip85-wallet-error").textContent).toContain("limited to 200");
  f.child.clear();
});

/** A number field's validity as a browser judges it: a whole number from its min to its max. */
function withinLimits(field: HTMLInputElement): boolean {
  const value = Number(field.value);
  return Number.isInteger(value) && value >= Number(field.min) && value <= Number(field.max);
}

/** Types a start index and a number of results into the child wallet, as a person edits them. */
function enterRange(f: ReturnType<typeof fixture>, start: string, count: string): void {
  for (const [field, value] of [
    [f.controls.start, start],
    [f.controls.count, count],
  ] as const) {
    field.value = value;
    field.dispatchEvent(new Event("input"));
  }
  f.child.cancelScheduledRefresh();
}

// The child wallet's limit holds alike in its number field, its preview and its Derive: 200 rows
// per branch, fewer where the derivation type's range ends sooner (AUD-043-UI003).
it.each([
  [0, 199, "200", "m/44'/5'/0'/0/0…198"],
  [0, 200, "200", "m/44'/5'/0'/0/0…199"],
  [0, 201, "200", "The embedded child-wallet view is limited to 200 results per branch."],
  [MAX_BIP32_INDEX, 1, "1", "m/44'/5'/0'/0/2147483647"],
  [MAX_BIP32_INDEX, 2, "1", "Enter valid integer controls to preview the path."],
] as const)(
  "holds a Dash Core child wallet from index %i with %i result(s) to its max of %s",
  async (start, count, max, preview) => {
    const f = fixture();
    f.controls.coin.value = "dash";
    f.controls.coin.dispatchEvent(new Event("change"));
    enterRange(f, String(start), String(count));
    expect(f.child.adapter()?.id).toBe("dash-core");
    const admitted = preview.startsWith("m/");
    expect([f.controls.count.max, withinLimits(f.controls.count)]).toEqual([max, admitted]);
    expect(f.controls.preview.textContent).toBe(preview);
    // Dash Core's CoinJoin paths show no row past the limit either.
    expect(f.page.require("bip85-wallet-coinjoin-help").text).not.toMatch(/…200\b/u);
    const pending = f.child.derive();
    if (admitted) {
      FakeRecoveryWorker.latest.reply({ type: "ready" });
      expect(FakeRecoveryWorker.latest.postMessage.mock.calls[0]?.[0]).toMatchObject({
        type: "derive",
        adapterId: "dash-core",
        input: { start },
      });
      f.child.clear();
      await pending;
    } else {
      await pending;
      expect([f.createUrl.mock.calls.length, f.seeds.length, f.sourceReads()]).toEqual([0, 0, 0]);
      expect(f.page.require("bip85-wallet-error").hidden).toBe(false);
      f.child.clear();
    }
  },
);

/** Opens the child wallet's derivation type `id` by its tab. */
function openType(f: ReturnType<typeof fixture>, id: string): void {
  f.controls.protocolTabs.querySelector<HTMLButtonElement>(`[data-adapter-id="${id}"]`)!.click();
  f.child.cancelScheduledRefresh();
  expect(f.child.adapter()?.id).toBe(id);
}

// The child wallet keeps its settings from one derivation type to the next as the original wallet
// does: a type without an account leaves the one chosen before (AUD-044-UI001).
it.each([
  ["mainnet", "dash-identity", "5"],
  ["mainnet", "dash-masternode", "5"],
  ["mainnet", "dash-platform", "5"],
  ["testnet", "dash-identity", "1"],
  ["testnet", "dash-masternode", "1"],
])(
  "keeps a Dash child wallet's %s account and range through a visit to %s",
  (network, visited, coinType) => {
    const f = fixture();
    f.controls.coin.value = "dash";
    f.controls.coin.dispatchEvent(new Event("change"));
    for (const [field, value] of [
      [f.controls.network, network],
      [f.controls.account, "7"],
    ] as const) {
      field.value = value;
      field.dispatchEvent(new Event("change"));
    }
    enterRange(f, "4", "1");
    const path = `m/44'/${coinType}'/7'/0/4`;
    expect(f.controls.preview.textContent).toBe(path);
    openType(f, visited);
    openType(f, "dash-core");
    expect([f.controls.network.value, f.controls.account.value]).toEqual([network, "7"]);
    expect(f.controls.preview.textContent).toBe(path);
    // The account edited by the person is the one kept, account 0 included.
    f.controls.account.value = "0";
    f.controls.account.dispatchEvent(new Event("input"));
    openType(f, visited);
    openType(f, "dash-core");
    expect(f.controls.preview.textContent).toBe(`m/44'/${coinType}'/0'/0/4`);
    f.child.clear();
  },
);

it("leaves the main wallet's Number of results its derivation type's limit (AUD-043-UI003)", () => {
  const { view } = new DeriverViewFixture();
  const dash = getCoinAdapter("dash-core");
  view.configureControls(dash);
  expect(view.controls.count.max).toBe(String(MAX_BIP32_INDEX + 1));
  view.controls.start.value = String(MAX_BIP32_INDEX);
  view.updatePathPreview(dash);
  expect(view.controls.count.max).toBe(String(MAX_BIP32_INDEX + 1));
});

// Derive refuses the child's settings with the refusal's own text, as the main wallet does with
// the same settings (main-derivation.test.ts), and allocates nothing (AUD-043-UI003).
it.each([
  [String(MAX_BIP32_INDEX), "2", "The requested index range exceeds 2147483647."],
  ["", "1", "Start index must be an integer from 0 to 2147483647."],
])(
  "answers a child Derive from start %j with %s result(s) with the refusal's text",
  async (start, count, text) => {
    const f = fixture();
    enterRange(f, start, count);
    await f.child.derive();
    const error = f.page.require("bip85-wallet-error");
    expect([error.hidden, error.textContent]).toEqual([false, text]);
    expect([f.createUrl.mock.calls.length, f.seeds.length, f.sourceReads()]).toEqual([0, 0, 0]);
    f.child.clear();
  },
);

it("hides the child wallet's Derived line with its rows, so a later refusal stands alone (R69 L-1)", async () => {
  const f = fixture();
  const pending = f.child.derive();
  reply(f);
  await pending;
  const status = f.page.require("bip85-wallet-status");
  expect([status.hidden, status.textContent]).toEqual([
    false,
    "Derived 1 result per selected branch from the child seed.",
  ]);
  f.controls.count.value = "201";
  f.controls.count.dispatchEvent(new Event("input"));
  f.child.cancelScheduledRefresh();
  await f.child.derive();
  expect(f.child.hasResults()).toBe(false);
  expect(f.page.require("bip85-wallet-error").textContent).toBe(
    "The embedded child-wallet view is limited to 200 results per branch.",
  );
  expect(status.hidden).toBe(true);
});

it("refuses a closed cryptographic gate before reading the child source", async () => {
  const f = fixture(undefined, () => false);
  await f.child.derive();
  expect(f.sourceReads()).toBe(0);
  expect(f.createUrl).not.toHaveBeenCalled();
  expect(f.page.require("bip85-wallet-error").hidden).toBe(false);
  f.child.clear();
});

it("does not unlock a replacement child run when its cancelled predecessor settles", async () => {
  const f = fixture();
  const first = f.child.derive();
  FakeRecoveryWorker.latest.reply({ type: "ready" });
  const second = f.child.derive();
  await first;
  expect(f.page.require("derive-bip85-wallet").disabled).toBe(true);
  reply(f);
  await second;
  expect(f.child.hasResults()).toBe(true);
  expect(f.page.require("derive-bip85-wallet").disabled).toBe(false);
  f.child.clear();
});

it("discards a completed result if Clear revokes it during native worker retirement", async () => {
  const f = fixture();
  const pending = f.child.derive();
  const { worker, result } = reply(f);
  worker.terminate.mockImplementationOnce(() => f.child.clear());
  await pending;
  expect(f.child.hasResults()).toBe(false);
  expect(f.page.require("bip85-wallet-results").hidden).toBe(true);
  expect(result.rows).toHaveLength(0);
});

it.each(["raw", "core"])(
  "binds child account export through the shared %s policy",
  async (format) => {
    const f = fixture(format);
    const pending = f.child.derive();
    const { result } = reply(f, true);
    await pending;
    const publicButton = f.page.require("fixture-publicCopy");
    const privateButton = f.page.require("fixture-privateCopy");
    expect(publicButton.disabled).toBe(false);
    expect(privateButton.disabled).toBe(true);
    publicButton.click();
    const publicText = f.copyText.mock.calls[0]?.[1];
    expect(publicText).toBe(
      format === "raw"
        ? result.accountDescriptors?.publicText
        : 'importdescriptors \'[{"desc":"pkh(xpub/0/*)","timestamp":0,"active":true,"internal":false},{"desc":"pkh(xpub/1/*)","timestamp":0,"active":true,"internal":true}]\'',
    );
    expect(f.copyText.mock.calls[0]?.[2]).toBe(false);
    f.page.require("bip85-wallet-toggle-secrets").click();
    f.child.setSecretsVisible(true);
    expect(privateButton.disabled).toBe(false);
    privateButton.click();
    expect(f.copyText.mock.calls[1]?.[2]).toBe(true);
    f.child.clear();
    expect(publicButton.disabled).toBe(true);
    expect(privateButton.disabled).toBe(true);
  },
);

it("shows a note of the workspace about one coin only while that coin is chosen", () => {
  const f = fixture();
  const workspace = f.page.require("bip85-wallet-workspace");
  const note = (id: string, family: string) => {
    const element = f.page.add(id, "p", workspace);
    element.dataset.coinFamilyNote = family;
    element.hidden = true;
    return element;
  };
  const cardano = note("bip85-wallet-cardano-note", "cardano");
  const solana = note("synthetic-solana-note", "solana");
  const choose = (family: string) => {
    f.controls.coin.value = family;
    f.controls.coin.dispatchEvent(new Event("change"));
    f.child.cancelScheduledRefresh();
  };
  choose("cardano");
  expect([cardano.hidden, solana.hidden]).toEqual([false, true]);
  choose("solana");
  expect([cardano.hidden, solana.hidden]).toEqual([true, false]);
  choose("bitcoin");
  expect([cardano.hidden, solana.hidden]).toEqual([true, true]);
  f.child.clear();
});

it("keeps child results when a range field repeats its counted edit as change (R65 L-3)", async () => {
  const f = fixture();
  f.controls.count.dispatchEvent(new Event("input"));
  f.child.cancelScheduledRefresh();
  const pending = f.child.derive();
  reply(f);
  await pending;
  expect(f.child.hasResults()).toBe(true);
  // Focus leaves the field: the browser repeats the counted edit as change.
  f.controls.count.dispatchEvent(new Event("change"));
  expect(f.child.hasResults()).toBe(true);
  expect(f.page.require("bip85-wallet-results").hidden).toBe(false);
  f.controls.count.value = "2";
  f.controls.count.dispatchEvent(new Event("change"));
  f.child.cancelScheduledRefresh();
  expect(f.child.hasResults()).toBe(false);
  expect(f.page.require("bip85-wallet-results").hidden).toBe(true);
});

it("derives the hidden child wallet again after a child passphrase edit (R65 M-1)", async () => {
  vi.useFakeTimers();
  const page = new CompleteIdPage();
  const byId = (id: string) => page.require(id);
  byId("bip85-application").value = "bip39";
  byId("bip85-index").value = "0";
  byId("bip85-words").value = "12";
  byId("bip85-bytes").value = "32";
  byId("bip85-child-passphrase").value = "";
  byId("bip85-wallet-workspace").hidden = true;
  /** Row 0 address of every child-wallet derivation, in order. */
  const derived: string[] = [];
  const feature = installBip85Feature({
    document: page.asDocument(),
    coinFamilies: COIN_FAMILIES,
    getCoinAdapter,
    getDefaultCoinAdapter,
    getAdapterFamilyId,
    parentMnemonic: () => PHRASE,
    parentPassphrase: () => "",
    mnemonicMayBeComplete: () => true,
    cryptoReady: () => true,
    secretsRevealed: () => false,
    setSecretsRevealed: () => {},
    mnemonicToSeed: (...args) => mnemonicToSeed(...args),
    // The worker's own derivations, run in the test process.
    createWorker: () =>
      ({
        ready: async () => {},
        deriveBip85: async (seed: Uint8Array, options: Bip85RequestOptions) =>
          Bip85.derive(seed.slice(), options),
        derive: async (adapterId: string, input: CoinDerivationInput) => {
          const result = await getRuntimeCoinAdapter(adapterId).derive({
            ...input,
            seed: input.seed.slice(),
          });
          derived.push(result.rows[0]?.basic.find(({ key }) => key === "address")?.value ?? "");
          return result;
        },
        terminate: () => {},
      }) as unknown as DerivationWorkerClient,
    copyText: async () => {},
    copyBulkFrom: async () => {},
    downloadRowsFrom: async () => {},
    downloadText: () => {},
    showError: () => {},
    showStatus: () => {},
  });
  try {
    await feature.derive();
    const toggle = () => byId("open-bip85-wallet").click();
    toggle();
    await vi.runAllTimersAsync();
    expect(derived).toEqual(["bc1p9mvfaxkylnxjflv9udw9qlht9c24puwej8qlq3akg0rpu73eccesg5sxpt"]);
    toggle();
    byId("bip85-child-passphrase").value = "TREZOR";
    byId("bip85-child-passphrase").dispatchEvent(new Event("input"));
    await vi.runAllTimersAsync();
    expect(byId("bip85-wallet-results").hidden).toBe(true);
    toggle();
    await vi.runAllTimersAsync();
    expect(byId("bip85-wallet-workspace").hidden).toBe(false);
    expect(byId("bip85-wallet-results").hidden).toBe(false);
    expect(derived).toEqual([
      "bc1p9mvfaxkylnxjflv9udw9qlht9c24puwej8qlq3akg0rpu73eccesg5sxpt",
      "bc1p7jlhtvwnxw6ddsww85rd0s80msfkek8zs2q6seytaa5kwyyzqh8qzq9yw7",
    ]);
  } finally {
    feature[Symbol.dispose]();
  }
});

/** Which derivation type of the child wallet is checked, reached by Tab and focused. */
function typeStates(f: ReturnType<typeof fixture>) {
  const tabs = [
    ...f.controls.protocolTabs.querySelectorAll<HTMLButtonElement>("[data-adapter-id]"),
  ];
  const ids = (shown: (tab: HTMLButtonElement) => boolean) =>
    tabs.filter(shown).map((tab) => tab.dataset.adapterId);
  return {
    checked: ids((tab) => tab.getAttribute("aria-checked") === "true"),
    reached: ids((tab) => tab.tabIndex === 0),
    focused: ids((tab) => tab.ownerDocument.activeElement === tab),
  };
}

it("moves between the child's derivation types with the arrow keys, Home and End (AUD-045-UI004)", () => {
  const f = fixture();
  f.controls.coin.value = "dash";
  f.controls.coin.dispatchEvent(new Event("change"));
  const types = [
    ...f.controls.protocolTabs.querySelectorAll<HTMLButtonElement>("[data-adapter-id]"),
  ];
  const ids = types.map((tab) => tab.dataset.adapterId);
  const [first, second] = ids;
  const last = ids.at(-1);
  types.find((tab) => tab.getAttribute("aria-checked") === "true")!.focus();
  for (const [key, expected] of [
    ["Home", first],
    ["ArrowRight", second],
    ["ArrowLeft", first],
    ["ArrowUp", last],
    ["ArrowDown", first],
    ["End", last],
    ["Home", first],
  ] as const) {
    // The tabs were drawn again: the key goes to the one that holds the focus now.
    const focused = f.page.activeElement!;
    const event = Object.assign(new Event("keydown", { bubbles: true, cancelable: true }), { key });
    focused.dispatchEvent(event);
    f.child.cancelScheduledRefresh();
    expect(event.defaultPrevented, key).toBe(true);
    expect(typeStates(f), key).toEqual({
      checked: [expected],
      reached: [expected],
      focused: [expected],
    });
    expect(f.child.adapter()?.id, key).toBe(expected);
  }
  f.child.clear();
});

it("keeps the child's results when its shown derivation type is chosen again (AUD-045-UI003)", async () => {
  const f = fixture();
  const pending = f.child.derive();
  reply(f);
  await pending;
  f.page.require("bip85-wallet-select-none").click();
  const selected = () => f.page.require("bip85-wallet-selected-count").textContent;
  expect(selected()).toBe("0");
  const shown = f.child.adapter()!.id;
  vi.useFakeTimers();
  openType(f, shown);
  f.controls.protocolTabs.querySelector<HTMLButtonElement>(`[data-adapter-id="${shown}"]`)!.click();
  await vi.runAllTimersAsync();
  expect(FakeRecoveryWorker.latest.postMessage).toHaveBeenCalledOnce();
  expect(f.child.hasResults()).toBe(true);
  expect(selected()).toBe("0");
  f.child.clear();
});

it("opens again on the first coin's default derivation type after a reset (AUD-045-UI002)", () => {
  const f = fixture();
  const state = () => [
    f.controls.coin.value,
    typeStates(f).checked,
    f.controls.account.value,
    f.controls.start.value,
    f.controls.count.value,
    f.controls.preview.textContent,
  ];
  f.child.resetFeatures();
  const initial = state();
  const change = (
    field: { value: string; dispatchEvent(event: Event): boolean },
    value: string,
  ) => {
    field.value = value;
    field.dispatchEvent(new Event("change"));
  };
  openType(f, "bitcoin-legacy");
  change(f.controls.account, "7");
  f.child.resetFeatures();
  expect(state()).toEqual(initial);
  change(f.controls.coin, "dash");
  openType(f, "dash-platform");
  f.child.resetFeatures();
  expect(state()).toEqual(initial);
  // Nothing of the visit is kept for the type either.
  openType(f, "bitcoin-legacy");
  expect(f.controls.account.value).toBe("0");
  f.child.clear();
});
