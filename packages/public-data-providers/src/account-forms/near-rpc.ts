// NEAR's typed address form (api "near-rpc"): the account's public key (ed25519:…), which names its
// implicit account; 64 hex digits, the implicit account's own form, are canonical.
import {
  canonicalNearImplicitAccount,
  nearImplicitAccount,
  nearPublicKeyOf,
} from "@ckd/coins/near/account.js";
import type { AccountAddressForm } from "../account-form.js";

/** NEAR's address form. */
export const NEAR_RPC_FORM: AccountAddressForm = {
  addressForm: "ed25519:…",
  typedName: "account public key",
  // The public-input guard refuses 64 hex digits, the implicit account's own form, since they
  // cannot be told from a private key: a person enters the account's public key instead.
  inputNote:
    "NEAR lookups take the account's public key (ed25519:…), since 64 hex digits cannot be told from a private key.",
  // NEAR's first public key of the public phrase (m/44'/397'/0', as the Deriver shows it), its
  // implicit account, and the same key without its "ed25519:" prefix.
  addressVectors: {
    name: "NEAR public key form",
    typed: "ed25519:6j4b6zUaty6fD1awqcGCCU9JYGCWYUgdJhQrzfZhqE25",
    canonical: "5510e2b44cae6eb807e3e0e45d579dda058c274abcba15e5cb84636f5d1ee412",
    refused: "6j4b6zUaty6fD1awqcGCCU9JYGCWYUgdJhQrzfZhqE25",
  },
  // An implicit account's 64 hex digits, canonical in lower case; named accounts are not read.
  canonical: canonicalNearImplicitAccount,
  account: (value) => {
    const publicKey = nearPublicKeyOf(value);
    return publicKey === null ? null : nearImplicitAccount(publicKey);
  },
};
