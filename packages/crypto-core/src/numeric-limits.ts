/** Bounds apply before parsing or formatting untrusted provider amounts. */
const MAX_PROVIDER_DECIMAL_DIGITS = 100;
/** A provider's unsigned decimal integer: no sign, no leading zero, at most 100 digits. */
export const PROVIDER_UNSIGNED_DECIMAL = new RegExp(
  `^(?:0|[1-9][0-9]{0,${MAX_PROVIDER_DECIMAL_DIGITS - 1}})$`,
  "u",
);
export const PROVIDER_SIGNED_DECIMAL = new RegExp(
  `^-?[0-9]{1,${MAX_PROVIDER_DECIMAL_DIGITS}}$`,
  "u",
);
export const MAX_PROVIDER_INTEGER = 10n ** BigInt(MAX_PROVIDER_DECIMAL_DIGITS) - 1n;
/** An Ethereum JSON-RPC quantity: `0x` and 1 to 64 lowercase hexadecimal digits. */
export const EVM_RPC_QUANTITY = /^0x[0-9a-f]{1,64}$/u;
/** The largest provider amount read as an unsigned integer: 2^256 − 1. */
export const MAX_UINT256 = (1n << 256n) - 1n;

/**
 * Whether `value` is a decimal string of an integer from 0 to 2^256 - 1, written without a sign or
 * leading zeros.
 */
export function isUint256Decimal(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 78 &&
    PROVIDER_UNSIGNED_DECIMAL.test(value) &&
    BigInt(value) <= MAX_UINT256
  );
}

/** A provider's non-negative integer as a bigint: a bigint, a safe integer or a bounded decimal. */
export function exactUnsigned(value: unknown, context: string): bigint {
  if (typeof value === "bigint" && value >= 0n && value <= MAX_PROVIDER_INTEGER) return value;
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return BigInt(value);
  if (typeof value === "string" && PROVIDER_UNSIGNED_DECIMAL.test(value)) return BigInt(value);
  throw new Error(`${context} is not an exact non-negative integer.`);
}

/** A provider's non-negative safe integer, given as a number or as decimal digits. */
export function exactSafeInteger(value: unknown, context: string): number {
  const number = typeof value === "string" && /^\d+$/u.test(value) ? Number(value) : value;
  if (typeof number !== "number" || !Number.isSafeInteger(number) || number < 0) {
    throw new Error(`${context} is not a safe non-negative integer.`);
  }
  return number;
}
