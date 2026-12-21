import { afterEach, describe, expect, it, vi } from "vitest";
import { createKeyDerivationController } from "../src/ui/controller.js";
import type { KeyDerivationView } from "../src/ui/view.js";
import { AddressSearch } from "../src/ui/address-search-feature.js";
import { detectMultiChainMatcherTargets } from "@ckd/recovery/matcher-targets-multichain.js";
import { generationViews } from "./fake-generation-view.js";
import { settlePromises } from "./fake-recovery-page.js";
import { clearAll } from "@ckd/test-support/clear-all.js";

class Control extends EventTarget {
  value = "";
  checked = false;
  disabled = false;
  querySelectorAll(): Control[] {
    return [];
  }
  click(): void {
    this.dispatchEvent(new Event("click"));
  }
  input(): void {
    this.dispatchEvent(new Event("input"));
  }
}

function fixture() {
  vi.stubGlobal("window", {
    addEventListener: vi.fn(),
    setTimeout: vi.fn(() => 0),
    clearTimeout: vi.fn(),
  });
  const names = [
    "document",
    "form",
    "mnemonic",
    "passphrase",
    "exportFormat",
    "resultReceiveTab",
    "resultChangeTab",
    "resultCoinJoinTab",
    "resultCoinJoinExternalTab",
    "resultCoinJoinInternalTab",
    "toggleSensitiveValues",
    "toggleResultSecrets",
    "copyMnemonicButton",
    "copyWatchOnlyButton",
    "downloadWatchOnlyButton",
    "cancelDerivationButton",
    "expectedAddress",
    "searchStart",
    "searchCount",
    "searchAddressButton",
    "generate12Button",
    "generate15Button",
    "generate18Button",
    "generate21Button",
    "generate24Button",
    "selectAllButton",
    "selectNoneButton",
    "selectInvertButton",
  ];
  const fields = Object.fromEntries(names.map((name) => [name, new Control()]));
  const controls = Object.fromEntries(
    [
      "coin",
      "protocolTabs",
      "network",
      "account",
      "branchInput",
      "branchSelect",
      "includeChange",
      "includeCoinJoin",
      "includeLegacyMobile",
      "start",
      "count",
    ].map((name) => [name, new Control()]),
  );
  controls.network!.value = "mainnet";
  controls.account!.value = "0";
  controls.start!.value = "0";
  controls.count!.value = "1";
  controls.includeChange!.checked = true;
  fields.mnemonic!.value = "public synthetic phrase";
  fields.expectedAddress!.value = "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA";
  fields.searchStart!.value = "0";
  fields.searchCount!.value = "5000";
  const methods = new Map<string, ReturnType<typeof vi.fn>>();
  const method = (key: string) => {
    if (!methods.has(key)) methods.set(key, vi.fn());
    return methods.get(key)!;
  };
  const addressSearch = {
    panel: new Control(),
    button: fields.searchAddressButton,
    expectedAddress: fields.expectedAddress,
    searchStart: fields.searchStart,
    searchCount: fields.searchCount,
    unavailable: new Control(),
    result: new Control(),
  };
  const { generationProgress, generationOutlook } = generationViews();
  const view = new Proxy(
    {
      ...fields,
      controls,
      addressSearch,
      descriptorButtons: {},
      generationProgress,
      generationOutlook,
    },
    {
      get(target, key: string) {
        return key in target ? target[key as keyof typeof target] : method(key);
      },
    },
  ) as unknown as KeyDerivationView;
  const seed = new Uint8Array(64).fill(7);
  type Match = { id: string; index: number; path: string; address: string; role?: string }[];
  let resolve!: (value: Match) => void;
  let reject!: (cause: Error) => void;
  const pending = new Promise<Match>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  // Intentionally ignore terminate: obsolete completions must be guarded too.
  const worker = { searchMany: vi.fn(() => pending), terminate: vi.fn() };
  const startup = {
    selfTest: async () => ({ passed: true, checks: [], durationMs: 0 }),
    terminate: vi.fn(),
  };
  const createWorker = vi
    .fn()
    .mockReturnValueOnce(startup)
    .mockReturnValueOnce(worker)
    // A derivation worker that never answers: the derivation a new phrase starts stays pending.
    .mockImplementation(() => ({
      ready: async () => undefined,
      derive: () => new Promise(() => {}),
      terminate: vi.fn(),
    }));
  const adapter = {
    id: "bitcoin-bip44",
    variantLabel: "BIP44",
    defaults: { branch: 0 },
    addressBranches: { receive: 0, change: 1 },
    fieldRoles: { addresses: ["address"], publicKeys: [], privateKeys: [] },
  };
  const mnemonicToSeed = vi
    .fn()
    .mockReturnValueOnce(seed)
    .mockImplementation(() => new Uint8Array(64).fill(9));
  const dependencies = {
    coinFamilies: [{ id: "bitcoin", label: "Bitcoin" }],
    getAdapterFamilyId: () => "bitcoin",
    getCoinAdapter: () => adapter,
    getDefaultCoinAdapter: () => adapter,
    buildInfo: {},
    generateMnemonic: vi.fn(() => "replacement phrase"),
    mnemonicToSeed,
    runBip39SelfTest: () => ({ passed: true, checks: [], durationMs: 0 }),
    runRecoveryBackupSelfTest: () => ({ passed: true, checks: [], durationMs: 0 }),
    setRecoveryControlsEnabled: vi.fn(),
    writeClipboard: vi.fn(),
    downloadBlob: vi.fn(),
    downloadText: vi.fn(),
    createWorker,
    addressSearch: new AddressSearch(detectMultiChainMatcherTargets),
  } as unknown as Parameters<typeof createKeyDerivationController>[1];
  createKeyDerivationController(view, dependencies).start();
  return { fields, controls, method, worker, resolve, reject, seed, createWorker, mnemonicToSeed };
}

