import {
  EVM_ADDRESS_FIELD,
  hexAddressesEqual,
  TRANSPARENT_ROLES,
  type CoinAdapter,
  type CoinFieldRoles,
} from "../registry-base.js";
import { bip44CoinAdapter } from "./bip44-coin.js";
import { INJECTIVE_PROFILES } from "../injective/profiles.js";

/**
 * The fields that the page's exports and Find a known address read as Injective's addresses: the
 * inj1… address and the 0x form of the same account, as Cardano lists its enterprise address too.
 */
const INJECTIVE_FIELD_ROLES: CoinFieldRoles = Object.freeze({
  ...TRANSPARENT_ROLES,
  addresses: [...TRANSPARENT_ROLES.addresses, EVM_ADDRESS_FIELD],
});

/**
 * Equality of either form of an Injective account: the 0x form by Ethereum's case-free rule, since
 * its EIP-55 letter case is only a checksum, and the inj1 form letter for letter, since bech32
 * forbids mixed case and the search reads a valid one in lower case (searchedAddress).
 */
function injectiveAddressesEqual(derived: string, expected: string): boolean {
  return derived.startsWith("0x") ? hexAddressesEqual(derived, expected) : derived === expected;
}

/** Injective's page adapters, one per variant of the Derivation type tabs. */
export const INJECTIVE_COIN_ADAPTERS = INJECTIVE_PROFILES.map((profile): CoinAdapter => ({
  ...bip44CoinAdapter(profile, injectiveAddressesEqual),
  fieldRoles: INJECTIVE_FIELD_ROLES,
}));
