// Stellar's typed address form (api "horizon"): an account ID (G…), canonical as written.
import { isStellarAccountId } from "@ckd/coins/stellar/strkey.js";
import type { AccountAddressForm } from "../account-form.js";

/** Stellar's address form. */
export const HORIZON_FORM: AccountAddressForm = {
  addressForm: "G…",
  // SEP-0005's first account ID of the public phrase (m/44'/148'/0'), its last character changed.
  addressVectors: {
    name: "Stellar StrKey account ID checksum",
    typed: "GB3JDWCQJCWMJ3IILWIGDTQJJC5567PGVEVXSCVPEQOTDN64VJBDQBYX",
    canonical: "GB3JDWCQJCWMJ3IILWIGDTQJJC5567PGVEVXSCVPEQOTDN64VJBDQBYX",
    refused: "GB3JDWCQJCWMJ3IILWIGDTQJJC5567PGVEVXSCVPEQOTDN64VJBDQBYY",
  },
  // An account ID (G…) with a valid checksum is canonical as written.
  canonical: (value) => (isStellarAccountId(value) ? value : null),
};
