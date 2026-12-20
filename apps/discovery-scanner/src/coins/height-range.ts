// The lowest and highest height (ledger, slot or block) that a scan's provider answers were read
// at, kept for a section's proof.

/** The heights a scan's answers were read at; both null before the first. */
export interface Heights {
  readonly lowest: bigint | null;
  readonly highest: bigint | null;
}

/**
 * `heights` as a proof names them, `noun` being what a height is on the network: "block 7" where
 * every answer came from one height, "blocks 7–9" where they spread over several; null before the
 * first answer.
 */
export function heightsText(heights: Heights, noun: "block" | "height"): string | null {
  const { lowest, highest } = heights;
  if (lowest === null || highest === null) return null;
  return lowest === highest ? `${noun} ${lowest}` : `${noun}s ${lowest}–${highest}`;
}

/** Widens to take in each height that an answer reports. */
export class HeightRange {
  #lowest: bigint | null = null;
  #highest: bigint | null = null;

  /** Takes in one answer's height. */
  include(height: bigint): void {
    if (this.#lowest === null || height < this.#lowest) this.#lowest = height;
    if (this.#highest === null || height > this.#highest) this.#highest = height;
  }

  /** The lowest and highest height taken in so far. */
  get heights(): Heights {
    return { lowest: this.#lowest, highest: this.#highest };
  }
}
