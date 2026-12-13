// The Cardano reader's lists, read page by page: their bound, their end, a repeated entry, and the
// latest block that brackets a list whose entries can leave it or move in it while it is read, with
// the wait for Demeter's cache between. The API pages by offset over the chain as it stands when
// each page is asked, which the moving chain below plays.
import { bech32 } from "@scure/base";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ADDRESS,
  STAKE,
  UNIT,
  fixture,
  fixtureAnswer,
  key,
  paths,
  reader,
  serveBlockfrost,
} from "../../../test/support/blockfrost-fixture.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The result of `read`, on a fake clock run past every wait for Demeter's cache. */
async function settled<T>(read: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ now: 0, toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
  const pending = read();
  // Neither outcome may go unhandled while the clock runs.
  pending.catch(() => undefined);
  await vi.advanceTimersByTimeAsync(120_000);
  return pending;
}

const LATEST_BLOCK = "/blocks/latest";
const UTXOS = `/accounts/${STAKE.ledger}/utxos`;
const ASSETS = `/accounts/${STAKE.ledger}/addresses/assets`;

/** The fixtures' first UTxO, at Ledger's receive address. */
const [UTXO] = fixture("account-utxos.json") as Record<string, unknown>[];

/** UTxO `index` of a synthetic list at Ledger's receive address, whose hash is its index. */
const utxo = (index: number): Record<string, unknown> => ({
  ...UTXO,
  tx_hash: index.toString(16).padStart(64, "0"),
  amount: [{ unit: "lovelace", quantity: "1000000" }],
});

/** Asset `index` of a synthetic asset list: the fixtures' first policy and a 4-byte name. */
const asset = (index: number): Record<string, unknown> => ({
  unit: `${UNIT.a.slice(0, 56)}${index.toString(16).padStart(8, "0")}`,
  quantity: "1",
});

/** A synthetic UTxO page: `size` UTxOs numbered from `from`. */
const utxoPage = (from: number, size: number) =>
  Array.from({ length: size }, (_, offset) => utxo(from + offset));

/** The bytes of Ledger's receive address: a header, the payment key hash, Ledger's stake key hash. */
const { bytes: RECEIVE_BYTES } = bech32.decodeToBytes(ADDRESS.ledgerReceive, 128);

/**
 * Base address `index` under Ledger's stake key: Ledger's receive address with a synthetic payment
 * key hash, the index in its last four bytes, which no key needs to have for a test of a list.
 */
function ledgerAddress(index: number): string {
  const bytes = Uint8Array.from(RECEIVE_BYTES);
  new DataView(bytes.buffer).setUint32(25, index);
  return bech32.encode("addr", bech32.toWords(bytes), false);
}

describe("the API's pages", () => {
  /** Serves the UTxO pages of `sizes` in order (an empty page after them) and reads the detail. */
  async function readPages(sizes: number[]) {
    let from = 0;
    const pages = sizes.map((size) => {
      const page = utxoPage(from, size);
      from += size;
      return page;
    });
    const { sent } = serveBlockfrost((path, query) =>
      path === UTXOS
        ? { body: pages[Number(query.get("page")) - 1] ?? [] }
        : fixtureAnswer(path, query),
    );
    const detail = await settled(() => reader().stakeAccountDetail(STAKE.ledger, key));
    // A list longer than one page is read again under its bracket after its first page.
    const pagesAsked = paths(sent)
      .filter((path) => path.startsWith(UTXOS))
      .slice(sizes[0] === 100 ? 1 : 0);
    return { detail, pagesAsked };
  }

  it.each([
    ["two full pages and a short one", [100, 100, 37], 237, 3, true],
    ["one full page and an empty one", [100], 100, 2, true],
    ["one empty page", [0], 0, 1, true],
    [
      "twenty full pages, the bound, as incomplete",
      Array.from({ length: 20 }, () => 100),
      2000,
      20,
      false,
    ],
  ])("reads %s", async (_name, sizes, entries, asked, complete) => {
    const { detail, pagesAsked } = await readPages(sizes);
    expect([detail.utxos.length, pagesAsked.length, detail.utxosComplete]).toEqual([
      entries,
      asked,
      complete,
    ]);
    expect(pagesAsked.at(-1)).toBe(`${UTXOS}?count=100&page=${asked}`);
  });

  it("fails the address list, read in one pass, on an address that comes again on a later page", async () => {
    const addresses = Array.from({ length: 101 }, (_, index) => ({
      address: ledgerAddress(index),
    }));
    serveBlockfrost((path, query) =>
      path === `/accounts/${STAKE.ledger}/addresses`
        ? { body: query.get("page") === "1" ? addresses.slice(0, 100) : addresses.slice(99) }
        : fixtureAnswer(path, query),
    );
    await expect(
      settled(() => reader().stakeAccountDetail(STAKE.ledger, key)),
    ).rejects.toMatchObject({
      code: "cardano.response",
      message: "Demeter returned the same entry twice in one list.",
    });
  });

  it.each([
    ["a page of more than 100 entries", 101, 0, "a page of more than 100 entries"],
    // The second page repeats the last UTxO of the first.
    ["a UTxO listed twice across pages", 100, 5, "the same entry twice in one list"],
  ])("refuses %s", async (_name, first, second, what) => {
    serveBlockfrost((path, query) =>
      path === UTXOS
        ? { body: query.get("page") === "1" ? utxoPage(0, first) : utxoPage(first - 1, second) }
        : fixtureAnswer(path, query),
    );
    await expect(
      settled(() => reader().stakeAccountDetail(STAKE.ledger, key)),
    ).rejects.toMatchObject({
      code: "cardano.response",
      message: `Demeter returned ${what}.`,
    });
  });
});

