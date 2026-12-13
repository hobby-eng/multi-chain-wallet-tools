// A jetton's history at a TON owner from TON Center's API v3: the owner's jetton transfers of the
// jetton master (/api/v3/jetton/transfers), newest first, 100 a page by offset, at the endpoint's
// pace. A transfer confirmed while the pages are read pushes the older ones on, so a transfer seen
// twice is counted once; none is skipped. An aborted transaction moved nothing. Mints and burns are
// not transfers and are not read.
import { tonAccountId } from "@ckd/coins/ton/address.js";
import { bytesToHex } from "@ckd/core/crypto.js";
import type { RecoveryHistory } from "../../types.js";
import { fetchTokenJson } from "../token-fetch.js";
import type { TokenHistoryProvider, TokenRead } from "../token-service.js";
import {
  isoSeconds,
  pageLimitNote,
  startHistory,
  TOKEN_HISTORY_MAX_PAGES,
} from "./transfer-totals.js";

const PAGE_SIZE = 100;
/** A transaction hash as TON Center writes it: base64 of 32 bytes. */
const HASH = /^[A-Za-z0-9+/]{43}=$/u;

/** The hex account id of a TON address in any form, or null. */
function accountHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = tonAccountId(value);
  return id === null ? null : bytesToHex(id);
}

/** The history of the owner `address` of the row's jetton. */
async function readHistory(address: string, read: TokenRead): Promise<RecoveryHistory> {
  const { facts, checks, history, totals } = startHistory(read);
  const owner = accountHex(address);
  const master = accountHex(facts.id);
  const seen = new Set<string>();
  let complete = false;
  for (let number = 0; number < TOKEN_HISTORY_MAX_PAGES && !complete; number += 1) {
    const url = `${history.endpoint}/api/v3/jetton/transfers?owner_address=${encodeURIComponent(address)}&jetton_master=${encodeURIComponent(facts.id)}&limit=${PAGE_SIZE}&offset=${number * PAGE_SIZE}&sort=desc`;
    const answer = checks.record(
      await read.paced(() => fetchTokenJson(url, read)),
      "a malformed history page",
    );
    const items = answer.jetton_transfers;
    if (!Array.isArray(items) || items.length > PAGE_SIZE)
      throw checks.fail("an error instead of a history page");
    for (const value of items as unknown[]) {
      const item = checks.record(value, "a malformed transfer");
      if (accountHex(item.jetton_master) !== master)
        throw checks.fail("a transfer of another jetton");
      const hash = item.transaction_hash;
      if (typeof hash !== "string" || !HASH.test(hash))
        throw checks.fail("a transfer without a hash");
      const id = `${hash}:${checks.integer(item.transaction_lt, "a transfer without its time")}`;
      if (seen.has(id)) continue;
      seen.add(id);
      if (typeof item.transaction_aborted !== "boolean")
        throw checks.fail("a transfer without its outcome");
      const from = accountHex(item.source);
      const to = accountHex(item.destination);
      if (from !== owner && to !== owner) throw checks.fail("a transfer of another owner");
      const time = isoSeconds(
        read,
        Number(checks.integer(item.transaction_now, "a transfer time")),
      );
      if (item.transaction_aborted) continue;
      const amount = BigInt(checks.integer(item.amount, "a transfer amount"));
      totals.add({
        transaction: id,
        time,
        received: to === owner ? amount : 0n,
        sent: from === owner ? amount : 0n,
      });
    }
    complete = items.length < PAGE_SIZE;
  }
  return totals.result(history.operator, complete, pageLimitNote(totals.count));
}

/** TON Center's jetton history reader (api "toncenter-jetton"). */
export const TONCENTER_JETTON_TOKEN_HISTORY: TokenHistoryProvider = { read: readHistory };
