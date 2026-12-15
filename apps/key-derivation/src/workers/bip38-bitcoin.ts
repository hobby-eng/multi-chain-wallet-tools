// Bitcoin's part of BIP38 encryption: BIP38's own second compressed vector.
import { getBitcoinNetwork } from "@ckd/core/networks.js";
import type { Bip38CoinBinding } from "./bip38-encrypter.js";

export const BITCOIN_BIP38: Bip38CoinBinding = Object.freeze({
  coin: "Bitcoin",
  p2pkh: {
    mainnet: getBitcoinNetwork("mainnet").p2pkh,
    testnet: getBitcoinNetwork("testnet").p2pkh,
  },
  knownAnswer: "6PYLtMnXvfG3oJde97zRyLYFZCYizPU5T3LwgdYJz1fRhh16bU7u6PPmY7",
});