/** A list whose entries can leave it while it is read, and the read that returns it. */
interface MovingList {
  readonly path: string;
  /** The list's entry `index` as the API serves it. */
  readonly entry: (index: number) => Record<string, unknown>;
  /** What the read returns of a served entry: the text that tells entries apart. */
  readonly servedId: (entry: Record<string, unknown>) => unknown;
  readonly read: () => Promise<{ readonly ids: readonly unknown[]; readonly complete: boolean }>;
}

const MOVING_LISTS: readonly (readonly [string, MovingList])[] = [
  [
    "unspent outputs",
    {
      path: UTXOS,
      entry: utxo,
      servedId: ({ tx_hash: hash }) => hash,
      read: async () => {
        const detail = await reader().stakeAccountDetail(STAKE.ledger, key);
        return { ids: detail.utxos.map(({ txHash }) => txHash), complete: detail.utxosComplete };
      },
    },
  ],
  [
    "asset sums",
    {
      path: ASSETS,
      entry: asset,
      servedId: ({ unit }) => unit,
      read: async () => {
        const summary = await reader().stakeAccountSummary(STAKE.ledger, key);
        return { ids: summary.assets.map(({ unit }) => unit), complete: summary.assetsComplete };
      },
    },
  ],
];

/** How the chain of movingChain moves. */
interface Moves {
  /** The new block replaces the latest one at its height. */
  readonly fork?: boolean;
  /** The sixth entry moves to the end of the list instead of leaving it. */
  readonly later?: boolean;
}

/**
 * Serves `list` with `size` entries from a chain that moves after page 1 of a read of it is
 * answered, `moves` times: each move spends the list's sixth entry and lands a block, so the page
 * 2 that follows is asked of the list without that entry, or with it again at its end. The latest
 * block is the moving chain's, and every other path is answered from the fixtures.
 */
function movingChain(
  { path, entry }: MovingList,
  size: number,
  moves: number,
  { fork = false, later = false }: Moves = {},
) {
  let entries = Array.from({ length: size }, (_, index) => entry(index));
  let height = 15_243_593;
  let blocks = 0;
  let movesLeft = moves;
  const served = serveBlockfrost((asked, query) => {
    if (asked === LATEST_BLOCK)
      return {
        body: {
          ...(fixture("blocks-latest.json") as Record<string, unknown>),
          height,
          hash: blocks.toString(16).padStart(64, "0"),
        },
      };
    if (asked !== path) return fixtureAnswer(asked, query);
    const page = Number(query.get("page"));
    const body = entries.slice((page - 1) * 100, page * 100);
    if (page === 1 && movesLeft > 0) {
      movesLeft -= 1;
      const sixth = entries[5];
      entries = entries.filter((_, at) => at !== 5);
      if (later && sixth !== undefined) entries.push(sixth);
      blocks += 1;
      if (!fork) height += 1;
    }
    return { body };
  });
  return { sent: served.sent, entries: () => entries };
}

