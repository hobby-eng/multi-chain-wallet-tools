// A TRC-20 token's history at a Tron address from TronGrid: the account's confirmed TRC-20
// transactions of the token contract (/v1/accounts/{T…}/transactions/trc20), 200 a page, oldest
// first, followed by the page's fingerprint. Only "Transfer" events move the token; an approval
// moves nothing and is passed over.
import type { RecoveryHistory } from "../../types.js";
import { fetchTokenJson } from "../token-fetch.js";
import type { TokenHistoryProvider, TokenRead } from "../token-service.js";
import {
  PageEvents,
  pageLimitNote,
  startHistory,
  TOKEN_HISTORY_MAX_PAGES,
  pageEntries,
} from "./transfer-totals.js";

const PAGE_SIZE = 200;
const TRANSACTION_ID = /^[0-9a-f]{64}$/iu;
/** A TronGrid page cursor: base58 text, bounded. */
const FINGERPRINT = /^[1-9A-HJ-NP-Za-km-z]{1,1024}$/u;
const TRANSFER = "Transfer";
/** The other event TronGrid lists for a TRC-20 contract, which moves no token. */
const APPROVAL = "Approval";

/** The history of the T… `address` of the row's token. */
async function readHistory(address: string, read: TokenRead): Promise<RecoveryHistory> {
  const { facts, checks, history, totals } = startHistory(read);
  const base = `${history.endpoint}/v1/accounts/${address}/transactions/trc20?contract_address=${facts.id}&limit=${PAGE_SIZE}&only_confirmed=true&order_by=block_timestamp,asc`;
  const fingerprints = new Set<string>();
  let fingerprint: string | null = "";
  for (let number = 0; number < TOKEN_HISTORY_MAX_PAGES && fingerprint !== null; number += 1) {
    const url: string = fingerprint === "" ? base : `${base}&fingerprint=${fingerprint}`;
    const answer = checks.record(
      await read.paced(() => fetchTokenJson(url, read)),
      "a malformed history page",
    );
    if (answer.success !== true) throw checks.fail("an error instead of a history page");
    const items = pageEntries(read, answer.data, PAGE_SIZE);
    const events = new PageEvents();
    for (const item of items) {
      const info = checks.record(item.token_info, "a transfer without its token");
      if (info.address !== facts.id) throw checks.fail("a transfer of another token");
      if (info.decimals !== facts.decimals) throw checks.fail("other decimals than the token's");
      if (item.type === APPROVAL) continue;
      if (item.type !== TRANSFER) throw checks.fail("an unknown event");
      const { from, to, transaction_id: id } = item;
      if (typeof id !== "string" || !TRANSACTION_ID.test(id))
        throw checks.fail("a transfer without a hash");
      if (from !== address && to !== address) throw checks.fail("a transfer of another address");
      const amount = BigInt(checks.integer(item.value, "a transfer amount"));
      const time = new Date(Number(checks.integer(item.block_timestamp, "a transfer time")));
      if (Number.isNaN(time.getTime())) throw checks.fail("an invalid transfer time");
      // TronGrid gives no event index (PageEvents).
      totals.add({
        transaction: id.toLowerCase(),
        event: events.next(`${id.toLowerCase()}:${String(from)}:${String(to)}:${amount}`),
        time: time.toISOString(),
        received: to === address ? amount : 0n,
        sent: from === address ? amount : 0n,
      });
    }
    const next = checks.record(answer.meta, "a page without its cursor").fingerprint;
    if (next === undefined) fingerprint = null;
    else if (typeof next !== "string" || !FINGERPRINT.test(next) || fingerprints.has(next))
      throw checks.fail("a malformed history cursor");
    else {
      fingerprints.add(next);
      fingerprint = next;
    }
  }
  return totals.result(history.operator, fingerprint === null, pageLimitNote(totals.count));
}

/** TronGrid's TRC-20 history reader (api "trongrid-trc20"). */
export const TRONGRID_TRC20_TOKEN_HISTORY: TokenHistoryProvider = { read: readHistory };
