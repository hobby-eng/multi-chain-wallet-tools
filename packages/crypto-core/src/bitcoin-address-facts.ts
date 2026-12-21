import type { NetworkName } from "./types.js";

/** Public address facts only: safe to import from connected validation code. */
export interface BitcoinAddressFacts {
  readonly p2pkh: number;
  readonly p2sh: number;
  readonly bech32Hrp: string;
}

/**
 * Bitcoin's address versions and Bech32 prefix per network. Pure, so that a bundle that takes only
 * the EVM check of the same module (a Dash + Ethereum build) carries none of them.
 */
export const BITCOIN_ADDRESS_FACTS = /* @__PURE__ */ Object.freeze({
  mainnet: /* @__PURE__ */ Object.freeze({ p2pkh: 0x00, p2sh: 0x05, bech32Hrp: "bc" }),
  testnet: /* @__PURE__ */ Object.freeze({ p2pkh: 0x6f, p2sh: 0xc4, bech32Hrp: "tb" }),
});

/**
 * Bitcoin's P2PKH and P2SH version bytes and Bech32 prefix on `network`. Throws for a network other
 * than mainnet and testnet.
 */
export function getBitcoinAddressFacts(network: NetworkName): BitcoinAddressFacts {
  if (network !== "mainnet" && network !== "testnet")
    throw new Error(`Unsupported Bitcoin network: ${String(network)}.`);
  return BITCOIN_ADDRESS_FACTS[network];
}
