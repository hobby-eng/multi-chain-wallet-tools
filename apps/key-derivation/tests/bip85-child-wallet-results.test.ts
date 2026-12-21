// The BIP85 child wallet's results belong to the child panel. Copy and Save beside a child field
// write the child's own value, with a main result on the page or not and after a re-derivation,
// and the main panel acts only on the buttons it rendered (AUD-040-API001). The real main panel,
// view and child wallet run on one synthetic page; the worker's derivations run in this process.
// Public test data only: "abandon … about" and its BIP85 child phrase at index 0.
import { HDKey } from "@scure/bip32";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COIN_FAMILIES,
  getAdapterFamilyId,
  getCoinAdapter,
  getDefaultCoinAdapter,
  type CoinDerivationInput,
} from "@ckd/coins/registry.js";
import { getRuntimeCoinAdapter } from "@ckd/coins/runtime-registry.js";
import { deriveDashMultisig } from "@ckd/coins/dash/multisig.js";
import { entropyToEnglishMnemonic, mnemonicToSeed } from "@ckd/core/bip39.js";
import { Bip85 } from "@ckd/core/bip85.js";
import { hexToBytes } from "@ckd/core/crypto.js";
import type { DerivationResult } from "@ckd/core/types.js";
import { DerivationResults } from "@ckd/ui/derivation-results.js";
import { DeriverViewFixture } from "@ckd/test-support/deriver-view.js";
import { installBip85ChildWallet } from "../src/ui/bip85-child-wallet-feature.js";
import { DerivationResultPanel } from "../src/ui/derivation-result-panel.js";
import { renderResults } from "../src/ui/results.js";
import type { DerivationWorkerClient } from "../src/workers/derive-client.js";
import type { RecoveryTestElement } from "./fake-recovery-page.js";

const PARENT = `${"abandon ".repeat(11)}about`;

/** `phrase`'s seed for `use`, wiped afterwards. */
function withSeed<Value>(phrase: string, use: (seed: Uint8Array) => Value): Value {
  const seed = mnemonicToSeed(phrase, "");
  try {
    return use(seed);
  } finally {
    seed.fill(0);
  }
}

/** PARENT's BIP85 child phrase of 12 words at index 0. */
const CHILD = withSeed(PARENT, (seed) =>
  entropyToEnglishMnemonic(hexToBytes(Bip85.bip39(seed, 12, 0).entropyHex)),
);

/** The master key fingerprint of `phrase` in hex, as a key origin writes it. */
const fingerprint = (phrase: string): string =>
  withSeed(phrase, (seed) => HDKey.fromMasterSeed(seed).fingerprint.toString(16).padStart(8, "0"));

/** One file the page wrote. */
interface Download {
  text: string;
  fileName: string;
  mimeType: string;
}