describe.each(MOVING_LISTS)(
  "the %s under a stake key, which entries can leave or move in",
  (_name, list) => {
    /** The requests of the latest block ("block") and of the list's pages ("page n"), in order. */
    const order = (sent: readonly { url: string }[]) =>
      paths(sent).flatMap((path) => {
        if (path === LATEST_BLOCK) return ["block"];
        if (!path.startsWith(`${list.path}?`)) return [];
        return [`page ${new URLSearchParams(path.slice(list.path.length)).get("page")}`];
      });

    it("are read once, after one read of the latest block, when they fit one page", async () => {
      const { sent } = movingChain(list, 37, 0);
      expect(await settled(list.read)).toMatchObject({ complete: true });
      expect(order(sent)).toEqual(["block", "page 1"]);
    });

    it("are read again under a bracket, after the cache's age, when they fill a page", async () => {
      const { sent } = movingChain(list, 101, 0);
      const { ids, complete } = await settled(list.read);
      expect([ids.length, complete]).toEqual([101, true]);
      expect(order(sent)).toEqual(["block", "page 1", "block", "page 1", "page 2", "block"]);
      // The bracket's pages come at least the cache's age after the block that opens it, and the
      // block that closes it at least the cache's age after its last page, so that a cached
      // answer of the latest block cannot hide a block that came during the pass.
      const blocks = sent.filter(({ url }) => url.endsWith(LATEST_BLOCK));
      const pages = sent.filter(({ url }) => url.includes(`${list.path}?`));
      expect((pages[1]?.at ?? 0) - (blocks[1]?.at ?? 0)).toBeGreaterThanOrEqual(20_000);
      expect((blocks[2]?.at ?? 0) - (pages.at(-1)?.at ?? 0)).toBeGreaterThanOrEqual(20_000);
    });

    it("are read once more when a block lands while the bracketed read runs, and that read is the list as it then stands", async () => {
      // The first move comes with the first page, before the bracket; the second within it.
      const chain = movingChain(list, 105, 2);
      const { ids, complete } = await settled(list.read);
      expect(complete).toBe(true);
      expect(ids).toEqual(chain.entries().map(list.servedId));
      expect(order(chain.sent)).toEqual([
        "block",
        "page 1",
        "block",
        "page 1",
        "page 2",
        "block",
        "block",
        "page 1",
        "page 2",
        "block",
      ]);
    });

    it("are read once more when another block replaces the latest one at its height while they are read", async () => {
      const chain = movingChain(list, 105, 2, { fork: true });
      const { ids, complete } = await settled(list.read);
      expect(complete).toBe(true);
      expect(ids).toEqual(chain.entries().map(list.servedId));
      expect(order(chain.sent)).toHaveLength(10);
    });

    it("never come back complete while a block lands during every read of them", async () => {
      const { sent } = movingChain(list, 105, Number.POSITIVE_INFINITY);
      expect(await settled(list.read)).toMatchObject({ complete: false });
      expect(order(sent)).toEqual([
        "block",
        "page 1",
        "block",
        "page 1",
        "page 2",
        "block",
        "block",
        "page 1",
        "page 2",
        "block",
      ]);
    });

    it("are read once more when an entry moves later while they are read, which brings it back on a later page", async () => {
      // The sixth entry moves to the end, as an asset does when its first output is spent: page 2
      // then holds it again, and the next bracketed read finds it once, in its new place.
      const chain = movingChain(list, 101, 2, { later: true });
      const { ids, complete } = await settled(list.read);
      expect(complete).toBe(true);
      expect(ids).toEqual(chain.entries().map(list.servedId));
      expect(order(chain.sent)).toHaveLength(10);
    });

    it("fail on an entry that comes again while the chain holds still", async () => {
      const entries = Array.from({ length: 101 }, (_, index) => list.entry(index));
      // Page 2 repeats the last entry of page 1, and the latest block stays the fixtures' one.
      serveBlockfrost((path, query) =>
        path === list.path
          ? { body: query.get("page") === "1" ? entries.slice(0, 100) : entries.slice(99) }
          : fixtureAnswer(path, query),
      );
      await expect(settled(list.read)).rejects.toMatchObject({
        code: "cardano.response",
        message: "Demeter returned the same entry twice in one list.",
      });
    });

    it("come back incomplete at once when a read reaches the page bound, whatever the chain does", async () => {
      const { sent } = movingChain(list, 2_001, 1);
      expect(await settled(list.read)).toMatchObject({ complete: false });
      expect(order(sent)).toEqual([
        "block",
        "page 1",
        "block",
        ...Array.from({ length: 20 }, (_, index) => `page ${index + 1}`),
      ]);
    });
  },
);
