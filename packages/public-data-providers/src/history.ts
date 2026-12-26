import { isoTime } from "@ckd/core/iso-time.js";
import {
  emptyRecoveryHistory,
  fitsLifetimeTotals,
  RECOVERY_HISTORY_DATE_FIELDS,
} from "@ckd/network-boundary/recovery-history.js";
import { decimal, fetchJson, record, unsignedInteger } from "./http.js";
import type { RecoveryHistory } from "./types.js";
import { defined } from "@ckd/core/defined.js";

export const HISTORY_MAX_PAGES = 20;
const HISTORY_TIMEOUT_MS = 15_000;

// A bounded history is reported as partial and date coverage is cleared; a
// truncated page must never masquerade as a complete lifetime history.
export const emptyPublicHistory = emptyRecoveryHistory;

function array(value: unknown, limit: number): unknown[] {
  if (!Array.isArray(value) || value.length > limit) throw new Error("Malformed history page.");
  return value;
}
/** An explorer's date, read whole as ISO 8601 (AUD-037-FUN002, the Scanner's variant). */
function timestamp(value: unknown): string {
  const time = isoTime(value);
  if (time === null) throw new Error("Invalid history timestamp.");
  return time.toISOString();
}
function hash(value: unknown, ethereum = false): string {
  if (
    typeof value !== "string" ||
    !(ethereum ? /^0x[0-9a-f]{64}$/iu : /^[0-9a-f]{64}$/iu).test(value)
  )
    throw new Error("Invalid history transaction hash.");
  return value.toLowerCase();
}
function activity(h: RecoveryHistory, date: string, received: bigint, spent: bigint): void {
  const range = (
    first: "firstSeen" | "firstReceived" | "firstSpent",
    last: "lastSeen" | "lastReceived" | "lastSpent",
  ): void => {
    if (h[first] === null || date < defined(h[first])) h[first] = date;
    if (h[last] === null || date > defined(h[last])) h[last] = date;
  };
  range("firstSeen", "lastSeen");
  if (received > 0n) range("firstReceived", "lastReceived");
  if (spent > 0n) range("firstSpent", "lastSpent");
}
function clearDates(h: RecoveryHistory): void {
  for (const key of RECOVERY_HISTORY_DATE_FIELDS) h[key] = null;
}
function btcStats(value: unknown, address: string) {
  const info = record(value, "Bitcoin history");
  if (info.address !== address) throw new Error("Bitcoin history address mismatch.");
  const chain = record(info.chain_stats, "Bitcoin chain stats");
  const mempool = record(info.mempool_stats, "Bitcoin mempool stats");
  const received = decimal(chain.funded_txo_sum, "received");
  const spent = decimal(chain.spent_txo_sum, "spent");
  // Only what was received can be spent: a summary that says otherwise lacks funding outputs, and
  // the next endpoint answers instead.
  if (BigInt(spent) > BigInt(received))
    throw new Error("Bitcoin history spends more than the address received.");
  return {
    received,
    spent,
    count: unsignedInteger(chain.tx_count, "transaction count"),
    pending: unsignedInteger(mempool.tx_count, "pending transaction count"),
  };
}

