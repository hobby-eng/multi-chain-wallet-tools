import { canonicalNearImplicitAccount } from "@ckd/coins/near/account.js";
import { singleKeyMatcher } from "./matcher-targets-single-key.js";

const ADAPTERS = ["near", "near-ledger"];

/** NEAR's part of the matcher: an implicit account (64 hex digits), searched on both of its paths. */
export const NEAR_MATCHER = singleKeyMatcher(ADAPTERS, (value) => {
  const normalized = canonicalNearImplicitAccount(value);
  return normalized === null ? null : { normalized, adapterIds: ADAPTERS };
});
