export const DUFFS_PER_DASH = 100_000_000n;
export const CREDITS_PER_DASH = 100_000_000_000n;
/** Dash Platform credits in one duff: 1,000 (10^11 credits or 10^8 duffs make one DASH). */
export const CREDITS_PER_DUFF = CREDITS_PER_DASH / DUFFS_PER_DASH;

/**
 * An amount in duffs (10^-8 DASH) as DASH text, such as `1.5 DASH`, without trailing zeros. With
 * `signed`, a positive amount gets a plus sign; a negative one always has a minus.
 */
export function formatDashDuffs(value: bigint, signed = false): string {
  return `${AtomicAmount.format(value, 8, { signed })} DASH`;
}

/**
 * An amount in Dash Platform credits (10^-11 DASH) as DASH text, such as `0.00001 DASH`, without
 * trailing zeros. With `signed`, a positive amount gets a plus sign; a negative one always has a
 * minus.
 */
export function formatDashCredits(value: bigint, signed = false): string {
  return `${AtomicAmount.format(value, 11, { signed })} DASH`;
}
import { AtomicAmount } from "./atomic-amount.js";