export async function bitcoinAddressHistory(
  address: string,
  endpoints: ReadonlyArray<{ label: string; url: string }>,
  signal?: AbortSignal,
): Promise<RecoveryHistory> {
  for (const endpoint of endpoints) {
    signal?.throwIfAborted();
    try {
      const url = `${endpoint.url}/address/${address}`;
      const stats = btcStats(await fetchJson(url, signal, {}, HISTORY_TIMEOUT_MS), address);
      const h = emptyRecoveryHistory("BTC", "satoshis", 8);
      h.source = endpoint.label;
      h.scope = "Confirmed address transactions";
      h.note =
        "Dates are confirmation block times in UTC. Sent counts consumed address outputs, including change and fees; it is not the net amount paid to other people. Pending transactions are excluded from lifetime totals and dates.";
      h.totalReceivedAtomic = stats.received;
      h.totalSentAtomic = stats.spent;
      h.transactionCount = stats.count;
      let cursor = "";
      let received = 0n,
        spent = 0n;
      const seen = new Set<string>();
      let complete = stats.count === 0;
      for (let page = 0; !complete && page < HISTORY_MAX_PAGES; page += 1) {
        signal?.throwIfAborted();
        const items = array(
          await fetchJson(
            `${url}/txs/chain${cursor ? `/${cursor}` : ""}`,
            signal,
            {},
            HISTORY_TIMEOUT_MS,
          ),
          25,
        );
        if (items.length === 0) break;
        for (const item of items) {
          const tx = record(item, "Bitcoin transaction");
          const id = hash(tx.txid);
          if (seen.has(id)) throw new Error("Repeated Bitcoin history transaction.");
          seen.add(id);
          cursor = id;
          const status = record(tx.status, "Bitcoin confirmation");
          if (status.confirmed !== true)
            throw new Error("Unconfirmed transaction in confirmed history.");
          const date = new Date(
            unsignedInteger(status.block_time, "block time") * 1000,
          ).toISOString();
          let incoming = 0n,
            outgoing = 0n;
          for (const output of array(tx.vout, 100_000)) {
            const vout = record(output, "Bitcoin output");
            if (vout.scriptpubkey_address === address)
              incoming += BigInt(decimal(vout.value, "output value"));
          }
          for (const input of array(tx.vin, 100_000)) {
            const vin = record(input, "Bitcoin input");
            if (vin.is_coinbase === true) continue;
            const previous = record(vin.prevout, "Bitcoin previous output");
            if (previous.scriptpubkey_address === address)
              outgoing += BigInt(decimal(previous.value, "input value"));
          }
          const relevant =
            array(tx.vout, 100_000).some(
              (output) => record(output, "output").scriptpubkey_address === address,
            ) ||
            array(tx.vin, 100_000).some((input) => {
              const vin = record(input, "input");
              return (
                vin.prevout != null &&
                record(vin.prevout, "previous output").scriptpubkey_address === address
              );
            });
          if (!relevant) throw new Error("Unrelated Bitcoin history transaction.");
          received += incoming;
          spent += outgoing;
          activity(h, date, incoming, outgoing);
        }
        if (seen.size > stats.count) throw new Error("Bitcoin history changed during pagination.");
        complete = seen.size === stats.count;
        if (items.length < 25 && !complete) throw new Error("Incomplete Bitcoin history page.");
      }
      const after = btcStats(await fetchJson(url, signal, {}, HISTORY_TIMEOUT_MS), address);
      if (
        after.count !== stats.count ||
        after.received !== stats.received ||
        after.spent !== stats.spent
      )
        throw new Error("Bitcoin history changed during lookup.");
      // The transactions read bound the summary's totals even when they are not all of them
      // (AUD-042-FUN009); a contradiction lets the next endpoint answer.
      const lifetime = { received: BigInt(stats.received), sent: BigInt(stats.spent) };
      if (!fitsLifetimeTotals({ received, sent: spent }, lifetime, complete))
        throw new Error("Bitcoin history totals mismatch.");
      // The confirmed totals are proven unchanged; the pending count, outside them, is the later
      // summary's (AUD-042-FUN015).
      h.pendingTransactionCount = after.pending;
      h.status = complete ? "complete" : "partial";
      if (!complete) {
        clearDates(h);
        h.note += ` Date coverage incomplete: read ${seen.size}/${stats.count} transactions (limit ${HISTORY_MAX_PAGES * 25}). Lifetime totals still come from the full address summary.`;
      }
      return h;
    } catch (cause) {
      signal?.throwIfAborted();
      if (endpoint === endpoints.at(-1)) throw cause;
    }
  }
  throw new Error("No Bitcoin history provider.");
}

