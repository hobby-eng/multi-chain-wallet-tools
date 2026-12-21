// The lowest and highest height (ledger, slot or block) that a read's provider answers were read
// at. A read whose answers come one at a time spans several heights, and its latest alone would
// hide the earlier ones (AUD-042-API007), so the providers and the tools' proofs keep both ends.

/** The heights answers were read at; both null before the first. */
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
