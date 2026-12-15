// How the PSBT page shows one block of checks: the checks that say something, one line for those
// that do not apply, and whether the block needs a look. A PSBT of many inputs folds each input's
// blocks, opening only those with a failed check or an unusual sighash.
import type { PsbtVerificationCheck } from "./psbt-types.js";

/** More inputs than this fold each input's checks and signing commitments. */
export const FOLD_INPUTS_ABOVE = 4;

/** One block of checks as the page shows it. */
export interface CheckSummary {
  /** The checks that apply, in their order. */
  readonly shown: readonly PsbtVerificationCheck[];
  /** The relationships that do not apply, for one line. */
  readonly notApplicable: readonly string[];
  /**
   * Whether a check failed. "Not verified" stays folded: signatures and a witness-only UTXO are
   * never verified offline, so it would open nearly every block; the summary counts it.
   */
  readonly needsLook: boolean;
  /** The counts of each status, as "2 verified · 1 not verified · 5 not applicable". */
  readonly counts: string;
}

const STATUS_WORDS = [
  ["verified", "verified"],
  ["not-verified", "not verified"],
  ["failed", "failed"],
  ["not-applicable", "not applicable"],
] as const;

export function summarizeChecks(checks: readonly PsbtVerificationCheck[]): CheckSummary {
  return {
    shown: checks.filter(({ status }) => status !== "not-applicable"),
    notApplicable: checks
      .filter(({ status }) => status === "not-applicable")
      .map(({ relationship }) => relationship),
    needsLook: checks.some(({ status }) => status === "failed"),
    counts: STATUS_WORDS.map(
      ([status, words]) =>
        [checks.filter((check) => check.status === status).length, words] as const,
    )
      .filter(([count]) => count > 0)
      .map(([count, words]) => `${count} ${words}`)
      .join(" · "),
  };
}
