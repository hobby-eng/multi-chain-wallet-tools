import { hexAddressesEqual } from "../registry-base.js";
import { bip44CoinAdapter } from "./bip44-coin.js";
import {
  AVALANCHE_CHAIN_ALIASES,
  AVALANCHE_PROFILES,
  splitChainAlias,
} from "../avalanche/profiles.js";

/** An X-Chain or P-Chain address without its chain alias, in lower case. */
function withoutAlias(address: string): string {
  return splitChainAlias(address).bech32.toLowerCase();
}

/**
 * Equality of X-Chain or P-Chain addresses: their bech32 part, without regard to case or to the
 * alias, so that a known address typed as "avax1…" finds the row "X-avax1…". Each tab derives one
 * chain's alias, and the Wallet Matcher picks the tab by the alias it is given.
 */
function chainAddressesEqual(derived: string, expected: string): boolean {
  return withoutAlias(derived) === withoutAlias(expected);
}

/** Avalanche's page adapters: the C-Chain compares 0x addresses, the X- and P-Chain bech32 ones. */
export const AVALANCHE_COIN_ADAPTERS = AVALANCHE_PROFILES.map((profile) =>
  bip44CoinAdapter(
    profile,
    AVALANCHE_CHAIN_ALIASES[profile.adapterId] === undefined
      ? hexAddressesEqual
      : chainAddressesEqual,
  ),
);
