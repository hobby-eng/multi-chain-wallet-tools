// An ERC-20 token's history at an address from Routescan's Etherscan-compatible API (Ethereum and
// Avalanche C-Chain): the account's token transfers of the token contract (module=account,
// action=tokentx), oldest first, 100 a page, so that a transfer confirmed while the pages are read
// lands after them. Routescan serves clients without a key at 2 requests a second and asks for its
// attribution, which the history's source carries. A rate-limit answer is asked again once after
// one more pace.
import type { RecoveryHistory } from "../../types.js";
import { fetchTokenJson } from "../token-fetch.js";
import type { TokenHistoryProvider, TokenRead } from "../token-service.js";
import {
  isoSeconds,
  PageEvents,
  pageLimitNote,
  startHistory,
  TOKEN_HISTORY_MAX_PAGES,
} from "./transfer-totals.js";

/** Transfers a page holds; a shorter page is the last. */
const PAGE_SIZE = 100;
/** Routescan's answer of an account without transfers of the token. */
const NO_TRANSFERS = "No transactions found";
/** The attribution Routescan asks of a public use of its API. */
const ATTRIBUTION = "Powered by Routescan.io APIs";
const HASH = /^0x[0-9a-f]{64}$/iu;
const ADDRESS = /^0x[0-9a-f]{40}$/iu;

/** One page's transfers, asked again once after a pace when Routescan answers its rate limit. */
async function page(url: string, read: TokenRead): Promise<unknown[]> {
  for (let attempt = 0; ; attempt += 1) {
    const answer = read.checks.record(
      await read.paced(() => fetchTokenJson(url, read)),
      "a malformed history page",
    );
    if (answer.status === "1" && Array.isArray(answer.result)) return answer.result as unknown[];
    // The answer of no transfers holds none: one that lists some is no such answer.
    if (
      answer.status === "0" &&
      answer.message === NO_TRANSFERS &&
      Array.isArray(answer.result) &&
      answer.result.length === 0
    )
      return [];
    const limited =
      typeof answer.result === "string" && answer.result.toLowerCase().includes("rate limit");
    if (!limited || attempt > 0) throw read.checks.fail("an error instead of a history page");
    await read.rest();
  }
}

/** The history of `address` (checksummed 0x) of the row's token. */
async function readHistory(address: string, read: TokenRead): Promise<RecoveryHistory> {
  const { facts, checks, history, totals } = startHistory(read);
  const target = address.toLowerCase();
  const contract = facts.id.toLowerCase();
  let complete = false;
  for (let number = 1; number <= TOKEN_HISTORY_MAX_PAGES && !complete; number += 1) {
    const items = await page(
      `${history.endpoint}?module=account&action=tokentx&contractaddress=${contract}&address=${target}&page=${number}&offset=${PAGE_SIZE}&sort=asc`,
      read,
    );
    if (items.length > PAGE_SIZE) throw checks.fail("an oversized history page");
    const events = new PageEvents();
    for (const value of items) {
      const item = checks.record(value, "a malformed transfer");
      const { from, to, hash } = item;
      if (
        typeof item.contractAddress !== "string" ||
        item.contractAddress.toLowerCase() !== contract
      )
        throw checks.fail("a transfer of another token");
      if (item.tokenDecimal !== String(facts.decimals))
        throw checks.fail("other decimals than the token's");
      if (
        typeof from !== "string" ||
        typeof to !== "string" ||
        !ADDRESS.test(from) ||
        !ADDRESS.test(to)
      )
        throw checks.fail("a transfer without its addresses");
      if (typeof hash !== "string" || !HASH.test(hash))
        throw checks.fail("a transfer without a hash");
      const toAddress = to.toLowerCase() === target;
      const fromAddress = from.toLowerCase() === target;
      if (!toAddress && !fromAddress) throw checks.fail("a transfer of another address");
      const amount = BigInt(checks.integer(item.value, "a transfer amount"));
      // Routescan gives no log index (PageEvents).
      totals.add({
        transaction: hash.toLowerCase(),
        event: events.next(
          `${hash.toLowerCase()}:${from.toLowerCase()}:${to.toLowerCase()}:${amount}`,
        ),
        time: isoSeconds(read, Number(checks.integer(item.timeStamp, "a transfer time"))),
        received: toAddress ? amount : 0n,
        sent: fromAddress ? amount : 0n,
      });
    }
    complete = items.length < PAGE_SIZE;
  }
  return totals.result(ATTRIBUTION, complete, pageLimitNote(totals.count));
}

/** Routescan's token history reader (api "routescan"). */
export const ROUTESCAN_TOKEN_HISTORY: TokenHistoryProvider = { read: readHistory };
