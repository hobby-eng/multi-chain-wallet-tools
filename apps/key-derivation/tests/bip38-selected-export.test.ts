import { afterEach, describe, expect, it, vi } from "vitest";
import { getCoinAdapter } from "@ckd/coins/registry.js";
import type { DerivationResult, ResultField } from "@ckd/core/types.js";
import { DerivationResults } from "@ckd/ui/derivation-results.js";
import { DeriverViewFixture } from "@ckd/test-support/deriver-view.js";
import type { Bip38EncryptionFeature } from "../src/ui/bip38-encryption-feature.js";
import { DerivationResultPanel, displayedResult } from "../src/ui/derivation-result-panel.js";
import { DerivationWorkspaceTabs } from "../src/ui/derivation-workspace-tabs.js";

// Copy and Save of the selected rows write what the rows show: with BIP38 on, each encrypted value
// where the page places it (AUD-035-API001), and only after Show private keys. Synthetic values;
// the "keys" are placeholders, never keys.
const field = (key: string, label: string, value: string, extra: Partial<ResultField> = {}) =>
  ({ key, label, value, ...extra }) as ResultField;

function result(): DerivationResult {
  return {
    id: "bitcoin-legacy",
    title: "Bitcoin",
    networkLabel: "Mainnet",
    pathTemplate: "m/44'/0'/0'/0/i",
    basicSummary: [],
    summary: [],
    notices: [],
    rows: [0, 1].map((index) => ({
      index,
      path: `m/44'/0'/0'/0/${index}`,
      title: `Address ${index}`,
      basic: [
        field("address", "Address", `1Address${index}`, { role: "paymentAddress" }),
        field("publicKey", "Compressed public key", `02public${index}`),
        field("privateKeyWif", "Private key (WIF)", `wif-${index}`, { secret: true }),
      ],
      advanced: [field("chainCode", "Chain code", `chain-${index}`)],
    })),
  } as unknown as DerivationResult;
}

const ENCRYPTED = new Map([[1, "6PYsynthetic"]]);
const keysOf = (shown: DerivationResult, index: number) =>
  shown.rows[index]?.basic.map(({ key }) => key);

/** The real panel and view, with a BIP38 feature that has encrypted row 1. */
function panel() {
  const native = new DeriverViewFixture();
  const { view } = native;
  const adapter = getCoinAdapter("bitcoin-legacy");
  view.configureControls(adapter);
  view.exportFormat.value = "structured";
  const results = new DerivationResults();
  const tabs = new DerivationWorkspaceTabs({
    view,
    adapter: () => adapter,
    hasResults: () => results.current !== null,
    silentPaymentAvailable: false,
    activate: () => {},
    schedule: () => {},
    placeDisclosure: () => {},
  });
  const bip38 = {
    encryptedKeys: () => ENCRYPTED,
    encryptedKey: (_branch: unknown, index: number) => ENCRYPTED.get(index),
    visibleRows: () => undefined,
    supportsResult: () => true,
    syncAvailability: () => {},
    isReady: () => false,
    start: () => {},
  } as unknown as Bip38EncryptionFeature;
  const copied: string[] = [];
  const saved: Blob[] = [];
  const owner = new DerivationResultPanel({
    view,
    results,
    adapter: () => adapter,
    feature: () => tabs.active,
    bip38: () => bip38,
    signing: () => undefined,
    bip85: () => null,
    silentPayment: () => undefined,
    release: (action) => action(),
    writeClipboard: async (text: string) => {
      copied.push(text);
    },
    downloadBlob: (blob: Blob) => {
      saved.push(blob);
    },
    downloadText: () => {},
  });
  results.accept("receive", result());
  results.activate("receive");
  /**
   * Presses the page's export button with `attribute` (data-bulk or data-download) `action`, in
   * the results area where the page has it: the panel answers no button outside it.
   */
  const press = (attribute: "bulk" | "download", action: string) => {
    const button = native.page.createElement("button");
    button.dataset[attribute] = action;
    native.page.require("results").append(button);
    button.click();
  };
  return { owner, results, copied, saved, press, view };
}

afterEach(() => vi.unstubAllGlobals());

describe("the selected rows of a result with BIP38 on", () => {
  it("place the encrypted value as the page does: after the address, or after the Basic fields", () => {
    const simple = displayedResult(result(), ENCRYPTED, "basic");
    expect(keysOf(simple, 1)).toEqual([
      "address",
      "bip38EncryptedKey",
      "publicKey",
      "privateKeyWif",
    ]);
    expect(keysOf(simple, 0)).toEqual(["address", "publicKey", "privateKeyWif"]);
    expect(simple.rows[1]?.basic[1]?.secret).toBe(true);
    const advanced = displayedResult(result(), ENCRYPTED, "advanced");
    expect(keysOf(advanced, 1)).toEqual([
      "address",
      "publicKey",
      "privateKeyWif",
      "bip38EncryptedKey",
    ]);
  });

  it("leave the result as it is when no row has an encrypted value", () => {
    const plain = result();
    expect(displayedResult(plain, new Map(), "advanced")).toBe(plain);
  });

  it("are copied and saved by the panel with the value, only after Show private keys", async () => {
    const { owner, results, copied, saved, press, view } = panel();
    const showError = vi.spyOn(view, "showError");
    press("bulk", "allDisplayed");
    await vi.waitFor(() =>
      expect(showError).toHaveBeenCalledWith(
        "Show private and privacy-sensitive values before copying them.",
      ),
    );
    expect(copied).toEqual([]);

    owner.setRevealed(true);
    press("bulk", "allDisplayed");
    await vi.waitFor(() => expect(copied).toHaveLength(1));
    const simple = copied[0]!;
    expect(simple).toContain("6PYsynthetic");
    expect(simple.indexOf("6PYsynthetic")).toBeLessThan(simple.indexOf("02public1"));

    results.setMode("advanced");
    press("bulk", "allDisplayed");
    await vi.waitFor(() => expect(copied).toHaveLength(2));
    const advanced = copied[1]!;
    expect(advanced.indexOf("wif-1")).toBeLessThan(advanced.indexOf("6PYsynthetic"));

    press("download", "allDisplayed");
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    expect(await saved[0]!.text()).toContain("6PYsynthetic");

    // Copy addresses copies addresses only.
    press("bulk", "addresses");
    await vi.waitFor(() => expect(copied).toHaveLength(3));
    expect(copied[2]).not.toContain("6PYsynthetic");
  });
});
