// Dogecoin's part of BIP38 encryption. test/oracles/bip38_oracle.py computes the known answer after
// reproducing BIP38's own vectors, and the PyPI package bip38 1.5.1 gives the same.
import { DOGECOIN_ADDRESS } from "@ckd/coins/dogecoin/public-facts.js";
import type { Bip38CoinBinding } from "./bip38-encrypter.js";

export const DOGECOIN_BIP38: Bip38CoinBinding = Object.freeze({
  coin: "Dogecoin",
  // The Deriver derives Dogecoin on mainnet only.
  p2pkh: { mainnet: DOGECOIN_ADDRESS.p2pkh },
  knownAnswer: "6PYUoqMrNQVh8ygWbpX2jGNXndP2MBgN4E2XY9iCaaRdLAPBghH5vop7CK",
});
