// The threshold rule of the policy builder and the multisig wallet: one module of its own, since a
// build without both leaves policy.ts out behind a stand-in that the wallet cannot reach past.

/**
 * A branch's threshold, `value` signatures of `most` keys, admitted when it is a whole number from
 * 1 to `most`; `label` names the branch in the refusal, as "Required signatures must be a whole
 * number from 1 to 3." The one rule of every threshold of the builder and the multisig wallet; a
 * typed field that writes no whole number reaches it as NaN (ui-common.ts, AUD-041-FUN004).
 */
export function signatureThreshold(value: number, most: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 1 || value > most)
    throw new Error(`${label} signatures must be a whole number from 1 to ${most}.`);
  return value;
}
