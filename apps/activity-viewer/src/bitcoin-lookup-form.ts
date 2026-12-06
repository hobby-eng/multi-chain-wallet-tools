// Bitcoin's lookup check, from a module that makes no request: the Bitcoin activity adapter takes it
// from here, and a build with Dash and Bitcoin composes the same check into the Orchard boundary
// (tooling/activity-viewer-composition.mjs), which runs it on every typed value before the page may
// see it. One module per family, so that a build without Bitcoin carries none of its check.
import { normalizeBitcoinAddress } from "@ckd/public-data-providers/address-normalization.js";
import type { LookupForm } from "./lookup-input.js";

/** Bitcoin's lookup check: a Base58Check or Bech32/Bech32m address of the network. */
export const BITCOIN_LOOKUP_FORM: LookupForm = Object.freeze({
  id: "bitcoin",
  normalize: normalizeBitcoinAddress,
});
