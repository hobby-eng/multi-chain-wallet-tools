import {
  AVALANCHE_CHAIN_ALIASES,
  AVALANCHE_HRP,
  splitChainAlias,
} from "@ckd/coins/avalanche/profiles.js";
import { evmAddressRecognition } from "./matcher-targets-evm.js";
import { bech32Hash, singleKeyMatcher } from "./matcher-targets-single-key.js";

/** The adapters of the X-Chain and P-Chain, whose addresses differ only in their alias. */
const CHAIN_ADAPTERS = Object.keys(AVALANCHE_CHAIN_ALIASES);

/**
 * Avalanche's part of the matcher: a C-Chain 0x address, which Ethereum's part reads too, and an
 * X-Chain or P-Chain address, X-avax1… or P-avax1…, or avax1… without an alias for both chains.
 * The X-Chain and P-Chain rows compare their bech32 part without regard to case or alias
 * (adapters/avalanche.ts), so the value keeps its alias only to tell the lines apart.
 */
export const AVALANCHE_MATCHER = singleKeyMatcher(
  ["avalanche-c-chain", ...CHAIN_ADAPTERS],
  (value) => {
    const evm = evmAddressRecognition(value, ["avalanche-c-chain"]);
    if (evm !== null) return evm;
    const { alias, bech32 } = splitChainAlias(value);
    if (bech32Hash(bech32, AVALANCHE_HRP.mainnet) === null) return null;
    const adapterIds = CHAIN_ADAPTERS.filter(
      (id) => alias === undefined || AVALANCHE_CHAIN_ALIASES[id] === alias,
    );
    return { normalized: value.toLowerCase(), adapterIds };
  },
);
