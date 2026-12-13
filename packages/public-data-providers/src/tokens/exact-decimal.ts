// Exact decimal amounts, as the XRP Ledger writes an issued currency's amounts: decimal floats of
// up to 16 significant digits, in plain or scientific notation. Read exactly into an integer of
// units at a number of decimal places, never through a floating-point number.

/** An exact decimal amount: `units` × 10^-`places`, with no trailing zero in `units` past the point. */
export interface ExactDecimal {
  readonly units: bigint;
  readonly places: number;
}

/** A decimal in plain or scientific notation, bounded so that no parse grows without limit. */
const DECIMAL = /^(-?)([0-9]{1,40})(?:\.([0-9]{1,100}))?(?:[eE]([+-]?[0-9]{1,3}))?$/u;

/** `text` as an exact decimal, or null when it is not a bounded decimal number. */
export function parseExactDecimal(text: string): ExactDecimal | null {
  const match = DECIMAL.exec(text);
  if (match === null) return null;
  const [, sign = "", whole = "", fraction = "", exponent = "0"] = match;
  let units = BigInt(`${whole}${fraction}`);
  let places = fraction.length - Number(exponent);
  if (places < 0) {
    units *= 10n ** BigInt(-places);
    places = 0;
  }
  return normalized(sign === "-" ? -units : units, places);
}

/** `amount` in units of 10^-`places`, or null when it needs more decimal places than that. */
export function unitsAt(amount: ExactDecimal, places: number): bigint | null {
  if (amount.places > places) return null;
  return amount.units * 10n ** BigInt(places - amount.places);
}

/** `units` × 10^-`places` as an exact decimal, without trailing zeros past the point. */
function normalized(units: bigint, places: number): ExactDecimal {
  let shortened = units;
  let at = places;
  while (at > 0 && shortened % 10n === 0n) {
    shortened /= 10n;
    at -= 1;
  }
  return { units: shortened, places: shortened === 0n ? 0 : at };
}

/** `after` − `before`, exactly. */
export function exactDifference(after: ExactDecimal, before: ExactDecimal): ExactDecimal {
  const places = Math.max(after.places, before.places);
  const scaled = (amount: ExactDecimal): bigint =>
    amount.units * 10n ** BigInt(places - amount.places);
  return normalized(scaled(after) - scaled(before), places);
}

/** `amount` cut to at most `places` decimal places, rounded toward zero. */
export function roundTowardZero(amount: ExactDecimal, places: number): ExactDecimal {
  if (amount.places <= places) return amount;
  // BigInt division truncates toward zero.
  return normalized(amount.units / 10n ** BigInt(amount.places - places), places);
}
