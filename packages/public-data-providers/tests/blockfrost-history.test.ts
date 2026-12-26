// An address's transactions from Blockfrost: what the address received and spent in a valid
// transaction, a failed script transaction and one that only references its output; the newest N
// and the first date; the checks on the list's pages; and a whole history that must add up to the
// address's totals and balance.
import { afterEach, describe, expect, it, vi } from "vitest";
import { addressTransaction } from "../src/cardano/blockfrost-history.js";
import { transactionOf, transactionUtxosOf } from "../src/cardano/blockfrost-answers.js";
import type { CardanoAmount } from "../src/cardano/chain-reader.js";
import {
  ADDRESS,
  TX,
  changed,
  fixture,
  fixtureAnswer,
  key,
  paths,
  reader,
  serve,
  serveBlockfrost,
} from "../../../test/support/blockfrost-fixture.js";

afterEach(() => vi.unstubAllGlobals());

const RECEIVE = ADDRESS.ledgerReceive;
const LIST = `/addresses/${RECEIVE}/transactions`;

/** Ledger's receive address as addressSummary reads it from the fixtures. */
async function summary() {
  serve();
  const read = await reader().addressSummary(RECEIVE, key);
  vi.unstubAllGlobals();
  return read;
}

/** The fixture transaction `name` as `address` saw it, with `change` made to its inputs and outputs. */
function seen(
  name: keyof typeof TX,
  address: string = RECEIVE,
  change: (io: Record<string, unknown[]>) => void = () => undefined,
) {
  const io = fixture(`tx-${name}-utxos.json`) as Record<string, unknown[]>;
  change(io);
  return addressTransaction(
    address,
    TX[name],
    transactionOf(fixture(`tx-${name}.json`), TX[name]),
    transactionUtxosOf(io, TX[name]),
  );
}

describe("a transaction as an address saw it", () => {
  it("counts a valid transaction's outputs, and never another address's collateral return", () => {
    expect(seen("received")).toEqual({
      hash: TX.received,
      height: 11_000_000,
      time: 1_730_000_000,
      valid: true,
      direction: "received",
      received: "3000000",
      spent: "0",
      net: "3000000",
      fee: null,
      assetsMoved: 1,
    });
  });

  it("counts only the collateral and its return of a failed script transaction", () => {
    // The script's input and the output it would have made never happened.
    expect(seen("failed-script")).toMatchObject({
      valid: false,
      direction: "self",
      received: "1000000",
      spent: "3000000",
      net: "-2000000",
      fee: "2000000",
      // The 12 tokens went out as collateral and came back in its return.
      assetsMoved: 0,
    });
    expect(seen("failed-script", ADDRESS.cip19Base)).toMatchObject({
      direction: "related",
      received: "0",
      spent: "0",
    });
  });

  it("never counts an input that is only referenced, nor unspent collateral", () => {
    expect(seen("reference")).toMatchObject({
      direction: "received",
      received: "500000",
      spent: "0",
      fee: null,
      assetsMoved: 1,
    });
    // Without its output the address appears only as a referenced input.
    expect(seen("reference", RECEIVE, (io) => io.outputs?.splice(0, 1))).toMatchObject({
      direction: "related",
      net: "0",
    });
    // The other address's collateral was not taken: it spent 7 ADA and got 8.3 ADA back.
    expect(seen("reference", ADDRESS.cip19Base)).toMatchObject({
      direction: "sent",
      spent: "7000000",
      received: "8300000",
      net: "1300000",
      fee: "200000",
    });
  });

  it("is sent when the address spent and some outputs went elsewhere", () => {
    expect(seen("received", ADDRESS.cip19Base)).toMatchObject({
      direction: "sent",
      spent: "10170000",
      received: "7000000",
      net: "-3170000",
      fee: "170000",
      assetsMoved: 1,
    });
  });
});

