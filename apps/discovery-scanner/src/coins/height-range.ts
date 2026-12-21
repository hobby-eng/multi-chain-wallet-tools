// The heights (ledger, slot or block) that a scan's provider answers were read at, as a section's
// proof names them; the range itself is the providers' too (@ckd/network-boundary/height-range).
import type { Heights } from "@ckd/network-boundary/height-range.js";

export { HeightRange, type Heights } from "@ckd/network-boundary/height-range.js";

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
