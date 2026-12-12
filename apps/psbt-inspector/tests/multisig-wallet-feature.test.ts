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
