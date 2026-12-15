// Dash's part of BIP38 encryption. The known answer was computed with an independent
// implementation (node:crypto scrypt and AES-256-ECB) that reproduces BIP38's official vector, and
// test/oracles/bip38_oracle.py gives the same.
import { getDashNetwork } from "@ckd/core/networks.js";
import type { Bip38CoinBinding } from "./bip38-encrypter.js";

export const DASH_BIP38: Bip38CoinBinding = Object.freeze({
  coin: "Dash",
  p2pkh: { mainnet: getDashNetwork("mainnet").p2pkh, testnet: getDashNetwork("testnet").p2pkh },
  knownAnswer: "6PYMfcjoDw2h66ho6AkKVzv9tQVv5dbeBG4mUQEaTzVQtJ2A2Ts4Sn4BpH",
});
