// Litecoin's part of BIP38 encryption, for its Legacy (P2PKH) keys. test/oracles/bip38_oracle.py
// computes the known answer after reproducing BIP38's own vectors, and the PyPI package bip38 1.5.1
// gives the same.
import { LITECOIN_ADDRESS } from "@ckd/coins/litecoin/public-facts.js";
import type { Bip38CoinBinding } from "./bip38-encrypter.js";

export const LITECOIN_BIP38: Bip38CoinBinding = Object.freeze({
  coin: "Litecoin",
  // The Deriver derives Litecoin on mainnet only.
  p2pkh: { mainnet: LITECOIN_ADDRESS.p2pkh },
  knownAnswer: "6PYNABbD98Y6wdjhrTXdVraZhhUAMuGPapUwzZvBxg6YatKHs4F5b15qfZ",
});
