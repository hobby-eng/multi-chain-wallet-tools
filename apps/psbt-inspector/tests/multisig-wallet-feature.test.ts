import { afterEach, describe, expect, it, vi } from "vitest";
import { HDKey } from "@scure/bip32";
import { ResultMode } from "@ckd/ui/result-mode.js";
import { CompleteIdPage } from "../../../test/support/complete-id-page.js";
import { edit } from "../../key-derivation/tests/fake-recovery-page.js";
import { installMultisigWalletFeature } from "../src/multisig-wallet-feature.js";

// Public fixtures only: the BIP67 two-key vector (src/self-test-checks.ts) and 3G, a public
// secp256k1 generator multiple, as the corrected cosigner key.
const BIP67_KEYS = [
  "02ff12471208c14bd580709cb2358d98975247d8765f92bc25eab3b2763ed605f8",
  "02fe6f0a5a297eb38c391581c4413e084773ea23954d93f7753db7dc0adc188b2f",
];
const CORRECTED_KEY = "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9";

/** The real wallet feature on a synthetic page: Bitcoin mainnet, 2-of-2 P2SH, BIP67 order. */
function walletPage(): { page: CompleteIdPage; copied: string[] } {
  const page = new CompleteIdPage();
  const copied: string[] = [];
  vi.stubGlobal("navigator", {
    clipboard: { writeText: (text: string) => Promise.resolve(void copied.push(text)) },
  });
  const values: Readonly<Record<string, string>> = {
    "wallet-chain": "bitcoin",
    "wallet-network": "mainnet",
    "wallet-wrapper": "p2sh",
    "wallet-order": "bip67",
    "wallet-required": "2",
    "wallet-export-format": "plain",
  };
  for (const [id, value] of Object.entries(values)) page.require(id).value = value;
  installMultisigWalletFeature();
  return { page, copied };
}

describe("Inspector multisig wallet edits", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("hides the previous wallet at once on an edit, so Copy addresses cannot copy it (R70 build-text L-2)", async () => {
    const { page, copied } = walletPage();
    page.require("wallet-keys").value = BIP67_KEYS.join("\n");
    page.require("build-wallet").click();
    expect(page.require("wallet-results").hidden).toBe(false);
    page.require("wallet-copy-addresses").click();
    await vi.waitFor(() => expect(copied).toEqual(["39bgKC7RFbpoCRbtD5KEdkYKtNyhpsNa3Z"]));

    edit(page.require("wallet-keys"), `${BIP67_KEYS[0]}\n${CORRECTED_KEY}`);
    // Within the rebuild delay: no wallet is shown, and its copies and Save are closed.
    expect(page.require("wallet-results").hidden).toBe(true);
    for (const id of ["wallet-copy-addresses", "wallet-copy-selected", "wallet-download-selected"])
      expect(page.require(id).disabled, id).toBe(true);
    page.require("wallet-copy-addresses").click();

    // The rebuild shows the wallet of the corrected key, and that is what is copied.
    await vi.waitFor(() => expect(page.require("wallet-results").hidden).toBe(false));
    page.require("wallet-copy-addresses").click();
    await vi.waitFor(() => expect(copied).toHaveLength(2));
    expect(copied).toEqual([
      "39bgKC7RFbpoCRbtD5KEdkYKtNyhpsNa3Z",
      "3PYgKbeUnPm22cTU6YA4kgSn3abRPHfn95",
    ]);
  });
});

describe("a wallet of keys supplied as they are (AUD-046-API001, API002)", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** The export of the BIP67 keys' wallet, in full detail, with a range typed that it ignores. */
  async function exported(wrapper: "p2sh" | "p2wsh", format: string): Promise<string> {
    const { page, copied } = walletPage();
    for (const [id, value] of Object.entries({
      "wallet-wrapper": wrapper,
      "wallet-export-format": format,
      "wallet-start-index": "7",
      "wallet-end-index": "7",
      "wallet-keys": BIP67_KEYS.join("\n"),
    }))
      page.require(id).value = value;
    ResultMode.of(document).set("advanced");
    page.require("build-wallet").click();
    expect(page.require("wallet-address-rows").getAttribute("aria-labelledby")).toBeNull();
    expect(page.require("wallet-branch-tabs").hidden).toBe(true);
    expect(page.require("wallet-derivation-details").textContent).not.toContain("suffix");
    page.require("wallet-copy-selected").click();
    await vi.waitFor(() => expect(copied).toHaveLength(1));
    return copied[0] ?? "";
  }

  it("exports no index, as its keys name none", async () => {
    const text = await exported("p2sh", "structured");
    expect(text).toMatch(/^Path: Concrete address; child public keys supplied directly\n/u);
    expect(text).not.toMatch(/Index/u);
  });

  it("names P2WSH's script witnessScript and P2SH's redeemScript, as BIP174 does", async () => {
    expect(await exported("p2wsh", "structured")).toMatch(/\nwitnessScript: 5221/u);
    expect(await exported("p2sh", "structured")).toMatch(/\nredeemScript: 5221/u);
    const header = "Path\tAddress\tPublic keys\tscriptPubKey\t";
    expect((await exported("p2wsh", "tsv")).split("\n")[0]).toBe(`${header}witnessScript`);
    expect((await exported("p2sh", "tsv")).split("\n")[0]).toBe(`${header}redeemScript`);
  });
});

