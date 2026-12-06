// Solana's typed address form (api "solana-rpc"): a base58 address of 32 bytes, canonical as
// written; Solana's addresses have no checksum.
import { solanaPublicKeyOf } from "@ckd/coins/solana/address.js";
import type { AccountAddressForm } from "../account-form.js";

/** Solana's address form. */
export const SOLANA_RPC_FORM: AccountAddressForm = {
  addressForm: "base58",
  // Solana's first address of the public phrase (m/44'/501'/0'/0'); "0" is outside base58.
  addressVectors: {
    name: "Solana base58 address form",
    typed: "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk",
    canonical: "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk",
    refused: "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpq0",
  },
  // A base58 address of 32 bytes is canonical as written; Solana's addresses have no checksum.
  canonical: (value) => (solanaPublicKeyOf(value) === null ? null : value),
};
