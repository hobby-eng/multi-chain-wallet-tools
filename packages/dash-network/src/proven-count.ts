// The counts a verified DAPI proof gives: credits, revisions and nonces, which Dash Platform keeps
// as unsigned 64-bit integers. The SDK hands them over as it decoded them; a negative or another
// kind of value is refused here, before it is shown or exported as verified state (AUD-036-FUN002).

/** The largest unsigned 64-bit integer. */
const MAX_U64 = (1n << 64n) - 1n;

/** `value` as an exact count from 0 to 2^64 − 1: a bigint, or a safe integer number. */
export function provenCount(value: unknown, context: string): bigint {
  const count = typeof value === "number" && Number.isSafeInteger(value) ? BigInt(value) : value;
  if (typeof count !== "bigint" || count < 0n || count > MAX_U64)
    throw new Error(`DAPI returned an invalid ${context}.`);
  return count;
}
