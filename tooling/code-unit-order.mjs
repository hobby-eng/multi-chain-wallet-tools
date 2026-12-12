/**
 * Orders values as Array.prototype.sort does without a comparator: by their text, compared in
 * UTF-16 code units. Named, so that a sort says which order it means.
 */
export function byCodeUnits(left, right) {
  const a = String(left);
  const b = String(right);
  return a < b ? -1 : a > b ? 1 : 0;
}