function evmAddress(value: unknown): string | null {
  if (value === null) return null;
  const address = record(value, "EVM address").hash;
  // Deliberate copy of the EVM address shape (@ckd/core/eip55.ts): importing that module here would
  // put Ethereum text into Dash Community builds. A provider's "0X" prefix is read too; the 0x form
  // is what this module returns.
  if (typeof address !== "string" || !/^0x[0-9a-f]{40}$/iu.test(address))
    throw new Error("Invalid EVM history address.");
  return address.toLowerCase();
}
async function evmPages(
  url: string,
  signal: AbortSignal | undefined,
  consume: (item: Record<string, unknown>) => void,
): Promise<boolean> {
  let query = "";
  const cursors = new Set<string>();
  for (let page = 0; page < HISTORY_MAX_PAGES; page += 1) {
    signal?.throwIfAborted();
    const response = record(
      await fetchJson(url + query, signal, {}, HISTORY_TIMEOUT_MS),
      "EVM history page",
    );
    const items = array(response.items, 50);
    for (const item of items) consume(record(item, "EVM history item"));
    if (response.next_page_params === null) return true;
    const params = record(response.next_page_params, "EVM history pagination");
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    )) {
      if (["block_number", "index", "items_count", "transaction_index"].includes(key))
        search.set(key, String(unsignedInteger(value, "history cursor")));
      else if (key === "value" || key === "fee")
        search.set(key, decimal(value, "history cursor amount"));
      else if (key === "hash") search.set(key, hash(value, true));
      else if (key === "inserted_at") {
        if (
          typeof value !== "string" ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/u.test(value)
        )
          throw new Error("Invalid EVM history cursor timestamp.");
        timestamp(value);
        search.set(key, value);
      } else throw new Error("Unexpected EVM history cursor.");
    }
    query = `?${search.toString()}`;
    if (items.length === 0 || search.size === 0 || cursors.has(query))
      throw new Error("Repeated EVM history cursor.");
    cursors.add(query);
  }
  return false;
}

/**
 * The history of `address` in the native asset `unit` of an EVM network, from the Blockscout API v2
 * root (`endpoint`) that the network's row of the EVM network table names.
 */
