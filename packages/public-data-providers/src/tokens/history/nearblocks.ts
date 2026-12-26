// A NEP-141 token's history at a NEAR account from NearBlocks' API v3: the account's fungible token
// events of the token contract (/v3/accounts/{account}/ft-txns), newest first, 100 a page,
// followed by the page's cursor, at a slow pace, since NearBlocks serves clients without a key at
// a few requests a minute and asks for its attribution, which the history's source carries. Each
// event is the account's signed change of balance. A page that names a cursor is followed by it,
// however short; one shorter than 100 without a cursor is the last.
import type { RecoveryHistory } from "../../types.js";
import { fetchTokenJson } from "../token-fetch.js";
import type { TokenHistoryProvider, TokenRead } from "../token-service.js";
import { pageLimitNote, startHistory, pageEntries } from "./transfer-totals.js";

const PAGE_SIZE = 100;
/** Fewer pages than other histories: each waits NearBlocks' pace. */
const MAX_PAGES = 5;
/** A NearBlocks page cursor: base64 text, bounded. */
const CURSOR = /^[A-Za-z0-9+/=_-]{1,512}$/u;
const SIGNED = /^-?(?:0|[1-9][0-9]{0,77})$/u;
/** NearBlocks' event times: nanoseconds since the Unix epoch, as decimal text. */
const NANOSECONDS = /^[0-9]{1,20}$/u;
const NANOSECONDS_PER_MILLISECOND = 1_000_000n;
/** The attribution NearBlocks asks of a public use of its API. */
const ATTRIBUTION = "Powered by NearBlocks.io APIs";

/** The history of the implicit account `address` of the row's token. */
async function readHistory(address: string, read: TokenRead): Promise<RecoveryHistory> {
  const { facts, checks, history, totals } = startHistory(read);
  const base = `${history.endpoint}/v3/accounts/${address}/ft-txns?contract=${facts.id}&limit=${PAGE_SIZE}`;
  const seen = new Set<string>();
  let cursor: string | null = "";
  for (let number = 0; number < MAX_PAGES && cursor !== null; number += 1) {
    const url: string = cursor === "" ? base : `${base}&next=${encodeURIComponent(cursor)}`;
    const answer = checks.record(
      await read.paced(() => fetchTokenJson(url, read)),
      "a malformed history page",
    );
    const items = pageEntries(read, answer.data, PAGE_SIZE);
    for (const item of items) {
      if (item.affected_account_id !== address) throw checks.fail("an event of another account");
      if (item.contract_account_id !== facts.id) throw checks.fail("an event of another token");
      if (checks.record(item.meta, "an event without its token").decimals !== facts.decimals)
        throw checks.fail("other decimals than the token's");
      const { receipt_id: receipt, transaction_hash: hash, delta_amount: delta } = item;
      if (typeof receipt !== "string" || typeof hash !== "string" || hash.length > 64)
        throw checks.fail("an event without its transaction");
      const id = `${receipt}:${checks.integer(item.event_index, "an event without its index")}`;
      if (seen.has(id)) throw checks.fail("a repeated event");
      seen.add(id);
      if (typeof delta !== "string" || !SIGNED.test(delta)) throw checks.fail("an event amount");
      const time = item.block_timestamp;
      if (typeof time !== "string" || !NANOSECONDS.test(time))
        throw checks.fail("an invalid transfer time");
      const change = BigInt(delta);
      totals.add({
        transaction: hash,
        event: id,
        time: new Date(Number(BigInt(time) / NANOSECONDS_PER_MILLISECOND)).toISOString(),
        received: change > 0n ? change : 0n,
        sent: change < 0n ? -change : 0n,
      });
    }
    const next =
      answer.meta === undefined
        ? undefined
        : checks.record(answer.meta, "a malformed page").next_page;
    if (next === undefined || next === null) {
      // A full page without a cursor cannot be read as the end, so the history stays partial.
      if (items.length === PAGE_SIZE) break;
      cursor = null;
    } else if (typeof next !== "string" || !CURSOR.test(next) || next === cursor)
      throw checks.fail("a malformed history cursor");
    else cursor = next;
  }
  return totals.result(ATTRIBUTION, cursor === null, pageLimitNote(totals.count, MAX_PAGES));
}

/** NearBlocks' token history reader (api "nearblocks"). */
export const NEARBLOCKS_TOKEN_HISTORY: TokenHistoryProvider = { read: readHistory };
