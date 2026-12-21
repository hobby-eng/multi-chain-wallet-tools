import { afterEach, describe, expect, it, vi } from "vitest";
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
