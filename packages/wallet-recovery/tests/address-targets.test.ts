import { describe, expect, it } from "vitest";
import { BITCOIN_MATCHER, detectBitcoinAddressTarget } from "../src/address-targets.js";
import { UnsearchableAddressError } from "../src/matcher-targets.js";

describe("Bitcoin recovery target detection", () => {
  it("selects the adapter family from the address encoding", () => {
    expect(
      detectBitcoinAddressTarget("1BoatSLRHtKNngkdXEeobR76b53LETtpyT", "mainnet").adapterId,
    ).toBe("bitcoin-legacy");
    expect(
      detectBitcoinAddressTarget("37VucYSaXLCAsxYyAPfbSi9eh4iEcbShgf", "mainnet").adapterId,
    ).toBe("bitcoin-nested-segwit");
    expect(
      detectBitcoinAddressTarget("bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu", "mainnet").adapterId,
    ).toBe("bitcoin-native-segwit");
    expect(
      detectBitcoinAddressTarget(
        "bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr",
        "mainnet",
      ).adapterId,
    ).toBe("bitcoin-taproot");
  });

  it("rejects checksum-invalid and wrong-network addresses before derivation", () => {
    expect(() =>
      detectBitcoinAddressTarget("1BoatSLRHtKNngkdXEeobR76b53LETtpyU", "mainnet"),
    ).toThrow();
    expect(() =>
      detectBitcoinAddressTarget("1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA", "testnet"),
    ).toThrow();
  });

  it("names a P2WSH address as a script's, which no single key derives", () => {
    // BIP173's P2WSH example (mainnet) and its testnet one.
    for (const [address, network] of [
      ["bc1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3qccfmv3", "mainnet"],
      ["tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7", "testnet"],
    ] as const) {
      expect(() => detectBitcoinAddressTarget(address, network)).toThrow(UnsearchableAddressError);
      expect(() => BITCOIN_MATCHER.recognize(address, network)).toThrow(UnsearchableAddressError);
    }
  });
});