describe("an address's history", () => {
  it("reads the whole history newest first, which adds up to the totals and the balance", async () => {
    const read = await summary();
    const { sent } = serve();
    const history = await reader().addressHistory(read, 20, key);
    expect(history.total).toBe(3);
    expect(history.firstTime).toBe(1_730_000_000);
    expect(history.transactions.map(({ hash }) => hash)).toEqual([
      TX.reference,
      TX["failed-script"],
      TX.received,
    ]);
    expect(paths(sent)).toEqual([
      `${LIST}?count=100&page=1&order=desc`,
      ...[TX.reference, TX["failed-script"], TX.received].flatMap((hash) => [
        `/txs/${hash}`,
        `/txs/${hash}/utxos`,
      ]),
    ]);
  });

  it("reads only the newest N, and the first date from the oldest entry", async () => {
    const read = await summary();
    const { sent } = serve();
    const history = await reader().addressHistory(read, 2, key);
    expect(history.transactions.map(({ hash }) => hash)).toEqual([
      TX.reference,
      TX["failed-script"],
    ]);
    expect(history.total).toBe(3);
    expect(history.firstTime).toBe(1_730_000_000);
    expect(paths(sent).at(-1)).toBe(`${LIST}?count=1&page=1&order=asc`);
    expect(paths(sent)).not.toContain(`/txs/${TX.received}`);
  });

  it("refuses a whole history that does not add up", async () => {
    const read = await summary();
    const utxos = fixture("tx-reference-utxos.json") as { outputs: { amount: unknown[] }[] };
    utxos.outputs[0]!.amount = [{ unit: "lovelace", quantity: "600000" }];
    serve({ [`/txs/${TX.reference}/utxos`]: { body: utxos } });
    await expect(reader().addressHistory(read, 20, key)).rejects.toThrow(/does not add up/u);
    // The newest two alone need only stay within the totals.
    serve({ [`/txs/${TX.reference}/utxos`]: { body: utxos } });
    await expect(reader().addressHistory(read, 2, key)).resolves.toMatchObject({ total: 3 });
  });

  // AUD-042-FUN009: no transaction moves a negative amount, so the newest transactions can pass
  // neither total of the address.
  it("refuses the newest transactions when they received or spent more than the totals", async () => {
    const read = await summary();
    const totals = read.totals!;
    const lovelace = (amount: CardanoAmount, value: string): CardanoAmount => ({
      ...amount,
      lovelace: value,
    });
    for (const [limit, change] of [
      // The newest two spent 3 ADA.
      [2, { sent: lovelace(totals.sent, "2999999") }],
      // The newest one received 0.5 ADA.
      [1, { received: lovelace(totals.received, "499999"), sent: lovelace(totals.sent, "0") }],
    ] as const) {
      const { sent } = serve();
      const bounded = { ...read, totals: { ...totals, ...change } };
      await expect(reader().addressHistory(bounded, limit, key)).rejects.toThrow(
        /does not add up/u,
      );
      // Refused before the first transaction's date is asked for.
      expect(paths(sent).some((path) => path.includes("order=asc"))).toBe(false);
    }
  });

  it("refuses a transaction whose content names another height", async () => {
    const read = await summary();
    serve({
      [`/txs/${TX.reference}`]: { body: changed("tx-reference.json", { block_height: 1 }) },
    });
    await expect(reader().addressHistory(read, 20, key)).rejects.toThrow(/another height/u);
  });

  // AUD-042-FUN016: the first date comes from the list and the newest from a transaction's
  // content, so both must agree, and a list's times must never rise from newest to oldest.
  it("refuses a first activity after the newest, whether the list alone or both answers say so", async () => {
    const read = await summary();
    const later = fixture("address-transactions.json") as Record<string, unknown>[];
    later[2] = { ...later[2], block_time: 1_760_000_000 };
    serve({ [LIST]: { body: later } });
    await expect(reader().addressHistory(read, 20, key)).rejects.toThrow(/out of order/u);
    serve({
      [LIST]: { body: later },
      [`/txs/${TX.received}`]: { body: changed("tx-received.json", { block_time: 1_760_000_000 }) },
    });
    await expect(reader().addressHistory(read, 20, key)).rejects.toThrow(/out of order/u);
  });

  it("refuses a transaction whose content names another block time than its list entry", async () => {
    const read = await summary();
    // The newest transaction's content, earlier than the oldest entry of a well-ordered list.
    serve({
      [`/txs/${TX.reference}`]: {
        body: changed("tx-reference.json", { block_time: 1_720_000_000 }),
      },
    });
    await expect(reader().addressHistory(read, 20, key)).rejects.toThrow(/another block time/u);
  });

  it("refuses a block time that no date can hold", async () => {
    const read = await summary();
    serve({
      [`/txs/${TX.reference}`]: { body: changed("tx-reference.json", { block_time: 9e12 }) },
    });
    await expect(reader().addressHistory(read, 20, key)).rejects.toThrow(/malformed block time/u);
  });

  it("refuses a limit out of its bounds before any read", async () => {
    const read = await summary();
    const { sent } = serve();
    for (const limit of [0, 201, 1.5, Number.NaN])
      await expect(reader().addressHistory(read, limit, key)).rejects.toThrow(/out of range/u);
    expect(sent).toEqual([]);
  });

  it("reads nothing for an address without transactions", async () => {
    const read = await summary();
    const { sent } = serve();
    const empty = { ...read, seen: false, totals: null };
    expect(await reader().addressHistory(empty, 20, key)).toEqual({
      transactions: [],
      total: 0,
      firstTime: null,
    });
    expect(sent).toEqual([]);
  });

  // AUD-042-FUN005: an address without a transaction holds nothing, of ADA or of an asset.
  it("refuses a count of no transaction beside a balance of ADA or only of an asset", async () => {
    const none = { received: { lovelace: "0", assets: [] }, sent: { lovelace: "0", assets: [] } };
    const read = { ...(await summary()), totals: { ...none, transactions: 0 } };
    const assetsOnly = { ...read, balance: { ...read.balance, lovelace: "0" } };
    const nothing = { ...read, balance: { lovelace: "0", assets: [] } };
    const { sent } = serve();
    for (const held of [read, assetsOnly])
      await expect(reader().addressHistory(held, 20, key)).rejects.toThrow(/does not add up/u);
    expect(await reader().addressHistory(nothing, 20, key)).toEqual({
      transactions: [],
      total: 0,
      firstTime: null,
    });
    expect(sent).toEqual([]);
  });

  it("reads an address the chain never saw as one without transactions", async () => {
    serve();
    const unseen = await reader().addressSummary(ADDRESS.cip19Base, key);
    expect(unseen).toMatchObject({ seen: false, totals: null });
    expect(await reader().addressHistory(unseen, 20, key)).toEqual({
      transactions: [],
      total: 0,
      firstTime: null,
    });
  });
});

