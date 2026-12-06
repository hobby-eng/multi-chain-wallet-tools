// The lookup check of the EVM networks, from a module that makes no request: their activity adapters
// take it from here, and a build with Dash and an EVM network composes the same check into the
// Orchard boundary (tooling/activity-viewer-composition.mjs), which runs it on every typed value
// before the page may see it. An account coin's check is its typed form's (accountLookupForm in
// packages/public-data-providers/src/account-form.ts).
import { normalizeEthereumAddress } from "@ckd/public-data-providers/address-normalization.js";
import type { LookupForm } from "./lookup-input.js";

/** The lookup check of the EVM network `id`: an EVM address, EIP-55 checked where mixed-case. */
export function evmLookupForm(id: string): LookupForm {
  return { id, normalize: (value) => normalizeEthereumAddress(value) };
}
