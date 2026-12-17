// An ERC-20 token's history at an address from a Blockscout API v2 root (OP Mainnet's explorer,
// Base, Polygon, Injective): the address's ERC-20 transfers filtered to the token contract
// (/addresses/{address}/token-transfers?type=ERC-20&token=…), newest first, 50 a page, followed by
// the page's cursor. Each transfer is one log of its transaction, counted once by both. An
// Injective account (inj1…) is read by its EVM address, the same 20 bytes.
import { isoTime } from "@ckd/core/iso-time.js";
import { bech32 } from "@scure/base";
import { bytesToHex } from "@ckd/core/crypto.js";
import type { RecoveryHistory } from "../../types.js";
import { fetchTokenJson } from "../token-fetch.js";
import type { TokenHistoryProvider, TokenRead } from "../token-service.js";
import { pageLimitNote, startHistory, TOKEN_HISTORY_MAX_PAGES } from "./transfer-totals.js";

/** The most transfers a Blockscout page holds. */
const PAGE_SIZE = 50;
const HASH = /^0x[0-9a-f]{64}$/iu;
const ADDRESS = /^0x[0-9a-f]{40}$/iu;
/** Blockscout's transfer times: ISO 8601 in UTC with up to microseconds. */
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/u;

/** The EVM address of a canonical account: itself where it is one, else its bech32 bytes. */
function evmAddressOf(address: string, read: TokenRead): string {
  if (ADDRESS.test(address)) return address.toLowerCase();
  try {
    const bytes = bech32.fromWords(bech32.decode(address as `${string}1${string}`).words);
    if (bytes.length === 20) return `0x${bytesToHex(bytes)}`;
  } catch {
    // Refused below.
  }
  throw read.checks.fail("an address it cannot read");
}

/** The address of a Blockscout address object, in lower case; refused when it has none. */
function hashOf(value: unknown, read: TokenRead): string {
  const hash = read.checks.record(value, "a transfer without its addresses").hash;
  if (typeof hash !== "string" || !ADDRESS.test(hash))
    throw read.checks.fail("a transfer without its addresses");
  return hash.toLowerCase();
}

/** The query of the page after one whose cursor is `value`, or null at the last page. */
function nextQuery(value: unknown, contract: string, read: TokenRead): string | null {
  if (value === null) return null;
  const params = read.checks.record(value, "a malformed history cursor");
  const search = new URLSearchParams();
  for (const [key, entry] of Object.entries(params).sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (key === "token") {
      if (typeof entry !== "string" || entry.toLowerCase() !== contract)
        throw read.checks.fail("a cursor of another token");
      search.set(key, entry);
    } else if (["block_number", "index", "items_count"].includes(key))
      search.set(key, read.checks.integer(entry, "a malformed history cursor"));
    else throw read.checks.fail("an unexpected history cursor");
  }
  if (search.size === 0) throw read.checks.fail("an empty history cursor");
  return search.toString();
}

/** The history of the canonical `address` of the row's token. */
async function readHistory(address: string, read: TokenRead): Promise<RecoveryHistory> {
  const { facts, checks, history, totals } = startHistory(read);
  const target = evmAddressOf(address, read);
  const contract = facts.id.toLowerCase();
  const base = `${history.endpoint}/addresses/${target}/token-transfers?type=ERC-20&token=${facts.id}`;
  const seen = new Set<string>();
  const cursors = new Set<string>();
  let query: string | null = "";
  for (let number = 0; number < TOKEN_HISTORY_MAX_PAGES && query !== null; number += 1) {
    const url = query === "" ? base : `${base}&${query}`;
    const answer = checks.record(
      await read.paced(() => fetchTokenJson(url, read)),
      "a malformed history page",
    );
    if (!Array.isArray(answer.items) || answer.items.length > PAGE_SIZE)
      throw checks.fail("a malformed history page");
    for (const value of answer.items as unknown[]) {
      const item = checks.record(value, "a malformed transfer");
      const token = checks.record(item.token, "a transfer without its token");
      const tokenAddress = token.address_hash ?? token.address;
      if (typeof tokenAddress !== "string" || tokenAddress.toLowerCase() !== contract)
        throw checks.fail("a transfer of another token");
      const total = checks.record(item.total, "a transfer without its amount");
      if (total.decimals !== String(facts.decimals))
        throw checks.fail("other decimals than the token's");
      const hash = item.transaction_hash;
      if (typeof hash !== "string" || !HASH.test(hash))
        throw checks.fail("a transfer without a hash");
      const id = `${hash.toLowerCase()}:${checks.integer(item.log_index, "a transfer without its log")}`;
      if (seen.has(id)) throw checks.fail("a repeated transfer");
      seen.add(id);
      const from = item.from === null ? null : hashOf(item.from, read);
      const to = item.to === null ? null : hashOf(item.to, read);
      if (from !== target && to !== target) throw checks.fail("a transfer of another address");
      // Blockscout's own form, and a day and an hour that exist (review R4-SEC-07).
      const time = TIMESTAMP.test(String(item.timestamp)) ? isoTime(item.timestamp) : null;
      if (time === null) throw checks.fail("an invalid transfer time");
      const amount = BigInt(checks.integer(total.value, "a transfer amount"));
      totals.add({
        transaction: hash.toLowerCase(),
        event: id,
        time: time.toISOString(),
        received: to === target ? amount : 0n,
        sent: from === target ? amount : 0n,
      });
    }
    query = nextQuery(answer.next_page_params, contract, read);
    if (query !== null) {
      if (cursors.has(query)) throw checks.fail("a repeated history cursor");
      cursors.add(query);
    }
  }
  return totals.result(`${history.operator} API`, query === null, pageLimitNote(totals.count));
}

/** Blockscout's token history reader (api "blockscout"). */
export const BLOCKSCOUT_TOKEN_HISTORY: TokenHistoryProvider = { read: readHistory };
