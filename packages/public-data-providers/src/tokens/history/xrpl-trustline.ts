// An issued currency's history at an XRP Ledger account from a rippled JSON-RPC server with full
// history: the account's validated transactions (account_tx), oldest first, 200 a page, followed by
// the answer's marker. A successful Payment counts by its delivered amount (meta.delivered_amount),
// never its Amount, which a partial payment does not deliver, when that amount is the currency of
// the row's issuer. Offers, AMM deposits and withdrawals, checks and escrows change a trust line
// too and are not read. The history is whole only when the server's ledgers start at the network's
// first available ledger.
import type { RecoveryHistory } from "../../types.js";
import { parseExactDecimal, type ExactDecimal } from "../exact-decimal.js";
import { xrplCall, xrplDecimals, xrplUnits } from "../balances/xrpl-trustline.js";
import type { TokenHistoryProvider, TokenRead } from "../token-service.js";
import { pageLimitNote, startHistory, TRANSFER_NOTE, transferScope } from "./transfer-totals.js";

const PAGE_SIZE = 200;
/**
 * Fewer pages than other histories: the public cluster counts a quota of work per ten seconds, and
 * a page of 200 transactions takes about a third of it, hence also the row's pace of 5 seconds.
 */
const MAX_PAGES = 10;
/** The first ledger of the XRP Ledger's history that full-history servers hold. */
const FIRST_LEDGER = 32_570;
/** The XRP Ledger's epoch, 2000-01-01T00:00:00Z, in seconds since the Unix epoch. */
const RIPPLE_EPOCH = 946_684_800;
const HASH = /^[0-9A-F]{64}$/u;
const SUCCESS = "tesSUCCESS";
/** What an XRP Ledger history counts, and what it leaves out. */
const XRPL_SCOPE_NOTE =
  "Payments count by their delivered amounts; offers, AMM deposits and withdrawals, checks and escrows are not read.";

/** One Payment of the currency at the account, before its amount is scaled. */
interface Delivered {
  readonly hash: string;
  readonly time: string;
  readonly amount: ExactDecimal;
  readonly incoming: boolean;
  readonly outgoing: boolean;
}

/** The delivered amount of `meta` in the row's currency, or null where it is another asset. */
function deliveredOf(meta: Record<string, unknown>, read: TokenRead): ExactDecimal | null {
  const delivered = meta.delivered_amount;
  // XRP is delivered as a string of drops; "unavailable" marks a payment before the field existed.
  if (typeof delivered !== "object" || delivered === null) return null;
  const amount = read.checks.record(delivered, "a malformed delivered amount");
  if (amount.issuer !== read.facts.id) return null;
  if (typeof amount.currency !== "string" || amount.currency.toUpperCase() !== read.facts.code)
    return null;
  const value = typeof amount.value === "string" ? parseExactDecimal(amount.value) : null;
  if (value === null || value.units < 0n) throw read.checks.fail("a malformed delivered amount");
  return value;
}

/** The Payments of one page's `transactions` that moved the currency at `address`. */
function payments(transactions: unknown[], address: string, read: TokenRead): Delivered[] {
  const { checks } = read;
  const found: Delivered[] = [];
  for (const value of transactions) {
    const entry = checks.record(value, "a malformed transaction");
    if (entry.validated !== true) throw checks.fail("a transaction outside a validated ledger");
    const tx = checks.record(entry.tx, "a malformed transaction");
    const meta = checks.record(entry.meta, "a transaction without its outcome");
    if (tx.TransactionType !== "Payment" || meta.TransactionResult !== SUCCESS) continue;
    const amount = deliveredOf(meta, read);
    if (amount === null) continue;
    const incoming = tx.Destination === address;
    const outgoing = tx.Account === address;
    if (!incoming && !outgoing) continue;
    if (typeof tx.hash !== "string" || !HASH.test(tx.hash))
      throw checks.fail("a transaction without its hash");
    const date = Number(checks.integer(tx.date, "a transaction time"));
    found.push({
      hash: tx.hash,
      time: new Date((date + RIPPLE_EPOCH) * 1000).toISOString(),
      amount,
      incoming,
      outgoing,
    });
  }
  return found;
}

/** The next marker of an answer: an object of a ledger and a sequence, or null at the end. */
function markerOf(value: unknown, read: TokenRead): Record<string, number> | null {
  if (value === undefined) return null;
  const marker = read.checks.record(value, "a malformed history cursor");
  const { ledger, seq } = marker;
  if (
    Object.keys(marker).length !== 2 ||
    !Number.isSafeInteger(ledger) ||
    !Number.isSafeInteger(seq)
  )
    throw read.checks.fail("a malformed history cursor");
  return { ledger: Number(ledger), seq: Number(seq) };
}

/** The history of the r… `address` of the row's currency. */
async function readHistory(address: string, read: TokenRead): Promise<RecoveryHistory> {
  const { facts, checks, history, totals } = startHistory(read);
  const found: Delivered[] = [];
  const markers = new Set<string>();
  let marker: Record<string, number> | null = null;
  let fromFirstLedger = false;
  let pages = 0;
  let missing = false;
  do {
    const after = marker;
    const result = await read.paced(() =>
      xrplCall(
        history.endpoint,
        "account_tx",
        {
          account: address,
          ledger_index_min: -1,
          ledger_index_max: -1,
          limit: PAGE_SIZE,
          forward: true,
          ...(after === null ? {} : { marker: after }),
        },
        read,
      ),
    );
    // An account the ledger does not hold now (never funded, or deleted): its past is unknown.
    if (result.status === "error" && result.error === "actNotFound") {
      missing = true;
      marker = null;
      break;
    }
    if (result.status !== "success" || result.account !== address)
      throw checks.fail("an error instead of a history page");
    if (pages === 0)
      fromFirstLedger =
        Number(checks.integer(result.ledger_index_min, "no ledger range")) <= FIRST_LEDGER;
    if (!Array.isArray(result.transactions) || result.transactions.length > PAGE_SIZE)
      throw checks.fail("a malformed history page");
    found.push(...payments(result.transactions as unknown[], address, read));
    marker = markerOf(result.marker, read);
    if (marker !== null) {
      const key = `${marker.ledger}:${marker.seq}`;
      if (markers.has(key)) throw checks.fail("a repeated history cursor");
      markers.add(key);
    }
    pages += 1;
  } while (marker !== null && pages < MAX_PAGES);
  const decimals = xrplDecimals(
    facts,
    found.map(({ amount }) => amount),
  );
  for (const payment of found) {
    const amount = xrplUnits(payment.amount, decimals);
    totals.add({
      transaction: payment.hash,
      time: payment.time,
      received: payment.incoming ? amount : 0n,
      sent: payment.outgoing ? amount : 0n,
    });
  }
  return totals.history(
    {
      source: history.operator,
      scope: transferScope(facts),
      note: `${TRANSFER_NOTE} ${XRPL_SCOPE_NOTE}`,
    },
    decimals,
    marker === null && fromFirstLedger && !missing,
    missing
      ? "The ledger holds no account at this address now, so a deleted account's past is not read."
      : marker === null
        ? "The server's ledgers do not reach back to the network's first ledger."
        : pageLimitNote(totals.count, MAX_PAGES),
  );
}

/** The XRP Ledger's trust line history reader (api "xrpl-trustline"). */
export const XRPL_TRUSTLINE_TOKEN_HISTORY: TokenHistoryProvider = { read: readHistory };
