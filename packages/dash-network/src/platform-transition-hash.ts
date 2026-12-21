// The written form of a Dash Platform state transition hash. A module of its own, without imports,
// so that the Activity Viewer's Orchard boundary, which holds no network code, can read a typed
// hash with the same rule as the Explorer readers.

/** A Platform state transition hash: 32 bytes as 64 hex digits, in either letter case. */
const TRANSITION_HASH = /^[0-9a-f]{64}$/iu;

/**
 * The one form of a Dash Platform state transition hash in which lookups, Platform Explorer rows
 * and their comparisons meet: its 64 hex digits in upper case, as Platform Explorer shows them, so
 * that one hash written in two letter cases is one hash (AUD-042-FUN011). Null for any other
 * value, which each caller refuses in its own words.
 */
export function canonicalTransitionHash(value: unknown): string | null {
  return typeof value === "string" && TRANSITION_HASH.test(value) ? value.toUpperCase() : null;
}
