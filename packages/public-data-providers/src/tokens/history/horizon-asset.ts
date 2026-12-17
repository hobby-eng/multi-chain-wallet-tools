// A Stellar asset's history at an account from Horizon: the account's payments (/accounts/{G…}/
// payments), oldest first, 200 a page, followed by the last record's paging token. A payment, a
// path payment's received or sent side, and a smart contract's asset balance changes of the asset
// (its code and issuer) count. SDF's public Horizon keeps one year of history: the history is whole
// only when its first record is the account's creation; otherwise it is partial, and payments
// before the year are not read. Claimable balances and liquidity pool operations are not payments
// and are not read.
import { isoTime } from "@ckd/core/iso-time.js";
import { AtomicAmount } from "@ckd/core/atomic-amount.js";
import type { RecoveryHistory } from "../../types.js";
import { fetchJsonAnswer } from "../../http.js";
import { HORIZON_AMOUNT } from "../../account-coins/horizon.js";
import type { TokenHistoryProvider, TokenRead } from "../token-service.js";
import { pageLimitNote, startHistory, TOKEN_HISTORY_MAX_PAGES } from "./transfer-totals.js";

const PAGE_SIZE = 200;
const NOT_FOUND_STATUS = 404;
const PAGING_TOKEN = /^[0-9]{1,30}$/u;
const TRANSACTION_HASH = /^[0-9a-f]{64}$/u;
const ISSUED_TYPES = new Set(["credit_alphanum4", "credit_alphanum12"]);
/** Why the history of an account Horizon does not hold is partial, in its note. */
const NOT_HELD =
  "Horizon holds no account at this address within the year it keeps, so nothing is known of its payments.";
/** Why a Stellar history may be partial, in its note. */
const RETENTION =
  "SDF's public Horizon keeps one year of history, and this account's creation is not within it, so payments before that year are not read.";

/** One side of a record that names an asset: its type, code and issuer under `prefix`. */
function isAsset(record: Record<string, unknown>, prefix: string, read: TokenRead): boolean {
  const type = record[`${prefix}asset_type`];
  return (
    typeof type === "string" &&
    ISSUED_TYPES.has(type) &&
    record[`${prefix}asset_code`] === read.facts.code &&
    record[`${prefix}asset_issuer`] === read.facts.id
  );
}

/** An amount of the asset in its units. */
function units(value: unknown, read: TokenRead): bigint {
  const amount =
    typeof value === "string" && HORIZON_AMOUNT.test(value)
      ? AtomicAmount.parseDecimal(value, read.facts.decimals ?? 0)
      : null;
  if (amount === null) throw read.checks.fail("a malformed payment amount");
  return amount;
}

/** What `record` moved of the asset to and from `address`: received and sent units. */
function moved(record: Record<string, unknown>, address: string, read: TokenRead) {
  let received = 0n;
  let sent = 0n;
  switch (record.type) {
    case "payment":
    case "path_payment_strict_receive":
    case "path_payment_strict_send":
      if (record.to === address && isAsset(record, "", read))
        received += units(record.amount, read);
      if (
        record.from === address &&
        isAsset(record, record.type === "payment" ? "" : "source_", read)
      )
        sent += units(record.type === "payment" ? record.amount : record.source_amount, read);
      break;
    case "invoke_host_function":
      for (const entry of Array.isArray(record.asset_balance_changes)
        ? (record.asset_balance_changes as unknown[])
        : []) {
        const change = read.checks.record(entry, "a malformed balance change");
        if (!isAsset(change, "", read)) continue;
        if (change.to === address) received += units(change.amount, read);
        if (change.from === address) sent += units(change.amount, read);
      }
      break;
    default:
      // Native-only records (create_account, account_merge) move none of the asset.
      break;
  }
  return { received, sent };
}

/** The history of the G… `address` of the row's asset, within the year Horizon keeps. */
async function readHistory(address: string, read: TokenRead): Promise<RecoveryHistory> {
  const { checks, history, totals } = startHistory(read);
  const base = `${history.endpoint}/accounts/${address}/payments?order=asc&limit=${PAGE_SIZE}`;
  let cursor = "";
  let ended = false;
  let fromCreation = false;
  let held = true;
  for (let number = 0; number < TOKEN_HISTORY_MAX_PAGES && !ended; number += 1) {
    const url = cursor === "" ? base : `${base}&cursor=${cursor}`;
    const { status, body } = await read.paced(() =>
      fetchJsonAnswer(url, [NOT_FOUND_STATUS], read.signal),
    );
    // An account the ledger holds no record of within the year: nothing read, and nothing known.
    if (status === NOT_FOUND_STATUS) {
      held = false;
      break;
    }
    const embedded = checks.record(
      checks.record(body, "a malformed history page")._embedded,
      "a malformed history page",
    );
    const records = embedded.records;
    if (!Array.isArray(records) || records.length > PAGE_SIZE)
      throw checks.fail("a malformed history page");
    for (const [index, value] of (records as unknown[]).entries()) {
      const record = checks.record(value, "a malformed payment");
      if (number === 0 && index === 0)
        fromCreation = record.type === "create_account" && record.account === address;
      const hash = record.transaction_hash;
      if (typeof hash !== "string" || !TRANSACTION_HASH.test(hash))
        throw checks.fail("a payment without its transaction");
      if (record.transaction_successful === false) continue;
      const { received, sent } = moved(record, address, read);
      if (received === 0n && sent === 0n) continue;
      // Read whole as ISO 8601: new Date read free text and local times too (AUD-037-FUN002).
      const time = isoTime(record.created_at);
      if (time === null) throw checks.fail("an invalid payment time");
      // Each payment operation has its own paging token, the one a page's cursor names.
      const event = record.paging_token;
      if (typeof event !== "string" || !PAGING_TOKEN.test(event))
        throw checks.fail("a payment without its paging token");
      totals.add({ transaction: hash, event, time: time.toISOString(), received, sent });
    }
    const last = records.at(-1) as Record<string, unknown> | undefined;
    ended = records.length < PAGE_SIZE;
    if (!ended) {
      const token = last?.paging_token;
      if (typeof token !== "string" || !PAGING_TOKEN.test(token) || token === cursor)
        throw checks.fail("a malformed history cursor");
      cursor = token;
    }
  }
  const complete = ended && fromCreation;
  return totals.result(
    history.operator,
    complete,
    !held ? NOT_HELD : ended ? RETENTION : pageLimitNote(totals.count),
  );
}

/** Horizon's asset history reader (api "horizon-asset"). */
export const HORIZON_ASSET_TOKEN_HISTORY: TokenHistoryProvider = { read: readHistory };
