// An issued currency's history at an XRP Ledger account from a rippled JSON-RPC server with full
// history: the account's validated transactions (account_tx), oldest first, 200 a page, followed by
// the answer's marker. Each transaction counts by the change it made to the account's own trust
// line with the row's issuer in the row's currency (the RippleState node of meta.AffectedNodes),
// never by a payment's Amount or delivered amount: a payment the account funds with XRP leaves its
// line alone, and offers, AMM deposits and withdrawals, checks, escrows and transfer fees move it
// too. The history is whole only when the server's ledgers start at the network's first available
// ledger.
import { AtomicAmount } from "@ckd/core/atomic-amount.js";
import type { RecoveryHistory } from "../../types.js";
import { exactDifference, parseExactDecimal, type ExactDecimal } from "../exact-decimal.js";
import type { TokenHistoryProvider, TokenRead } from "../token-service.js";
import { trustLineSide, xrplCall, xrplDecimals, xrplUnits, xrplWritable } from "../xrpl-client.js";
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
/** The fields of each kind of affected node: those it holds after the transaction. */
const NODE_FIELDS: Readonly<Record<string, string>> = {
  CreatedNode: "NewFields",
  ModifiedNode: "FinalFields",
  DeletedNode: "FinalFields",
};
/** What an XRP Ledger history counts. */
const XRPL_SCOPE_NOTE =
  "Each transaction counts once, by how much it changed the address's own trust line. Payments, offers, AMM deposits and withdrawals, checks, escrows and transfer fees all count, and a payment to itself counts by its net change.";

/** One change of the account's line, before its amount is scaled. */
interface LineChange {
  readonly hash: string;
  readonly time: string;
  /** The change's size, written as xrplWritable writes it. */
  readonly amount: ExactDecimal;
  readonly incoming: boolean;
}

/** No amount: the balance of a line before it is created. */
const ZERO: ExactDecimal = { units: 0n, places: 0 };

/** The trust line balance `value` (a Balance field) from the low side; zero where left out. */
function balanceOf(value: unknown, read: TokenRead): ExactDecimal {
  if (value === undefined) return ZERO;
  const balance = read.checks.record(value, "a malformed trust line balance");
  const amount = typeof balance.value === "string" ? parseExactDecimal(balance.value) : null;
  if (amount === null) throw read.checks.fail("a malformed trust line balance");
  return amount;
}

/**
 * How much more (below zero: less) the account `address` holds after a transaction of `meta`: the
 * change of its one trust line with the row's issuer in the row's currency, which a transaction's
 * affected nodes list at most once.
 */
function lineChangeOf(
  meta: Record<string, unknown>,
  address: string,
  read: TokenRead,
): ExactDecimal {
  const { checks } = read;
  if (!Array.isArray(meta.AffectedNodes)) throw checks.fail("a transaction without its outcome");
  for (const value of meta.AffectedNodes as unknown[]) {
    const wrapper = checks.record(value, "a malformed affected node");
    const [kind = "", inner] = Object.entries(wrapper)[0] ?? [];
    const fieldsKey = NODE_FIELDS[kind];
    if (fieldsKey === undefined || Object.keys(wrapper).length !== 1)
      throw checks.fail("a malformed affected node");
    const node = checks.record(inner, "a malformed affected node");
    if (node.LedgerEntryType !== "RippleState") continue;
    const fields = checks.record(node[fieldsKey], "malformed trust line data");
    const side = trustLineSide(fields, address, read);
    if (side === null) continue;
    const after = balanceOf(fields.Balance, read);
    // A created line held nothing before; PreviousFields names only the fields that changed.
    const changed =
      kind !== "CreatedNode" && node.PreviousFields !== undefined
        ? checks.record(node.PreviousFields, "malformed trust line data").Balance
        : undefined;
    const before =
      kind === "CreatedNode" ? ZERO : changed === undefined ? after : balanceOf(changed, read);
    // The line's Balance is its low account's holding; the high account holds its negation.
    const low = exactDifference(after, before);
    return side === "low" ? low : { units: -low.units, places: low.places };
  }
  return ZERO;
}

/** The changes of the account's line in one page's `transactions`. */
function lineChanges(transactions: unknown[], address: string, read: TokenRead): LineChange[] {
  const { checks } = read;
  const found: LineChange[] = [];
  for (const value of transactions) {
    const entry = checks.record(value, "a malformed transaction");
    if (entry.validated !== true) throw checks.fail("a transaction outside a validated ledger");
    const tx = checks.record(entry.tx, "a malformed transaction");
    const meta = checks.record(entry.meta, "a transaction without its outcome");
    const change = lineChangeOf(meta, address, read);
    if (change.units === 0n) continue;
    if (typeof tx.hash !== "string" || !HASH.test(tx.hash))
      throw checks.fail("a transaction without its hash");
    const date = Number(checks.integer(tx.date, "a transaction time"));
    found.push({
      hash: tx.hash,
      time: new Date((date + RIPPLE_EPOCH) * 1000).toISOString(),
      amount: { units: change.units < 0n ? -change.units : change.units, places: change.places },
      incoming: change.units > 0n,
    });
  }
  return found;
}

/** The note of a history with an amount finer than the places the tools write. */
const roundedNote = (symbol: string): string =>
  `Amounts finer than 10^-${AtomicAmount.maximumDecimals} ${symbol} are rounded toward zero, so the sums can be short by that much per transaction.`;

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
  const found: LineChange[] = [];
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
    found.push(...lineChanges(result.transactions as unknown[], address, read));
    marker = markerOf(result.marker, read);
    if (marker !== null) {
      const key = `${marker.ledger}:${marker.seq}`;
      if (markers.has(key)) throw checks.fail("a repeated history cursor");
      markers.add(key);
    }
    pages += 1;
  } while (marker !== null && pages < MAX_PAGES);
  // Dust finer than the places the tools write is rounded toward zero, and the note says so.
  const written = found.map((change) => ({ change, ...xrplWritable(change.amount) }));
  const decimals = xrplDecimals(written.map(({ amount }) => amount));
  for (const { change, amount: size } of written) {
    const amount = xrplUnits(size, decimals);
    // One change of the trust line per transaction (lineChanges).
    totals.add({
      transaction: change.hash,
      event: change.hash,
      time: change.time,
      received: change.incoming ? amount : 0n,
      sent: change.incoming ? 0n : amount,
    });
  }
  const rounded = written.some((change) => change.rounded) ? ` ${roundedNote(facts.symbol)}` : "";
  return totals.history(
    {
      source: history.operator,
      scope: transferScope(facts),
      note: `${TRANSFER_NOTE} ${XRPL_SCOPE_NOTE}${rounded}`,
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
