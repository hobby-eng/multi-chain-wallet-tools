import { hexAddressesEqual } from "../registry-base.js";
import { bip44CoinAdapter } from "./bip44-coin.js";
import { INJECTIVE_PROFILES } from "../injective/profiles.js";

/**
 * Equality of either form of an Injective account: the 0x form by Ethereum's case-free rule, since
 * its EIP-55 letter case is only a checksum, and the inj1 form letter for letter, since bech32
 * forbids mixed case and the search reads a valid one in lower case (searchedAddress).
 */
function injectiveAddressesEqual(derived: string, expected: string): boolean {
  return derived.startsWith("0x") ? hexAddressesEqual(derived, expected) : derived === expected;
}

/** Injective's page adapters, one per variant of the Derivation type tabs. */
export const INJECTIVE_COIN_ADAPTERS = INJECTIVE_PROFILES.map((profile) =>
  bip44CoinAdapter(profile, injectiveAddressesEqual),
);
