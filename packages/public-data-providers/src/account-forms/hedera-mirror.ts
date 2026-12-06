// Hedera's typed address form (api "hedera-mirror"): an account ID (0.0.N, with or without its
// mainnet checksum), an EVM address or a public key in DER form, each naming the accounts a lookup
// reads.
import { hederaLookupOf, hederaTypedLookup } from "@ckd/coins/hedera/account.js";
import type { AccountAddressForm } from "../account-form.js";

/** Hedera's address form. */
export const HEDERA_MIRROR_FORM: AccountAddressForm = {
  addressForm: "0.0.N, 0x… or DER public key",
  typedName: "account",
  // The public-input guard refuses 64 hex digits, a raw key's form, since they cannot be told from
  // a private key: a person enters the key in its DER form instead.
  inputNote:
    "Hedera lookups take an account ID (0.0.N), an EVM address (0x…) or a public key in DER form (302a… or 302d…), since 64 hex digits cannot be told from a private key.",
  // The account that the network gives the public phrase's first Ed25519 key (m/44'/3030'/0'/0'/0',
  // probed 2026-11-10) with its mainnet HIP-15 checksum, its number, and the same number with its
  // testnet checksum, which mainnet refuses.
  addressVectors: {
    name: "Hedera account ID checksum (HIP-15)",
    typed: "0.0.163372-giukq",
    canonical: "0.0.163372",
    refused: "0.0.163372-pwfrz",
  },
  canonical: (value) => (hederaLookupOf(value) === null ? null : value),
  account: hederaTypedLookup,
};
