// What the XRP Ledger's token readers share: one rippled JSON-RPC call, asked again once when the
// server is busy; the trust line between an account and an issuer in a currency, and the side of
// it the account holds; and the decimal places an issued currency's amounts are written with.
import { AtomicAmount } from "@ckd/core/atomic-amount.js";
import { waitFor } from "../pacer.js";
import { roundTowardZero, unitsAt, type ExactDecimal } from "./exact-decimal.js";
import { fetchTokenJson } from "./token-fetch.js";
import type { TokenRead } from "./token-service.js";

/**
 * The decimal places an amount is written with at least: those of the token on its other
 * networks, so that common amounts read in the same unit; more where an amount needs them.
 */
export const XRPL_TOKEN_DECIMALS = 6;

/**
 * `amount` at most at the places the tools write (an XRP Ledger amount reaches 10^-81), rounded
 * toward zero, and whether it was rounded.
 */
export function xrplWritable(amount: ExactDecimal): {
  readonly amount: ExactDecimal;
  readonly rounded: boolean;
} {
  const places = AtomicAmount.maximumDecimals;
  return { amount: roundTowardZero(amount, places), rounded: amount.places > places };
}

/** The places that `amounts` (each written as xrplWritable writes it) need together. */
export function xrplDecimals(amounts: readonly ExactDecimal[]): number {
  return amounts.reduce((most, { places }) => Math.max(most, places), XRPL_TOKEN_DECIMALS);
}

/** `amount` in units at `places`, which xrplDecimals chose to hold it. */
export function xrplUnits(amount: ExactDecimal, places: number): bigint {
  const units = unitsAt(amount, places);
  // xrplDecimals chose places that hold every amount it was given.
  if (units === null) throw new Error("An XRP Ledger amount needs more decimal places.");
  return units;
}

/**
 * Which side of the trust line `node` (a RippleState's fields) `address` holds against the row's
 * issuer in the row's currency: "low" or "high", or null where the line is another's. A line's
 * Balance is its low account's holding; the high account holds its negation.
 */
export function trustLineSide(
  node: Record<string, unknown>,
  address: string,
  read: TokenRead,
): "low" | "high" | null {
  const { facts, checks } = read;
  const accountOf = (side: string): unknown => {
    const limit = checks.record(node[side], "malformed trust line data");
    const currency = typeof limit.currency === "string" ? limit.currency.toUpperCase() : null;
    return currency === facts.code ? limit.issuer : null;
  };
  const low = accountOf("LowLimit");
  const high = accountOf("HighLimit");
  if (low === address && high === facts.id) return "low";
  if (high === address && low === facts.id) return "high";
  return null;
}

/** rippled's errors of a server past its client's load quota, which asks the client to wait. */
const BUSY_ERRORS = new Set(["tooBusy", "slowDown"]);
/**
 * How long to wait before asking a busy server again where its message names no wait: its quota
 * counts ten seconds. A wait the message names ("retry in ~13069ms") is honoured up to
 * MAX_BUSY_WAIT_MS.
 */
const BUSY_WAIT_MS = 10_000;
const MAX_BUSY_WAIT_MS = 20_000;
const BUSY_RETRY_IN = /retry in ~([0-9]{1,6})ms/u;

/** The wait a busy answer asks for, bounded. */
function busyWait(result: Record<string, unknown>): number {
  const message = typeof result.error_message === "string" ? result.error_message : "";
  const named = BUSY_RETRY_IN.exec(message);
  return named === null ? BUSY_WAIT_MS : Math.min(Number(named[1]) + 500, MAX_BUSY_WAIT_MS);
}

/**
 * The result of one rippled call of `method` with `params` at `endpoint`, asked again once after a
 * wait when the server says it is busy; a second busy answer is returned as it is, an error.
 */
export async function xrplCall(
  endpoint: string,
  method: string,
  params: Record<string, unknown>,
  read: TokenRead,
): Promise<Record<string, unknown>> {
  const { checks } = read;
  for (let attempt = 0; ; attempt += 1) {
    const raw = await fetchTokenJson(endpoint, read, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method, params: [params] }),
    });
    const result = checks.record(checks.record(raw, "a malformed answer").result, "no result");
    const busy = result.status === "error" && BUSY_ERRORS.has(String(result.error));
    if (!busy || attempt > 0) return result;
    await waitFor(busyWait(result), read.signal);
  }
}
