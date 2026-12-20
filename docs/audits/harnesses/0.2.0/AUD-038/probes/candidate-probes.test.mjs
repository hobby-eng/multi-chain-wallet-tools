// AUD-038 coordinator probes for reviewer candidates C2 and C4 (functional reviewer).
// Each probe asserts the contract; a failing assertion means the defect is present.
// Positive controls sit beside each refusal so that a wrong import or shape cannot pass silently.
import { describe, expect, it } from "/home/user/Documents/bip_tools/multi-chain-wallet-tools/node_modules/vitest/dist/index.js";
import { parseCosignerKey } from "../../../multi-chain-wallet-tools/packages/coin-protocols/src/coins/multisig-wallet.ts";
import { IntegerInput } from "../../../multi-chain-wallet-tools/packages/crypto-core/src/validation.ts";

// A public extended key used by the repository's own tests (BIP32 test vector 1, xpub).
const XPUB =
  "xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8";
const VERSIONS = { private: 0x0488ade4, public: 0x0488b21e };

describe("C2: cosigner origin steps stay inside the BIP32 range (FUN, medium)", () => {
  it("positive control: an origin step below 2^31 is kept", () => {
    expect(parseCosignerKey(`[d34db33f/0]${XPUB}`, VERSIONS).origin?.path).toBe("0");
  });
  it("refuses an origin step equal to 2^31", () => {
    expect(() => parseCosignerKey(`[d34db33f/2147483648]${XPUB}`, VERSIONS)).toThrow();
  });
});

describe("C4: an integer input refuses a decimal that is not a whole number (FUN, low)", () => {
  it("positive control: a whole decimal is accepted", () => {
    expect(IntegerInput.parse("2.0", "Account", 0, 10)).toBe(2);
  });
  it("refuses 1.0000000000000000001", () => {
    expect(() => IntegerInput.parse("1.0000000000000000001", "Account", 0, 10)).toThrow();
  });
});
