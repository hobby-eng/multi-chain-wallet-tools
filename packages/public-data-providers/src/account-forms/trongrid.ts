// Tron's typed address form (api "trongrid"): a T… address with a valid checksum, canonical as
// written, and the hex form TronGrid names an account by.
import { TRON_ADDRESS_PREFIX } from "@ckd/coins/tron/profiles.js";
import { base58Hash, bytesToHex } from "@ckd/core/crypto.js";
import type { AccountAddressForm } from "../account-form.js";

/** The hex form TronGrid names an account by: the prefix byte 0x41 and the 20-byte hash. */
export function tronHexAddress(address: string): string | null {
  const hash = base58Hash(address, [TRON_ADDRESS_PREFIX]);
  return hash === null ? null : bytesToHex(Uint8Array.of(TRON_ADDRESS_PREFIX, ...hash));
}

/** Tron's address form. */
export const TRONGRID_FORM: AccountAddressForm = {
  addressForm: "T…",
  // Tron's first address of the public phrase (m/44'/195'/0'/0/0), and its last character changed.
  addressVectors: {
    name: "Tron base58check address checksum",
    typed: "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH",
    canonical: "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH",
    refused: "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdJ",
  },
  // A T… address with a valid checksum is canonical as written.
  canonical: (value) => (tronHexAddress(value) === null ? null : value),
};
