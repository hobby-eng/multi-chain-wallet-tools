// XRP's typed address form (api "xrpl"): a classic address (r…), canonical as written.
import { xrpAccountIdOf } from "@ckd/coins/xrp/address.js";
import type { AccountAddressForm } from "../account-form.js";

/** XRP's address form. */
export const XRPL_FORM: AccountAddressForm = {
  addressForm: "r…",
  // XRP's first address of the public phrase (m/44'/144'/0'/0/0), and its last character changed.
  addressVectors: {
    name: "XRP classic address checksum",
    typed: "rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3",
    canonical: "rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3",
    refused: "rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v4",
  },
  // A classic address (r…) with a valid checksum is canonical as written.
  canonical: (value) => (xrpAccountIdOf(value) === null ? null : value),
};
