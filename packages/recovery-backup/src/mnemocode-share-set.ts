// How many Shamir shares MnemoCode's split makes and how many of them restore the phrase: one rule
// for the split, the sheet for heirs and the share patterns. The bounds are MnemoCode's
// (crates/mnemocode/src/sskr/split.rs, MIN_THRESHOLD and MAX_SHARES), which its binding does not
// export; MnemoCode checks the set again when it splits.

/** The fewest shares, and the fewest that restore the phrase with a digest; the most in one group. */
const MIN_SHARES = 2;
const MAX_SHARES = 16;

/** How many shares to make, and how many of them restore the seed phrase. */
export class ShareSetChoice {
  readonly threshold: number;
  readonly count: number;

  private constructor(threshold: number, count: number) {
    this.threshold = threshold;
    this.count = count;
  }

  /** `count` shares of which `threshold` restore the phrase; refused outside MnemoCode's bounds. */
  static of(threshold: number, count: number): ShareSetChoice {
    if (!Number.isInteger(count) || count < MIN_SHARES || count > MAX_SHARES)
      throw new RangeError(`Choose ${MIN_SHARES} to ${MAX_SHARES} shares.`);
    if (!Number.isInteger(threshold) || threshold < MIN_SHARES || threshold > count)
      throw new RangeError(`Type a number from ${MIN_SHARES} to ${count}, the number of shares.`);
    return new ShareSetChoice(threshold, count);
  }

  /** The set of two numbers as typed: each whole digits only, then as `of` takes them. */
  static typed(threshold: string, count: string): ShareSetChoice {
    return ShareSetChoice.of(wholeNumber(threshold), wholeNumber(count));
  }

  /** The usual sets, offered first, as MnemoCode's menu offers them; Other takes any other. */
  static readonly PRESETS: readonly ShareSetChoice[] = Object.freeze(
    (
      [
        [2, 3],
        [2, 4],
        [3, 4],
        [3, 5],
        [4, 6],
        [5, 7],
      ] as const
    ).map(([threshold, count]) => new ShareSetChoice(threshold, count)),
  );

  /** What the answer Other says about the sets one may type. */
  static readonly OTHER_NOTE = `type the numbers, up to ${MAX_SHARES} shares`;

  get label(): string {
    return `${this.threshold} of ${this.count}`;
  }

  get note(): string {
    return `${this.count} shares, any ${this.threshold} restore it`;
  }
}

/** A whole number as typed, digits only, or NaN, which `ShareSetChoice.of` refuses. */
function wholeNumber(answer: string): number {
  return /^\d+$/u.test(answer.trim()) ? Number(answer.trim()) : Number.NaN;
}