// The master xpubs of BIP32 test vectors 1 and 2: two public accounts for a ranged wallet.
const ACCOUNTS = [
  "xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8",
  "xpub661MyMwAqRbcFW31YEwpkMuc5THy2PSt5bDMsktWQcFF8syAmRUapSCGu8ED9W6oDMSgv6Zz8idoc4a6mr8BDzTJY47LJhkJ8UB7WEGuduB",
];
const RANGE_REFUSAL =
  "Select ordinary BIP32 indexes from 0 to 2147483647, with end at least start.";

describe("the wallet reads its range and threshold as exact whole numbers (AUD-041-FUN004)", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Builds the 2-of-2 ranged wallet of the two accounts with the typed values `fields`. */
  function build(fields: Readonly<Record<string, string>>): CompleteIdPage {
    const { page } = walletPage();
    const values = { "wallet-start-index": "0", "wallet-end-index": "1", ...fields };
    for (const [id, value] of Object.entries(values)) page.require(id).value = value;
    page.require("wallet-receive-branch").checked = true;
    page.require("wallet-change-branch").checked = true;
    page.require("wallet-keys").value = ACCOUNTS.join("\n");
    page.require("build-wallet").click();
    return page;
  }
  const refused = (page: CompleteIdPage): string => {
    expect(page.require("wallet-results").hidden).toBe(true);
    expect(page.require("wallet-error").hidden).toBe(false);
    return page.require("wallet-error").textContent;
  };
  const built = (page: CompleteIdPage): string => {
    expect(page.require("wallet-error").hidden, page.require("wallet-error").textContent).toBe(
      true,
    );
    expect(page.require("wallet-results").hidden).toBe(false);
    return page.require("wallet-derivation-details").textContent;
  };

  it("refuses a start index that only rounds to a whole number, or another notation", () => {
    for (const start of ["1.0000000000000000001", "0.5", "1e-1", "0x1", "-1", "1,0"])
      expect(refused(build({ "wallet-start-index": start })), start).toBe(RANGE_REFUSAL);
    for (const end of ["1.5", "2147483648", "1e10"])
      expect(refused(build({ "wallet-end-index": end })), end).toBe(RANGE_REFUSAL);
    // A reversed range is refused as before.
    expect(refused(build({ "wallet-start-index": "2" }))).toBe(RANGE_REFUSAL);
  });

  it("refuses a blank start or end index in words of its own, never as 0", () => {
    expect(refused(build({ "wallet-start-index": "" }))).toBe("Enter a start index.");
    expect(refused(build({ "wallet-start-index": "  " }))).toBe("Enter a start index.");
    expect(refused(build({ "wallet-end-index": "" }))).toBe("Enter an end index.");
  });

  it("keeps the exact forms of a whole number", () => {
    for (const start of ["1", " 1 ", "1.0", "1e0", "0.1e1", "+1"])
      expect(built(build({ "wallet-start-index": start })), start).toContain("Index range: 1-1");
    expect(built(build({ "wallet-start-index": "0", "wallet-end-index": "0" }))).toContain(
      "Index range: 0-0",
    );
  });

  it("reads the required signatures exactly and refuses a blank threshold", () => {
    expect(built(build({ "wallet-required": "2e0" }))).toContain("2-of-2 BIP67 sortedmulti P2SH");
    for (const required of ["1.0000000000000000001", "1.5", "0x2"])
      expect(refused(build({ "wallet-required": required })), required).toBe(
        "Required signatures must be a whole number from 1 to 2.",
      );
    expect(refused(build({ "wallet-required": "" }))).toBe(
      "Enter how many signatures are required.",
    );
  });

  it("does not read the range of a concrete wallet of child keys", () => {
    const { page } = walletPage();
    page.require("wallet-start-index").value = "";
    page.require("wallet-end-index").value = "0.5";
    page.require("wallet-keys").value = BIP67_KEYS.join("\n");
    page.require("build-wallet").click();
    expect(page.require("wallet-error").hidden).toBe(true);
    expect(page.require("wallet-results").hidden).toBe(false);
  });
});