describe("the pages of an address's transaction list", () => {
  /** An entry of a synthetic list, at `height` and `index`, whose hash is its number `n`. */
  const entry = (n: number, height: number, index = 0) => ({
    tx_hash: n.toString(16).padStart(64, "0"),
    tx_index: index,
    block_height: height,
    block_time: 1_700_000_000 + height,
  });
  /** 100 entries, newest first, from `top` down. */
  const fullPage = (top: number) => Array.from({ length: 100 }, (_, i) => entry(top - i, top - i));

  /** The read of the receive address's newest `limit` of `count` transactions, on `pages`. */
  async function readList(count: number, limit: number, pages: readonly unknown[][]) {
    const read = await summary();
    const counted = { ...read, totals: { ...read.totals!, transactions: count } };
    const { sent } = serveBlockfrost((path, query) =>
      path === LIST
        ? { body: pages[Number(query.get("page")) - 1] ?? [] }
        : fixtureAnswer(path, query),
    );
    return { result: reader().addressHistory(counted, limit, key), sent };
  }

  // AUD-048-FUN014: a list that ends short of the count, or past it, may lack the newest entry.
  it("gives no transaction and no date where the list ends at another number than the count", async () => {
    const three = [entry(3, 30), entry(2, 20), entry(1, 10)];
    for (const limit of [1, 2, 3])
      for (const missing of [0, 2]) {
        const short = three.filter((_, index) => index !== missing);
        const { result, sent } = await readList(3, limit, [short]);
        expect(await result).toEqual({ transactions: [], total: 3, firstTime: null, listed: 2 });
        expect(paths(sent)).toEqual([`${LIST}?count=100&page=1&order=desc`]);
      }
    const longer = await readList(2, 1, [three]);
    expect(await longer.result).toMatchObject({ transactions: [], total: 2, listed: 3 });
    const { result, sent } = await readList(150, 120, [fullPage(500), [entry(1, 1)]]);
    expect(await result).toEqual({ transactions: [], total: 150, firstTime: null, listed: 101 });
    expect(paths(sent)).toEqual([
      `${LIST}?count=100&page=1&order=desc`,
      `${LIST}?count=100&page=2&order=desc&to=500`,
    ]);
  });

  it("ends the later pages at the first page's newest height, so that a newer transaction cannot shift an entry past both pages", async () => {
    // Page 1 already holds a transaction at height 501 that the list had not when an older answer
    // of page 2 was cached: unanchored, that page 2 starts one entry late and skips entry 401.
    const fresh = fullPage(501);
    const shifted = Array.from({ length: 49 }, (_, i) => entry(400 - i, 400 - i));
    const anchored = [entry(401, 401), ...shifted];
    const read = await summary();
    const counted = { ...read, totals: { ...read.totals!, transactions: 150 } };
    const { sent } = serveBlockfrost((path, query) => {
      if (path !== LIST) return fixtureAnswer(path, query);
      if (query.get("page") === "1") return { body: fresh };
      return { body: query.get("to") === "501" ? anchored : shifted };
    });
    // The list reads through; the fake has no transaction content, so the read then fails there.
    await expect(reader().addressHistory(counted, 150, key)).rejects.toThrow(/HTTP 404/u);
    const list = paths(sent).filter((path) => path.startsWith(LIST));
    expect(paths(sent)).toContain(`/txs/${fresh[0]?.tx_hash}`);
    expect(list[1]).toBe(`${LIST}?count=100&page=2&order=desc&to=501`);
  });

  it("refuses a transaction repeated on the next page", async () => {
    const { result } = await readList(150, 120, [fullPage(500), [entry(401, 300)]]);
    await expect(result).rejects.toThrow(/same entry twice/u);
  });

  it("refuses entries out of descending order", async () => {
    const { result } = await readList(150, 120, [fullPage(500), [entry(1000, 600)]]);
    await expect(result).rejects.toThrow(/out of order/u);
    const sameBlock = [entry(2, 50, 1), entry(1, 50, 3)];
    const { result: inBlock } = await readList(2, 2, [sameBlock]);
    await expect(inBlock).rejects.toThrow(/out of order/u);
  });

  it("refuses an older entry on the next page with a later block time, and admits one block's equal times", async () => {
    // AUD-042-FUN016: heights in order, times not.
    const later = { ...entry(1, 300), block_time: 1_700_000_402 };
    const { result } = await readList(150, 120, [fullPage(500), [later]]);
    await expect(result).rejects.toThrow(/out of order/u);
    // The list reads through; the fake has no transaction content, so the read then fails there.
    const { result: oneBlock } = await readList(2, 2, [[entry(2, 50, 3), entry(1, 50, 1)]]);
    await expect(oneBlock).rejects.toThrow(/HTTP 404/u);
  });
});
