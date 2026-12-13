// An issued currency's balances on the XRP Ledger, from a rippled JSON-RPC server: for each account,
// one request at a time, the trust line between the account and the issuer in the currency
// (ledger_entry's ripple_state) in the latest validated ledger, one exact entry however many lines
// the account has. A line's balance is a decimal float from its low account's side, read exactly
// (exact-decimal.ts) at the places it needs; entryNotFound is an account without the line. A
// trust line, which receiving the currency needs, marks the account used.
import { XRPL_FORM } from "../../account-forms/xrpl.js";
import { waitFor } from "../../pacer.js";
import { fetchTokenJson } from "../token-fetch.js";
import { parseExactDecimal, unitsAt, type ExactDecimal } from "../exact-decimal.js";
import { TOKEN_ERRORS, tokenOnNetwork, type TokenNetworkFacts } from "../token-facts.js";
import {
  readTokenOneByOne,
  type TokenBalanceProvider,
  type TokenBalanceRead,
  type TokenRead,
} from "../token-service.js";
import { AtomicAmount } from "@ckd/core/atomic-amount.js";

/**
 * The decimal places an amount is written with at least: those of the token on its other
 * networks, so that common amounts read in the same unit; more where an amount needs them.
 */
export const XRPL_TOKEN_DECIMALS = 6;

/**
 * The places that `amounts` need together, from XRPL_TOKEN_DECIMALS up; refused past the places
 * the tools write (an amount of dust finer than 10^-30).
 */
export function xrplDecimals(facts: TokenNetworkFacts, amounts: readonly ExactDecimal[]): number {
  const places = amounts.reduce(
    (most, { places: own }) => Math.max(most, own),
    XRPL_TOKEN_DECIMALS,
  );
  if (places > AtomicAmount.maximumDecimals) throw TOKEN_ERRORS.amount(tokenOnNetwork(facts));
  return places;
}

/** `amount` in units at `places`, which xrplDecimals chose to hold it. */
export function xrplUnits(amount: ExactDecimal, places: number): bigint {
  const units = unitsAt(amount, places);
  // xrplDecimals chose places that hold every amount it was given.
  if (units === null) throw new Error("An XRP Ledger amount needs more decimal places.");
  return units;
}

/** rippled's error of a ledger entry that the validated ledger does not hold. */
const ENTRY_NOT_FOUND = "entryNotFound";

/** One side of a trust line: the account that set its limit, and the line's currency. */
function limitOf(node: Record<string, unknown>, side: string, read: TokenRead) {
  const limit = read.checks.record(node[side], "malformed trust line data");
  if (typeof limit.currency !== "string" || limit.currency.toUpperCase() !== read.facts.code)
    throw read.checks.fail("a trust line of another currency");
  return limit.issuer;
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

/** The trust line balance of `address` with the row's issuer and currency. */
async function readBalance(address: string, read: TokenRead): Promise<TokenBalanceRead> {
  const { facts, checks } = read;
  const result = await xrplCall(
    facts.balance.endpoint,
    "ledger_entry",
    {
      ripple_state: { accounts: [address, facts.id], currency: facts.code },
      ledger_index: "validated",
    },
    read,
  );
  if (result.validated !== true) throw checks.fail("a trust line outside a validated ledger");
  const height = BigInt(checks.integer(result.ledger_index, "no ledger index"));
  // An account without the line, or a ledger without the account, holds none of the currency.
  if (result.status === "error" && result.error === ENTRY_NOT_FOUND)
    return { balance: 0n, decimals: XRPL_TOKEN_DECIMALS, used: false, height };
  if (result.status !== "success") throw checks.fail("an error");
  const node = checks.record(result.node, "malformed trust line data");
  if (node.LedgerEntryType !== "RippleState")
    throw checks.fail("an entry that is not a trust line");
  const low = limitOf(node, "LowLimit", read);
  const high = limitOf(node, "HighLimit", read);
  // The line's balance is the low account's holding; the high account holds its negation.
  const holderIsLow = low === address && high === facts.id;
  if (!holderIsLow && !(high === address && low === facts.id))
    throw checks.fail("the trust line of other accounts");
  const balance = checks.record(node.Balance, "malformed trust line data");
  const amount = typeof balance.value === "string" ? parseExactDecimal(balance.value) : null;
  if (amount === null) throw checks.fail("a malformed balance");
  const holding = { units: holderIsLow ? amount.units : -amount.units, places: amount.places };
  // A negative holding is the account's debt to the issuer, which a holder's line never shows.
  if (holding.units < 0n) throw checks.fail("a holding below zero");
  const decimals = xrplDecimals(facts, [holding]);
  return { balance: xrplUnits(holding, decimals), decimals, used: true, height };
}

/** The trust line balance reader of the XRP Ledger (api "xrpl-trustline"). */
export const XRPL_TRUSTLINE_TOKEN_BALANCES: TokenBalanceProvider = {
  form: XRPL_FORM,
  read: (addresses, read) => readTokenOneByOne(addresses, read, readBalance),
};
