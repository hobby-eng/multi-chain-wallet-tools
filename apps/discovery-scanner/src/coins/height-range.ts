// The lowest and highest height (ledger, slot or block) that a scan's provider answers were read
// at, kept for a section's proof.

/** The heights a scan's answers were read at; both null before the first. */
export interface Heights {
  readonly lowest: bigint | null;
  readonly highest: bigint | null;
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
