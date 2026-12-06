// An account coin's typed address form: what a person types for a lookup, the startup known answers
// of that form, and the account a typed value names. Local only, without a request: each api's form
// (account-forms/<api>.ts) is part of its provider (account-coins/<api>.ts), and the Activity
// Viewer's Orchard boundary, which connects nowhere, checks a typed value with the form alone.

/**
 * The startup known answers of a coin's address form: the public "abandon … about" phrase's first
 * address as a person types it and the account it names, and a typed value the form refuses.
 */
export interface AddressFormVectors {
  /** The check's name, such as "XRP classic address checksum". */
  readonly name: string;
  readonly typed: string;
  readonly canonical: string;
  readonly refused: string;
}

/** One api's typed address form, which its provider and the Viewer's lookups share. */
export interface AccountAddressForm {
  /** The typed form's short name in placeholders, such as "r…". */
  readonly addressForm: string;
  readonly addressVectors: AddressFormVectors;
  /** What a person types where it is not the account's address, such as "account public key". */
  readonly typedName?: string | undefined;
  /**
   * Where a person types something else than the address (NEAR's public key): the sentence that a
   * refusal of private-looking input adds, saying what to enter instead.
   */
  readonly inputNote?: string | undefined;
  /** `value` in the coin's canonical address form, or null when it is not an address of the coin. */
  canonical(value: string): string | null;
  /**
   * The canonical account that a typed `value` names, or null; the canonical form itself where the
   * coin has no other typed form.
   */
  account?(value: string): string | null;
}

/** The canonical account that a typed `value` names under `form`, or null when it names none. */
export function accountOf(
  form: Pick<AccountAddressForm, "canonical" | "account">,
  value: string,
): string | null {
  return form.account === undefined ? form.canonical(value) : form.account(value);
}

/**
 * The lookup check of the account coin `coin` (its row's id and label) with the typed form `form`,
 * as the Activity Viewer reads a typed value in its Orchard boundary: the account it names.
 */
export function accountLookupForm(
  coin: { readonly id: string; readonly label: string },
  form: AccountAddressForm,
): { readonly id: string; normalize(value: string): string } {
  return { id: coin.id, normalize: (value) => accountLookupOf(form, coin.label, value) };
}

/**
 * The account that `value` names for the coin labelled `label`, or the refusal that says what to
 * type instead, without repeating the value.
 */
export function accountLookupOf(
  form: Pick<AccountAddressForm, "canonical" | "account" | "addressForm" | "typedName">,
  label: string,
  value: string,
): string {
  const account = accountOf(form, value);
  if (account === null)
    throw new Error(
      `Enter ${label} ${form.typedName ?? "address"}s only (${form.addressForm}, with a valid form).`,
    );
  return account;
}
