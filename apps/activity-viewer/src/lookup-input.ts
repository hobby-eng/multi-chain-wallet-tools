// What a person types to look up a coin's public activity, and the one way it is read: the
// Orchard boundary reads each typed value so before the page may see it (in a build with Dash),
// and the page reads it so again before a request.
import { nonEmptyLines } from "@ckd/core/text-lines.js";
import type { PublicDataNetwork } from "@ckd/public-data-providers/types.js";
import { assertPublicBatchLookupInput } from "@ckd/secret-boundary/public-input-guard.js";

/** A coin's check of a typed lookup value, which carries no request and runs in the boundary too. */
export interface LookupForm {
  /** The coin's id, as the Coin menu names it. */
  readonly id: string;
  /**
   * `value` in the coin's canonical public form for `network`; throws a refusal that does not
   * repeat the value.
   */
  readonly normalize: (value: string, network: PublicDataNetwork) => string;
}

/**
 * The lookups of `input` for `form`, screened first: the whole input is refused as private material
 * before any value is read as the coin's address (PrivateMaterialError), and every line must be one
 * of the coin's public values. No request is made for a refused input.
 */
export function readLookupInput(
  input: string,
  form: Pick<LookupForm, "normalize">,
  network: PublicDataNetwork,
): string[] {
  assertPublicBatchLookupInput(input);
  return nonEmptyLines(input).map((value) => form.normalize(value, network));
}