describe("known-address search lifecycle", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("refuses an invalid search range before deriving a seed or creating a worker", async () => {
    const f = fixture();
    await settlePromises();
    f.fields.searchCount!.value = "5001";
    f.fields.searchAddressButton!.click();
    await settlePromises();
    expect(f.mnemonicToSeed).not.toHaveBeenCalled();
    expect(f.worker.searchMany).not.toHaveBeenCalled();
    expect(f.createWorker).toHaveBeenCalledOnce();
    expect(f.method("showError")).toHaveBeenCalledWith(expect.stringContaining("5000"));
  });

  const COUNT_REFUSAL = "Search count must be an integer from 1 to 5000.";
  const START_REFUSAL = "Search start must be a non-negative integer.";
  // A fraction that a double rounds to a whole number is no whole number (AUD-040-FUN006), as the
  // main integer parser holds (AUD-038-FUN002).
  it.each([
    ["searchCount", "", COUNT_REFUSAL],
    ["searchCount", "1.0000000000000000001", COUNT_REFUSAL],
    ["searchCount", "4999.99999999999999999", COUNT_REFUSAL],
    ["searchCount", "0", COUNT_REFUSAL],
    ["searchCount", "5001", COUNT_REFUSAL],
    ["searchStart", "", START_REFUSAL],
    ["searchStart", "2.0000000000000000001", START_REFUSAL],
  ])("refuses %s %j before any seed is made", async (name, text, refusal) => {
    const f = fixture();
    await settlePromises();
    f.fields[name]!.value = text;
    f.fields.searchAddressButton!.click();
    await settlePromises();
    expect(f.mnemonicToSeed).not.toHaveBeenCalled();
    expect(f.worker.searchMany).not.toHaveBeenCalled();
    expect(f.method("showError")).toHaveBeenCalledWith(refusal);
  });

  it.each([
    ["1", "0", 0, 1],
    ["2.0", "0", 0, 2],
    ["5000", "2e0", 2, 200],
  ])("searches count %j from start %j exactly", async (count, start, first, size) => {
    const f = fixture();
    await settlePromises();
    f.fields.searchCount!.value = count;
    f.fields.searchStart!.value = start;
    f.fields.searchAddressButton!.click();
    expect(f.worker.searchMany).toHaveBeenCalledWith(
      "bitcoin-bip44",
      expect.anything(),
      expect.anything(),
      first,
      size,
    );
  });

  it("wipes an active search seed and completes Clear despite native teardown failure", async () => {
    const f = fixture();
    await settlePromises();
    f.fields.searchAddressButton!.click();
    f.worker.terminate.mockImplementationOnce(() => {
      throw new Error("Synthetic native teardown refusal");
    });
    clearAll(f.fields.document!);
    const wiped = f.seed.every((byte) => byte === 0);
    f.resolve([]);
    await settlePromises();
    expect(wiped).toBe(true);
    expect(f.method("clearAllInputs")).toHaveBeenCalledOnce();
    expect(f.method("setSearchRunning")).toHaveBeenCalledWith(false);
    expect(f.method("showError")).toHaveBeenCalledWith(expect.stringContaining("released"));
  });

  it("passes the mnemonic and Unicode BIP39 passphrase to seed derivation verbatim", async () => {
    const f = fixture();
    // The startup self-tests finish before the search controls are enabled.
    await settlePromises();
    const mnemonic =
      "  abandon   abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about  ";
    const passphrase = ' кириллица 中文 "quotes" \\ \n\t 🔑 ';
    f.fields.mnemonic!.value = mnemonic;
    f.fields.passphrase!.value = passphrase;
    f.fields.searchAddressButton!.click();
    expect(f.mnemonicToSeed).toHaveBeenCalledWith(mnemonic, passphrase);
  });

  it.each([
    "Clear",
    "generate12Button",
    "generate15Button",
    "generate18Button",
    "generate21Button",
    "generate24Button",
    "mnemonic",
    "passphrase",
    "expectedAddress",
    "searchStart",
    "searchCount",
    "network",
    "account",
    "includeChange",
    "includeCoinJoin",
  ])("releases seed and rejects stale matches after %s", async (name) => {
    const f = fixture();
    // The startup self-tests finish before the search controls are enabled.
    await settlePromises();
    f.fields.searchAddressButton!.click();
    expect(f.worker.searchMany).toHaveBeenCalledOnce();
    if (name === "Clear") clearAll(f.fields.document!);
    else {
      const control = f.fields[name] ?? f.controls[name]!;
      if (name.endsWith("Button")) control.click();
      else control.input();
    }
    expect(f.worker.terminate).toHaveBeenCalledOnce();
    expect(f.seed.every((byte) => byte === 0)).toBe(true);
    f.method("showSearchResult").mockClear();
    f.method("showError").mockClear();
    f.resolve([{ id: "payment", index: 1, path: "old/path", address: "original-address" }]);
    await settlePromises();
    expect(f.worker.searchMany).toHaveBeenCalledOnce();
    expect(f.method("showSearchResult")).not.toHaveBeenCalled();
    expect(f.method("showError")).not.toHaveBeenCalled();
  });

  it("does not surface an obsolete worker rejection after Clear All", async () => {
    const f = fixture();
    // The startup self-tests finish before the search controls are enabled.
    await settlePromises();
    f.fields.searchAddressButton!.click();
    clearAll(f.fields.document!);
    f.method("showError").mockClear();
    f.reject(new Error("late worker failure"));
    await settlePromises();
    expect(f.method("showError")).not.toHaveBeenCalled();
    expect(f.seed.every((byte) => byte === 0)).toBe(true);
  });

  it("uses the original address and account snapshot for both branches", async () => {
    const f = fixture();
    // The startup self-tests finish before the search controls are enabled.
    await settlePromises();
    f.fields.searchAddressButton!.click();
    f.fields.expectedAddress!.value = "another-address";
    f.controls.account!.value = "9";
    f.resolve([]);
    // Fifty worker requests, each answered after a few promise turns, then the cleanup.
    for (let turn = 0; turn < 10; turn += 1) await settlePromises();
    // 5,000 indexes of the receive and the change branch, four batches of 50 per worker request.
    const request = (branch: number, start: number) => [
      "bitcoin-bip44",
      expect.objectContaining({ account: 0, network: "mainnet", branch }),
      [
        { id: "payment", address: "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA" },
        { id: "named", address: "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA", fieldKeys: ["address"] },
      ],
      start,
      200,
    ];
    expect(f.worker.searchMany).toHaveBeenCalledTimes(50);
    expect(f.worker.searchMany).toHaveBeenNthCalledWith(1, ...request(0, 0));
    expect(f.worker.searchMany).toHaveBeenNthCalledWith(50, ...request(1, 4800));
    expect(f.worker.terminate).toHaveBeenCalledOnce();
    expect(f.seed.every((byte) => byte === 0)).toBe(true);
  });
  it.each([
    [
      { role: "Owner key", path: "m/9'/5'/3'/2'/3" },
      "Found at index 3 of the receive addresses: Owner key at m/9'/5'/3'/2'/3.",
    ],
    [{ path: "m/44'/0'/0'/0/3" }, "Found at index 3 of the receive addresses: m/44'/0'/0'/0/3."],
  ])("names the found key's role and full path: %j", async (key, shown) => {
    const f = fixture();
    await settlePromises();
    f.fields.searchAddressButton!.click();
    f.resolve([{ id: "named", index: 3, address: "found-address", ...key }]);
    await settlePromises();
    expect(f.method("showSearchResult")).toHaveBeenLastCalledWith(shown, true);
  });

  it("shows a failed search as an error, never as a confirmed absence", async () => {
    const f = fixture();
    await settlePromises();
    f.fields.searchAddressButton!.click();
    f.reject(new Error("Synthetic worker fault with arbitrary supplied text"));
    await settlePromises();
    expect(f.method("showError")).toHaveBeenLastCalledWith("Address search failed.");
    const shown = f.method("showSearchResult").mock.calls.map(([text]) => String(text));
    expect(shown.some((text) => text.includes("Not found"))).toBe(false);
    expect(shown.some((text) => text.includes("arbitrary supplied text"))).toBe(false);
  });
});
