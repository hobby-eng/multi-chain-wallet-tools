// Bitcoin Cash's part of BIP38 encryption. BIP38 hashes the legacy form of the address, which is
// Bitcoin's, as Bitcoin Cash wallets with BIP38 do; so BIP38's own second compressed vector is the
// known answer (test/oracles/bip38_oracle.py reproduces it).
import { BITCOIN_CASH_ADDRESS } from "@ckd/coins/bitcoin-cash/public-facts.js";
import type { Bip38CoinBinding } from "./bip38-encrypter.js";

export const BITCOIN_CASH_BIP38: Bip38CoinBinding = Object.freeze({
  coin: "Bitcoin Cash",
  // The Deriver derives Bitcoin Cash on mainnet only.
  p2pkh: { mainnet: BITCOIN_CASH_ADDRESS.p2pkh },
  knownAnswer: "6PYLtMnXvfG3oJde97zRyLYFZCYizPU5T3LwgdYJz1fRhh16bU7u6PPmY7",
});
