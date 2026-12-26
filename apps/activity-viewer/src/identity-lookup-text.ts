// What the page says of an Identity lookup's outcome, each part only as far as it was observed: a
// DPNS name may resolve to nothing, to an Identity ID without an Identity, or to an Identity whose
// proven names confirm it (AUD-048-FUN006).
import type { PlatformIdentityLookupSnapshot } from "@ckd/dash-network/platform-identity-source.js";

/** The outcome of a DPNS name's lookup, with a space before it; empty for another lookup. */
export function dpnsOutcomeText(
  snapshot: Pick<
    PlatformIdentityLookupSnapshot,
    "inputKind" | "lookupValue" | "resolvedDpnsName" | "resolvedDpnsDocumentId" | "identities"
  >,
): string {
  if (snapshot.inputKind !== "dpns-name") return "";
  const name = `DPNS ${snapshot.lookupValue}`;
  if (snapshot.resolvedDpnsName === null) return ` ${name} did not resolve to an Identity.`;
  if (snapshot.resolvedDpnsDocumentId !== null)
    return ` ${name} resolved with proof document ${snapshot.resolvedDpnsDocumentId}.`;
  return snapshot.identities.length === 0
    ? ` ${name} resolved to an Identity ID, but no Identity was found there to confirm the name.`
    : ` ${name} resolved and reverse-confirmed by proof.`;
}

/** What a lookup without any Identity found, which only a proof that was read can verify. */
export function noIdentityText({ proofs }: Pick<PlatformIdentityLookupSnapshot, "proofs">): string {
  return proofs.length === 0
    ? "No matching Identity was found; no proof was read for this lookup."
    : "No matching registered Identity was present in the proof-verified state.";
}
