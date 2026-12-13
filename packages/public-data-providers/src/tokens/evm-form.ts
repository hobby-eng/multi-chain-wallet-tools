// The typed address form of the EVM networks' tokens: an account address (0x…), in one letter case
// or with a valid EIP-55 checksum, canonical in its checksummed form. Local only, without a
// request, so that the Activity Viewer's Orchard boundary can check a typed value with it.
import { EthereumAddress } from "@ckd/core/eip55.js";
import type { TokenAddressForm } from "./token-address-form.js";

/** The checksummed form of a typed EVM address, or null when it is not one. */
function checksummed(value: string): string | null {
  return EthereumAddress.accepts(value) ? EthereumAddress.parse(value).checksummed : null;
}

/** The EVM networks' address form. */
export const EVM_TOKEN_FORM: TokenAddressForm = {
  canonical: (value) => (checksummed(value) === value ? value : null),
  account: checksummed,
};