/** The worker's own derivations, run in the test process. */
function inProcessWorker(): DerivationWorkerClient {
  return {
    ready: async () => {},
    derive: async (adapterId: string, input: CoinDerivationInput) =>
      getRuntimeCoinAdapter(adapterId).derive({ ...input, seed: input.seed.slice() }),
    terminate: () => {},
  } as unknown as DerivationWorkerClient;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The main panel and the child wallet on one page, both on Dash Purpose48 cosigner keys. */
function fixture() {
  const native = new DeriverViewFixture();
  const { view, page } = native;
  // The page's own nesting: each result area holds its account card and its rows.
  view.resultsRoot.append(view.summaryRoot, view.noticesRoot, view.listRoot);
  const childResults = page.add("bip85-wallet-results", "section");
  for (const id of ["bip85-wallet-summary", "bip85-wallet-notices", "bip85-wallet-list"])
    page.add(id, "div", childResults);
  for (const id of ["account", "branch-input", "start", "count"])
    page.add(`bip85-wallet-${id}`, "input");
  const downloads: Download[] = [];
  const downloadText = (text: string, fileName: string, mimeType: string) => {
    downloads.push({ text, fileName, mimeType });
  };
  const clipboard: string[] = [];
  const results = new DerivationResults();
  const adapter = getCoinAdapter("dash-multisig-p2sh");
  const panel = new DerivationResultPanel({
    view,
    results,
    adapter: () => adapter,
    feature: () => null,
    bip38: () => undefined,
    signing: () => undefined,
    bip85: () => null,
    silentPayment: () => undefined,
    release: (action) => action(),
    writeClipboard: async (text: string) => {
      clipboard.push(text);
    },
    downloadBlob: () => {},
    downloadText,
  });
  const copies: string[] = [];
  const errors: string[] = [];
  const child = installBip85ChildWallet({
    document: page.asDocument(),
    coinFamilies: COIN_FAMILIES,
    getCoinAdapter,
    getDefaultCoinAdapter,
    getAdapterFamilyId,
    mnemonic: () => CHILD,
    cryptoReady: () => true,
    secretsRevealed: () => panel.revealed,
    setSecretsRevealed: (revealed) => panel.setRevealed(revealed),
    mnemonicToSeed,
    createWorker: inProcessWorker,
    copyText: async (_button, text) => {
      copies.push(typeof text === "function" ? text() : text);
    },
    copyBulkFrom: async () => {},
    downloadRowsFrom: async () => {},
    downloadText,
    showError: (text) => {
      errors.push(text);
    },
    showStatus: () => {},
  });
  child.initialize();
  const controls = child.controls();
  if (controls === null) throw new Error("The child wallet must expose its controls.");
  controls.coin.value = "dash";
  controls.coin.dispatchEvent(new Event("change"));
  controls.protocolTabs
    .querySelector<HTMLButtonElement>('[data-adapter-id="dash-multisig-p2sh"]')
    ?.click();
  child.cancelScheduledRefresh();
  controls.count.value = "1";
  return { page, view, panel, results, child, controls, downloads, clipboard, copies, errors };
}

type Fixture = ReturnType<typeof fixture>;

/** PARENT's Dash Purpose48 cosigner keys shown as the main result. */
function showMain(f: Fixture): void {
  const result = withSeed(PARENT, (seed) =>
    deriveDashMultisig({ seed, network: "mainnet", account: 0, branch: 0, start: 0, count: 1 }),
  );
  f.results.accept("receive", result);
  f.results.activate("receive");
  f.panel.render();
}

/** The Save button of an account card in `root`, and the value of the field it stands beside. */
function saveIn(root: RecoveryTestElement): { save: RecoveryTestElement; shown: string } {
  const save = root.querySelector("[data-save-watch-only]");
  const value = save?.closest(".row")?.querySelector(".value")?.textContent;
  if (save === null || value === undefined) throw new Error("No Save button beside a field.");
  return { save, shown: value };
}

/** The key origin's fingerprint at the start of a saved cosigner key. */
const originOf = (text: string): string | undefined => /^\[([0-9a-f]{8})\//u.exec(text)?.[1];

describe("Save beside a BIP85 child wallet's cosigner key", () => {
  it.each([
    ["with", true],
    ["without", false],
  ])("writes the child's own key, %s a main result on the page", async (_case, main) => {
    const f = fixture();
    if (main) showMain(f);
    await f.child.derive();
    const child = saveIn(f.page.require("bip85-wallet-summary"));
    child.save.click();
    expect(f.downloads).toHaveLength(1);
    expect(f.downloads[0]?.text).toBe(`${child.shown}\n`);
    expect(f.downloads[0]?.fileName).toBe(
      "dash-multisig-purpose48-mainnet-account-0-cosigner-xpub.txt",
    );
    expect(originOf(child.shown)).toBe(fingerprint(CHILD));
    expect(fingerprint(CHILD)).not.toBe(fingerprint(PARENT));
    if (main) {
      const parent = saveIn(f.view.summaryRoot as unknown as RecoveryTestElement);
      expect(parent.shown).not.toBe(child.shown);
      parent.save.click();
      expect(f.downloads).toHaveLength(2);
      expect(f.downloads[1]?.text).toBe(`${parent.shown}\n`);
      expect(originOf(parent.shown)).toBe(fingerprint(PARENT));
    }
    expect(f.errors).toEqual([]);
    f.child.clear();
  });

  it("writes the re-derived key, and refuses the Save button of the result it replaced", async () => {
    const f = fixture();
    showMain(f);
    await f.child.derive();
    const before = saveIn(f.page.require("bip85-wallet-summary"));
    f.controls.account.value = "1";
    await f.child.derive();
    const after = saveIn(f.page.require("bip85-wallet-summary"));
    expect(after.shown).not.toBe(before.shown);
    expect(after.shown).toContain(`[${fingerprint(CHILD)}/48h/5h/1h/0h]`);
    before.save.click();
    expect(f.downloads).toEqual([]);
    expect(f.errors).toEqual(["The requested field is no longer available."]);
    after.save.click();
    expect(f.downloads.map(({ text }) => text)).toEqual([`${after.shown}\n`]);
    f.child.clear();
  });
});

describe("Copy beside a result outside the main panel", () => {
  it("copies the child's key through the child panel, not the main result's", async () => {
    const f = fixture();
    showMain(f);
    await f.child.derive();
    const button = f.page
      .require("bip85-wallet-summary")
      .querySelector('[data-copy-field="descriptorAccountKey"]');
    button?.click();
    expect(f.copies).toEqual([saveIn(f.page.require("bip85-wallet-summary")).shown]);
    await Promise.resolve();
    expect(f.clipboard).toEqual([]);
    f.child.clear();
  });

  it("is never answered with the main result's value by the main panel", async () => {
    const f = fixture();
    showMain(f);
    // Another panel's rows, such as the Multisig wallet's, whose own handler may let a click pass.
    const other = withSeed(CHILD, (seed) =>
      deriveDashMultisig({ seed, network: "mainnet", account: 0, branch: 0, start: 0, count: 1 }),
    );
    const root = f.page.add("other-results", "section");
    const [summary, notices, list] = ["other-summary", "other-notices", "other-list"].map((id) =>
      f.page.add(id, "div", root),
    );
    renderResults(
      summary as unknown as HTMLElement,
      list as unknown as HTMLElement,
      notices as unknown as HTMLElement,
      other as DerivationResult,
      {
        mode: "basic",
        selected: new Set(),
        secretsRevealed: false,
        windowStart: 0,
        windowSize: 50,
        onWindowChange: () => {},
        onSelectionChange: () => {},
        canSignMessage: () => false,
        onSignMessage: () => {},
        encryptedBip38: new Map(),
      },
    );
    summary?.querySelector('[data-copy-field="descriptorAccountKey"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(f.clipboard).toEqual([]);
    expect(root.querySelector("[data-save-watch-only]")).toBeNull();
  });
});