// The ranged wallet of the AUD-041 import run (docs/audits/harnesses/0.2.0/AUD-041/matrix.test.mjs):
// 2-of-3 BIP67 P2WSH on regtest over the accounts m/48'/1'/7'/2' of the synthetic seeds 0x01…01 to
// 0x03…03. Bitcoin Core 32.1 imported its descriptors and recognised these index-7 addresses.
const AUDIT_ACCOUNTS = [1, 2, 3].map(
  (fill) =>
    HDKey.fromMasterSeed(new Uint8Array(32).fill(fill), {
      private: 0x04358394,
      public: 0x043587cf,
    }).derive("m/48'/1'/7'/2'").publicExtendedKey,
);
const RECEIVE_7 = "bcrt1qnumpjpe8m5qpf2qyrqrvuz6e72jjw43xhv9gml4vwuj9au2dtr6qnc5x88";
const CHANGE_7 = "bcrt1qnj9p83my23my3ugg5wun2qgvryv3w7truvp0ytu8k9tvqy5l0mdq66d8e0";

describe("the wallet offers only the branches it built (AUD-041-UI009)", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** The audit's wallet at indexes 7 and 8 of the checked branches, in the given mode. */
  function branchWallet(receive: boolean, change: boolean, mode: "basic" | "advanced") {
    const { page, copied } = walletPage();
    const values = {
      "wallet-network": "regtest",
      "wallet-wrapper": "p2wsh",
      "wallet-start-index": "7",
      "wallet-end-index": "8",
      "wallet-keys": AUDIT_ACCOUNTS.join("\n"),
    };
    for (const [id, value] of Object.entries(values)) page.require(id).value = value;
    page.require("wallet-receive-branch").checked = receive;
    page.require("wallet-change-branch").checked = change;
    ResultMode.of(document).set(mode);
    page.require("build-wallet").click();
    expect(page.require("wallet-results").hidden, page.require("wallet-error").textContent).toBe(
      false,
    );
    const rows = (): number =>
      page
        .require("wallet-address-rows")
        .querySelectorAll(mode === "basic" ? 'input[type="checkbox"]' : ".wallet-advanced-card")
        .length;
    /** The text Copy all displayed fields puts on the clipboard, or null while it is disabled. */
    const copyDisplayed = async (): Promise<string | null> => {
      const button = page.require("wallet-copy-all-displayed");
      if (button.disabled) return null;
      const before = copied.length;
      button.click();
      await vi.waitFor(() => expect(copied.length).toBe(before + 1));
      return copied.at(-1) ?? null;
    };
    return { page, rows, copyDisplayed };
  }

  for (const mode of ["basic", "advanced"] as const) {
    it(`shows a change-only wallet's change rows without branch tabs, in ${mode} mode`, async () => {
      const { page, rows, copyDisplayed } = branchWallet(false, true, mode);
      expect(page.require("wallet-branch-tabs").hidden).toBe(true);
      expect(page.require("wallet-address-rows").getAttribute("aria-labelledby")).toBe(
        "wallet-change-tab",
      );
      expect(rows()).toBe(2);
      const text = await copyDisplayed();
      expect(text).toContain(CHANGE_7);
      expect(text).not.toContain(RECEIVE_7);
      if (mode === "basic")
        expect(text?.split("\n").slice(0, 2)).toEqual(["change /1/7", CHANGE_7]);
    });

    it(`shows a receive-only wallet's receive rows without branch tabs, in ${mode} mode`, async () => {
      const { page, rows, copyDisplayed } = branchWallet(true, false, mode);
      expect(page.require("wallet-branch-tabs").hidden).toBe(true);
      expect(page.require("wallet-address-rows").getAttribute("aria-labelledby")).toBe(
        "wallet-receive-tab",
      );
      expect(rows()).toBe(2);
      const text = await copyDisplayed();
      expect(text).toContain(RECEIVE_7);
      expect(text).not.toContain(CHANGE_7);
    });

    it(`switches between the two branches of a full wallet, in ${mode} mode`, async () => {
      const { page, rows, copyDisplayed } = branchWallet(true, true, mode);
      expect(page.require("wallet-branch-tabs").hidden).toBe(false);
      expect(rows()).toBe(2);
      expect(await copyDisplayed()).toContain(RECEIVE_7);
      page.require("wallet-change-tab").click();
      expect(page.require("wallet-address-rows").getAttribute("aria-labelledby")).toBe(
        "wallet-change-tab",
      );
      expect(rows()).toBe(2);
      expect(await copyDisplayed()).toContain(CHANGE_7);
    });
  }

  it("derives Copy all displayed fields from the rows in view", async () => {
    // The audit's steps: Receive, then Change, on a change-only wallet. The page hides the tab;
    // a click that still reaches it shows no rows, and nothing to copy.
    const { page, rows, copyDisplayed } = branchWallet(false, true, "basic");
    page.require("wallet-receive-tab").click();
    expect(rows()).toBe(0);
    expect(await copyDisplayed()).toBeNull();
    page.require("wallet-change-tab").click();
    expect(rows()).toBe(2);
    expect(await copyDisplayed()).toContain(CHANGE_7);
  });

  it("closes Copy all displayed fields while no wallet is shown", () => {
    const { page } = branchWallet(false, true, "basic");
    edit(page.require("wallet-end-index"), "9");
    expect(page.require("wallet-results").hidden).toBe(true);
    expect(page.require("wallet-copy-all-displayed").disabled).toBe(true);
  });
});
