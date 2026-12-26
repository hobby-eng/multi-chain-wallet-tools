// A Hedera Token Service token's history at the accounts a value names, from the public mainnet
// mirror node: for each live account (hederaMirrorAccounts), its transactions from its creation on
// (/api/v1/transactions?account.id=…&order=asc, 100 a page), each page covering at most the mirror
// node's time window, followed by the page's next timestamp until the mirror node has no more. A
// transaction's token transfers of the token at the account are its signed changes of balance; a
// failed transaction moved nothing, and one without its result, or a successful one without its
// list of transfers, fails the history. A deleted account's past is not read, so a history of a
// value that names one is partial.
import { hederaMirrorAccounts, type MirrorRead } from "../../account-coins/hedera-mirror.js";
import type { RecoveryHistory } from "../../types.js";
import { fetchTokenJson } from "../token-fetch.js";
import type { TokenHistoryProvider, TokenRead } from "../token-service.js";
import { pageLimitNote, startHistory, type TokenTransfer } from "./transfer-totals.js";

const PAGE_SIZE = 100;
/**
 * More pages than other histories: the mirror node answers at most a window of about 60 days a
 * page, so an account a few years old needs that many pages even without transactions.
 */
const MAX_PAGES = 40;
/** A consensus timestamp: seconds and nanoseconds. */
const CONSENSUS = /^[0-9]{1,12}\.[0-9]{9}$/u;
/** The next page link the mirror node gives: the same query after a timestamp. */
const NEXT_TIMESTAMP = /[?&]timestamp=gt:([0-9]{1,12}\.[0-9]{9})(?:&|$)/u;
const SUCCESS = "SUCCESS";

/**
 * The ISO date of a consensus timestamp (CONSENSUS) to the millisecond, its finer digits cut off
 * rather than rounded (AUD-042-API008); the timestamp itself still names the transaction.
 */
function consensusDate(value: string): string {
  const [seconds = "", nanoseconds = ""] = value.split(".");
  return new Date(Number(seconds) * 1000 + Number(nanoseconds.slice(0, 3))).toISOString();
}

/** The account's creation timestamp, where its history starts. */
async function createdAt(id: string, endpoint: string, read: TokenRead): Promise<string> {
  const { checks } = read;
  const answer = checks.record(
    await read.paced(() =>
      fetchTokenJson(`${endpoint}/api/v1/accounts/${id}?transactions=false`, read),
    ),
    "malformed account data",
  );
  if (answer.account !== id) throw checks.fail("the state of another account");
  const created = answer.created_timestamp;
  if (typeof created !== "string" || !CONSENSUS.test(created))
    throw checks.fail("an account without its creation time");
  return created;
}

/**
 * The token transfers of the account `id`, added to `totals`; whether the mirror node's pages
 * ended within `budget`, and the pages it took.
 */
async function readAccount(
  id: string,
  endpoint: string,
  read: TokenRead,
  add: (transfer: TokenTransfer) => void,
  budget: number,
): Promise<{ readonly complete: boolean; readonly pages: number }> {
  const { facts, checks } = read;
  let after = `gte:${await createdAt(id, endpoint, read)}`;
  for (let pages = 1; pages <= budget; pages += 1) {
    const answer = checks.record(
      await read.paced(() =>
        fetchTokenJson(
          `${endpoint}/api/v1/transactions?account.id=${id}&order=asc&limit=${PAGE_SIZE}&timestamp=${after}`,
          read,
        ),
      ),
      "a malformed history page",
    );
    const items = answer.transactions;
    if (!Array.isArray(items) || items.length > PAGE_SIZE)
      throw checks.fail("a malformed history page");
    for (const value of items as unknown[]) {
      const item = checks.record(value, "a malformed transaction");
      const time = item.consensus_timestamp;
      if (typeof time !== "string" || !CONSENSUS.test(time)) throw checks.fail("an invalid time");
      // A failed transaction moved nothing; a missing result or a successful one's missing list is
      // no evidence of that, while an empty list is (AUD-042-FUN008).
      if (typeof item.result !== "string") throw checks.fail("a transaction without its result");
      if (item.result !== SUCCESS) continue;
      if (!Array.isArray(item.token_transfers))
        throw checks.fail("a transaction without its token transfers");
      let change = 0n;
      for (const entry of item.token_transfers as unknown[]) {
        const transfer = checks.record(entry, "a malformed token transfer");
        if (transfer.token_id !== facts.id || transfer.account !== id) continue;
        const amount = transfer.amount;
        if (typeof amount !== "number" || !Number.isSafeInteger(amount))
          throw checks.fail("a token transfer amount");
        change += BigInt(amount);
      }
      if (change !== 0n)
        add({
          // The consensus timestamp names the transaction on the network, so that a transaction
          // between two accounts of one key counts once in the key's history.
          transaction: time,
          // A transaction's movements of the token at the account are summed into one, apart from
          // its movements at the key's other accounts.
          event: `${id}@${time}`,
          time: consensusDate(time),
          received: change > 0n ? change : 0n,
          sent: change < 0n ? -change : 0n,
        });
    }
    const next = checks.record(answer.links, "a page without its links").next;
    if (next === null) return { complete: true, pages };
    const match = typeof next === "string" ? NEXT_TIMESTAMP.exec(next) : null;
    if (match === null) throw checks.fail("a malformed history cursor");
    const following = `gt:${match[1]}`;
    if (following === after) throw checks.fail("a repeated history cursor");
    after = following;
  }
  return { complete: false, pages: budget };
}

/** The history of the accounts that the canonical `address` names, of the row's token. */
async function readHistory(address: string, read: TokenRead): Promise<RecoveryHistory> {
  const { checks, history, totals } = startHistory(read);
  const { signal } = read;
  const mirror: MirrorRead = { endpoint: history.endpoint, checks, signal };
  const named = await hederaMirrorAccounts(address, mirror);
  const accounts = named.filter(({ deleted }) => !deleted).map(({ id }) => id);
  // A deleted account's past is not read, so a history that names one is not whole.
  const deleted = named.filter((account) => account.deleted).map(({ id }) => id);
  let budget = MAX_PAGES;
  let complete = deleted.length === 0;
  for (const id of accounts) {
    if (budget === 0) {
      complete = false;
      break;
    }
    const account = await readAccount(
      id,
      history.endpoint,
      read,
      (transfer) => totals.add(transfer),
      budget,
    );
    budget -= account.pages;
    complete &&= account.complete;
  }
  const result = totals.result(
    history.operator,
    complete,
    deleted.length === 0
      ? pageLimitNote(totals.count, MAX_PAGES)
      : `The value also names deleted accounts (${deleted.join(", ")}); their history is not read.`,
    `Accounts read: ${accounts.length === 0 ? "none on the network" : accounts.join(", ")}.`,
  );
  return { ...result, accountIds: accounts };
}

/** The mirror node's token history reader (api "hedera-hts"). */
export const HEDERA_HTS_TOKEN_HISTORY: TokenHistoryProvider = { read: readHistory };
