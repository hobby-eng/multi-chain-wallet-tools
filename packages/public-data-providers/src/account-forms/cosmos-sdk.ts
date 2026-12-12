// The typed address form of a Cosmos SDK chain, shared by the Cosmos Hub's and Injective's forms
// (cosmos-rest.ts, injective-rest.ts): a bech32 account address of the chain's prefix in either
// letter case, canonical in lower case, and any other typed form the chain names.
import { bech32 } from "@scure/base";
import type { AccountAddressForm, AddressFormVectors } from "../account-form.js";

/** The account bytes of a key's account (20) and of a module or contract account (32). */
const ACCOUNT_BYTE_LENGTHS = [20, 32];
/** The longest bech32 text a decoder reads (BIP-173's limit). */
const BECH32_LIMIT = 90;

/** The bytes of a bech32 account address of `prefix` in either letter case, or null. */
export function cosmosAccountBytes(value: string, prefix: string): Uint8Array | null {
  if (value.length > BECH32_LIMIT) return null;
  const decoded = bech32.decodeUnsafe(value, BECH32_LIMIT);
  if (decoded === undefined || decoded.prefix !== prefix) return null;
  const bytes = bech32.fromWordsUnsafe(decoded.words);
  return bytes !== undefined && ACCOUNT_BYTE_LENGTHS.includes(bytes.length) ? bytes : null;
}

/** A bech32 account address of `prefix` in its canonical lower-case form, or null. */
export function canonicalCosmosAddress(value: string, prefix: string): string | null {
  return cosmosAccountBytes(value, prefix) === null ? null : value.toLowerCase();
}

/** What sets one Cosmos SDK chain's typed form apart: its address prefix and its other forms. */
export interface CosmosSdkForm {
  /** The bech32 prefix of its accounts, such as "cosmos". */
  readonly prefix: string;
  readonly addressForm: string;
  readonly addressVectors: AddressFormVectors;
  /** A typed form besides the bech32 address that names the same account, or none. */
  readonly account?: (value: string) => string | null;
}

/** The typed address form of the Cosmos SDK chain `chain`. */
export function cosmosSdkForm(chain: CosmosSdkForm): AccountAddressForm {
  const other = chain.account;
  return {
    addressForm: chain.addressForm,
    addressVectors: chain.addressVectors,
    canonical: (value) => (canonicalCosmosAddress(value, chain.prefix) === value ? value : null),
    account: (value) =>
      canonicalCosmosAddress(value, chain.prefix) ?? (other === undefined ? null : other(value)),
  };
}
