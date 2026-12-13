// What a token's network takes as a typed address, without a request: its account coin's typed
// form or the EVM networks' (evm-form.ts), and the one way a typed value is read with it. The
// Activity Viewer's Orchard boundary, which connects nowhere, checks a typed value with this module
// and the forms alone.

/**
 * The longest value read as an address before its network's own check: well above every network's
 * address (Hedera's ECDSA alias, 98 characters, is the longest), so that a decoder never sees an
 * unbounded string.
 */
export const MAX_TOKEN_ADDRESS_LENGTH = 128;

/** The typed address form a token's network checks a lookup with (its account coin's, or EVM's). */
export interface TokenAddressForm {
  /** `value` in the network's canonical address form, or null when it is not one. */
  canonical(value: string): string | null;
  /** The canonical account a typed `value` names, or null; the canonical form where absent. */
  account?(value: string): string | null;
}

/** The canonical address of `form` that a typed `value` names, or null when it names none. */
export function tokenLookupOf(form: TokenAddressForm, value: string): string | null {
  if (value.length > MAX_TOKEN_ADDRESS_LENGTH) return null;
  return form.canonical(value) ?? form.account?.(value) ?? null;
}