export async function evmAddressHistory(
  address: string,
  endpoint: string,
  unit: { readonly asset: string; readonly atomicUnit: string; readonly decimals: number },
  signal?: AbortSignal,
): Promise<RecoveryHistory> {
  const url = `${endpoint}/addresses/${address.toLowerCase()}`;
  const target = address.toLowerCase();
  const h = emptyRecoveryHistory(unit.asset, unit.atomicUnit, unit.decimals);
  h.source = "Blockscout";
  h.scope = `Confirmed native ${unit.asset} transactions and internal value transfers`;
  h.note =
    "Dates are block times in UTC. Failed transfers add no received/sent value, but sender gas fees are counted. Self-transfers appear in both totals. Tokens, validator withdrawals and mining rewards are outside this history scope; this is not a full balance reconciliation.";
  let received = 0n,
    sent = 0n,
    fees = 0n;
  let feesKnown = true;
  // The status of each transaction of the address's own list, the only status the provider gives.
  const statuses = new Map<string, "ok" | "error">(),
    transactions = new Set<string>(),
    traceIds = new Set<string>(),
    unsettled = new Set<string>();
  // Where the provider placed each transaction. One that its two lists, or two internal records,
  // put in different blocks or at different times was read across a reorganization or from a stale
  // index, so the history has no totals.
  const places = new Map<string, string>();
  const place = (id: string, block: number, date: string): void => {
    const found = `${block} ${date}`;
    if ((places.get(id) ?? found) !== found)
      throw new Error("EVM history places one transaction in two blocks.");
    places.set(id, found);
  };
  const parties = (tx: Record<string, unknown>, label: string) => {
    const from = evmAddress(tx.from),
      to = evmAddress(tx.to ?? tx.created_contract ?? null);
    if (from !== target && to !== target) throw new Error(`Unrelated EVM ${label}.`);
    return { from, to };
  };
  const normalComplete = await evmPages(`${url}/transactions`, signal, (tx) => {
    if (tx.block_number === null) return;
    const block = unsignedInteger(tx.block_number, "EVM block number");
    const id = hash(tx.hash, true);
    if (statuses.has(id)) throw new Error("Repeated EVM transaction.");
    transactions.add(id);
    const date = timestamp(tx.timestamp);
    place(id, block, date);
    const { from, to } = parties(tx, "transaction");
    if (tx.status !== "ok" && tx.status !== "error")
      throw new Error("Unknown EVM transaction status.");
    statuses.set(id, tx.status);
    const value = BigInt(decimal(tx.value, "EVM value"));
    const incoming = tx.status === "ok" && to === target ? value : 0n;
    const outgoing = tx.status === "ok" && from === target ? value : 0n;
    let fee = 0n;
    if (from === target) {
      const data = record(tx.fee, "EVM transaction fee");
      if (data.type === "actual") fee = BigInt(decimal(data.value, "EVM gas fee"));
      else feesKnown = false;
    }
    received += incoming;
    sent += outgoing;
    fees += fee;
    activity(h, date, incoming, outgoing + fee);
  });
  const internalComplete = await evmPages(`${url}/internal-transactions`, signal, (tx) => {
    const id = hash(tx.transaction_hash, true);
    const index = unsignedInteger(tx.index, "EVM internal index");
    const traceId = `${id}:${index}`;
    if (traceIds.has(traceId)) throw new Error("Repeated EVM internal transaction.");
    traceIds.add(traceId);
    const date = timestamp(tx.timestamp);
    place(id, unsignedInteger(tx.block_number, "EVM internal block number"), date);
    const { from, to } = parties(tx, "internal transaction");
    if (typeof tx.success !== "boolean") throw new Error("Unknown EVM internal status.");
    if (index === 0 && statuses.has(id) && tx.type !== "selfdestruct") return;
    if (tx.success !== true || tx.error != null) return;
    if (!["call", "create", "create2", "selfdestruct", "suicide"].includes(String(tx.type))) {
      if (["delegatecall", "staticcall", "callcode"].includes(String(tx.type))) return;
      throw new Error("Unknown EVM internal transfer type.");
    }
    const value = BigInt(decimal(tx.value, "EVM internal value"));
    // Blockscout gives each call frame its own error, so a frame that returned normally inside a
    // reverted transaction still reads as a success: only its transaction's status settles whether
    // the value moved. A transaction outside the address's own list has no status here, and
    // fetching one per transaction would be a request per hash (AUD-042-FUN004).
    const status = statuses.get(id);
    if (status === undefined) unsettled.add(id);
    if (status !== "ok") return;
    const incoming = to === target ? value : 0n,
      outgoing = from === target ? value : 0n;
    received += incoming;
    sent += outgoing;
    transactions.add(id);
    activity(h, date, incoming, outgoing);
  });
  const paged = normalComplete && internalComplete;
  h.status = paged && unsettled.size === 0 ? "complete" : "partial";
  if (h.status === "complete") {
    h.totalReceivedAtomic = received.toString();
    h.totalSentAtomic = sent.toString();
    h.totalFeesAtomic = feesKnown ? fees.toString() : null;
    h.transactionCount = transactions.size;
  } else {
    clearDates(h);
    h.note += ` ${evmPartialReasons(paged, unsettled.size)} Lifetime sums and dates are withheld.`;
  }
  return h;
}

/**
 * Why an EVM history is partial: its page limit (`paged` false), and `unsettled` transactions whose
 * internal transfers were left out for want of their status.
 */
function evmPartialReasons(paged: boolean, unsettled: number): string {
  const reasons: string[] = [];
  if (!paged)
    reasons.push(
      `Pagination limit reached (${HISTORY_MAX_PAGES * 50} entries per history stream).`,
    );
  if (unsettled > 0)
    reasons.push(
      `Internal transfers are not counted where their transaction is not among those read for this address, since whether it succeeded is unknown (${unsettled} transaction${unsettled === 1 ? "" : "s"}).`,
    );
  return reasons.join(" ");
}
