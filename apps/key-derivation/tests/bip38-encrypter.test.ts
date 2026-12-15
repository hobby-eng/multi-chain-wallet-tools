import { describe, expect, it } from "vitest";
import { encodeP2pkh } from "@ckd/core/crypto.js";
import { Bip38Encrypter } from "../src/workers/bip38-encrypter.js";
import { BITCOIN_BIP38 } from "../src/workers/bip38-bitcoin.js";
import { LITECOIN_BIP38 } from "../src/workers/bip38-litecoin.js";

const KEY = new Uint8Array(32).fill(1);

describe("the Deriver's BIP38 encrypter", () => {
  const encrypter = new Bip38Encrypter([
    [BITCOIN_BIP38, ["bitcoin-legacy"]],
    [LITECOIN_BIP38, ["litecoin-legacy"]],
  ]);

  it.each([
    ["bitcoin-legacy", "regtest"],
    ["bitcoin-legacy", "unknown"],
    // Litecoin's results are derived on mainnet only, so a testnet salt would not be their address.
    ["litecoin-legacy", "testnet"],
  ])("refuses %s on %s, a network its results are not derived on", async (adapterId, network) => {
    await expect(
      encrypter.encrypt(KEY, adapterId, network as "mainnet", "synthetic"),
    ).rejects.toThrow("This build has no BIP38 encryption for this result on this network.");
  });
});

describe("a P2PKH address", () => {
  it.each([undefined, -1, 256, 1.5])("refuses the version %s, which is no byte", (version) => {
    expect(() => encodeP2pkh(new Uint8Array(20), version as number)).toThrow(
      "A P2PKH version must be one byte.",
    );
  });
});
