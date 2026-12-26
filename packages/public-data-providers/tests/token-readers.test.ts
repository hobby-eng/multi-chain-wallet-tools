// The stablecoins' balance and history readers on public answers recorded on 2026-12-13 (Origin:
// null, as a page opened from a file sends it) for public addresses: vitalik.eth, the token
// contracts, mints, issuers and treasuries, a well-known exchange wallet and a vault contract. Each recording in
// test/fixtures/tokens/ keeps the requests the readers sent and the answers, history lists cut to
// their first three entries and their cursors dropped, so that a history reads as one page. A
// malformed or refused answer is one of them changed, as each test says.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requestBodyText, requestUrl } from "../../../test/support/fetch-request.js";
import { allTokensService, tokenNetwork } from "../src/tokens/token-networks.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** What `start` settles as, its provider's paced waits passed at once. */
async function unpaced<T>(start: () => Promise<T>): Promise<T> {
  vi.useFakeTimers();
  const settled = start().then(
    (value) => () => value,
    (cause: unknown) => () => {
      throw cause;
    },
  );
  await vi.runAllTimersAsync();
  vi.useRealTimers();
  return (await settled)();
}

interface Exchange {
  readonly request: { readonly url: string; readonly body?: unknown };
  readonly response: { readonly status: number; readonly body: unknown };
}

interface Recording {
  readonly address: string;
  readonly exchanges: readonly Exchange[];
}

const recorded = (name: string): Recording =>
  JSON.parse(
    readFileSync(new URL(`../../../test/fixtures/tokens/${name}.json`, import.meta.url), "utf8"),
  ) as Recording;

/**
 * Answers each request with the recording's next answer, after checking that the reader sent the
 * recorded request; `change` may alter an answer (by its index) to test a refusal.
 */
function replay(
  recording: Recording,
  change: (index: number, body: unknown) => unknown = (_, b) => b,
) {
  let next = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const exchange = recording.exchanges[next];
      if (exchange === undefined) throw new Error(`Unrecorded request ${requestUrl(input)}`);
      expect(requestUrl(input)).toBe(exchange.request.url);
      if (exchange.request.body !== undefined)
        expect(JSON.parse(requestBodyText(init?.body ?? ""))).toEqual(exchange.request.body);
      const body = change(next, structuredClone(exchange.response.body));
      next += 1;
      return new Response(JSON.stringify(body), { status: exchange.response.status });
    }),
  );
  return { sent: () => next };
}

/** A recorded network's known answers: its balance and, where read, its history. */
interface Known {
  readonly balance: string;
  readonly used: boolean;
  /** On a network that numbers its accounts, the live ones found, with their token balances. */
  readonly accounts?: readonly { readonly id: string; readonly balance: string }[];
  readonly decimals: number;
  readonly history?: {
    readonly status: string;
    readonly count?: number;
    readonly received?: string;
    readonly sent?: string;
    readonly first?: string;
    readonly last?: string;
  };
}

const KNOWN: Readonly<Record<string, Known>> = {
  "usdt-ethereum": {
    balance: "337290488",
    used: true,
    decimals: 6,
    history: {
      status: "complete",
      count: 3,
      received: "500000",
      sent: "0",
      first: "2020-11-05T04:46:59.000Z",
      last: "2022-11-26T04:37:47.000Z",
    },
  },
  "usdt-avalanche": {
    balance: "2002129",
    used: true,
    decimals: 6,
    history: {
      status: "complete",
      count: 3,
      received: "2002129",
      sent: "0",
      first: "2023-05-08T12:27:44.000Z",
      last: "2025-02-06T05:32:24.000Z",
    },
  },
  "usdt-tron": {
    balance: "11913422394551",
    used: true,
    decimals: 6,
    history: {
      status: "complete",
      count: 3,
      received: "2767475230",
      sent: "0",
      first: "2019-06-02T11:04:36.000Z",
      last: "2019-07-15T08:31:00.000Z",
    },
  },
  "usdt-solana": { balance: "3817840038", used: true, decimals: 6 },
  "usdt-near": {
    balance: "5991300",
    used: true,
    decimals: 6,
    history: {
      status: "complete",
      count: 2,
      received: "5991300",
      sent: "0",
      first: "2024-12-16T16:18:10.651Z",
      last: "2026-03-10T01:23:11.950Z",
    },
  },
  // TON Center lists jetton transfers, not mints or burns: read to its end, the history stays
  // partial (the row's incomplete note).
  "usdt-ton": {
    balance: "1060",
    used: true,
    decimals: 6,
    history: { status: "partial" },
  },

  "usdc-ethereum": {
    balance: "55390364",
    used: true,
    decimals: 6,
    history: {
      status: "complete",
      count: 3,
      received: "250505000000",
      sent: "500000000",
      first: "2022-05-09T23:47:27.000Z",
      last: "2022-05-25T14:39:36.000Z",
    },
  },
  "usdc-arbitrum": { balance: "158163265", used: true, decimals: 6 },
  // Binance-Peg USDT and USDC on BNB Smart Chain keep 18 decimals; no keyless provider serves their
  // history, so only the balance is read.
  "usdt-bnb-chain": { balance: "1225471001558912395507", used: true, decimals: 18 },
  "usdc-bnb-chain": { balance: "48537246995308665046", used: true, decimals: 18 },
  "usdc-optimism": {
    balance: "24433911",
    used: true,
    decimals: 6,
    history: {
      status: "complete",
      count: 3,
      received: "30000",
      sent: "0",
      first: "2026-06-25T16:14:21.000Z",
      last: "2026-08-05T02:01:33.000Z",
    },
  },
  "usdc-base": {
    balance: "81816095",
    used: true,
    decimals: 6,
    history: {
      status: "complete",
      count: 3,
      received: "6627",
      sent: "0",
      first: "2026-11-25T14:37:34.000Z",
      last: "2026-11-26T12:26:20.000Z",
    },
  },
  "usdc-polygon": {
    balance: "15252056",
    used: true,
    decimals: 6,
    history: {
      status: "complete",
      count: 3,
      received: "3127000",
      sent: "0",
      first: "2026-11-13T04:05:09.000Z",
      last: "2026-12-07T20:50:57.000Z",
    },
  },
  "usdc-avalanche": {
    balance: "1043756",
    used: true,
    decimals: 6,
    history: {
      status: "complete",
      count: 3,
      received: "1033679",
      sent: "0",
      first: "2022-12-11T04:03:13.000Z",
      last: "2025-01-05T01:29:59.000Z",
    },
  },
  "usdc-solana": { balance: "1972502781730", used: true, decimals: 6 },
  // The issuer holds no trustline to itself, and its first payment is not its creation, which
  // SDF's Horizon no longer keeps.
  "usdc-stellar": { balance: "0", used: false, decimals: 7, history: { status: "partial" } },
  "usdc-near": {
    balance: "940687419",
    used: true,
    decimals: 6,
    history: {
      status: "complete",
      count: 3,
      received: "150400000",
      sent: "0",
      first: "2026-10-31T20:20:59.733Z",
      last: "2026-11-14T15:21:35.177Z",
    },
  },
  // The treasury's first three transactions moved no USDC.
  "usdc-hedera": {
    balance: "162296466",
    used: true,
    // Hedera numbers its accounts: the entry names the one that holds the token.
    accounts: [{ id: "0.0.439909", balance: "162296466" }],
    decimals: 6,
    history: { status: "complete", count: 0, received: "0", sent: "0" },
  },
  // No trust line to the issuer, so no change of one in the address's transactions.
  "usdc-xrp": {
    balance: "0",
    used: false,
    decimals: 6,
    history: { status: "complete", count: 0, received: "0", sent: "0" },
  },
  // A public vault contract that holds USDC, recorded on 2026-12-13 with the supply check of the
  // bank denomination. Read to its end, its history stays partial: Blockscout may leave out
  // bank-module sends (the row's incomplete note).
  "usdc-injective": {
    balance: "283936571389",
    used: true,
    decimals: 6,
    history: { status: "partial" },
  },
};

const read = async (name: string) => {
  // The token, then the network, whose id may have hyphens of its own ("bnb-chain").
  const [token = "", ...words] = name.split("-");
  const network = words.join("-");
  const service = allTokensService();
  const recording = recorded(name);
  const facts = tokenNetwork(token, network);
  return {
    service,
    facts,
    recording,
    balances: () => service.balances(token, network, "mainnet", [recording.address]),
    history: () => service.history(token, network, "mainnet", recording.address),
  };
};

describe("each token network's recorded answers", () => {
  it.each(Object.entries(KNOWN))("%s reads its known balance and history", async (name, known) => {
    const { balances, history, recording, service, facts } = await read(name);
    const { sent } = replay(recording);
    const view = await balances();
    expect(view).toMatchObject({ token: facts.token, coin: facts.network, id: facts.id });
    expect(view.decimals).toBe(known.decimals);
    expect(view.entries).toEqual([
      {
        address: recording.address,
        balance: known.balance,
        used: known.used,
        ...(known.accounts === undefined ? {} : { accounts: known.accounts }),
      },
    ]);
    expect(service.readsHistory(facts)).toBe(known.history !== undefined);
    if (known.history !== undefined) {
      const found = await history();
      expect(found.status).toBe(known.history.status);
      expect(found.asset).toBe(facts.symbol);
      if (known.history.count !== undefined) {
        expect(found.transactionCount).toBe(known.history.count);
        expect(found.totalReceivedAtomic).toBe(known.history.received);
        expect(found.totalSentAtomic).toBe(known.history.sent);
        expect(found.firstSeen).toBe(known.history.first ?? null);
        expect(found.lastSeen).toBe(known.history.last ?? null);
      } else {
        expect(found.totalReceivedAtomic).toBeNull();
        expect(found.firstSeen).toBeNull();
      }
    }
    expect(sent()).toBe(recording.exchanges.length);
  });
});

describe("the pages of a NearBlocks history (AUD-048-FUN011)", () => {
  /** The recorded event list served as `pages`, each with its cursor, and the cursors asked for. */
  async function served(pages: readonly { events: number[]; next?: string | null }[]) {
    const { history, recording } = await read("usdt-near");
    const listed = recording.exchanges[2]!.response.body as { data: { receipt_id: string }[] };
    const events = listed.data;
    const asked: (string | null)[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const page = pages[asked.length];
        if (page === undefined) throw new Error("No such page.");
        asked.push(new URL(requestUrl(input)).searchParams.get("next"));
        // An event past the two recorded ones is a copy with a receipt of its own.
        const data = page.events.map((at) => ({
          ...events[at % events.length],
          ...(at < events.length ? {} : { receipt_id: `receipt${at}` }),
        }));
        const meta = page.next === undefined ? {} : { meta: { next_page: page.next } };
        return new Response(JSON.stringify({ data, ...meta }));
      }),
    );
    return { result: unpaced(history), asked };
  }
  const range = (from: number, length: number) => Array.from({ length }, (_, i) => from + i);

  it("ends at a short page without a cursor and follows the cursor of a short page", async () => {
    const whole = await (await served([{ events: [0, 1] }])).result;
    expect(whole).toMatchObject({ status: "complete", transactionCount: 2 });
    const { result, asked } = await served([
      { events: [0], next: "abc" },
      { events: [1], next: null },
    ]);
    expect(await result).toEqual(whole);
    expect(asked).toEqual([null, "abc"]);
  });

  it("refuses a repeated cursor, and leaves a full last page and a spent page budget partial", async () => {
    const repeated = served([
      { events: [0], next: "abc" },
      { events: [1], next: "abc" },
    ]);
    await expect(repeated.then(({ result }) => result)).rejects.toThrow(
      /malformed history cursor/u,
    );
    const full = await served([{ events: range(0, 100) }]);
    expect(await full.result).toMatchObject({ status: "partial", totalReceivedAtomic: null });
    const budget = await served(
      range(0, 5).map((page) => ({ events: [page], next: `cursor${page}` })),
    );
    expect(await budget.result).toMatchObject({ status: "partial", totalReceivedAtomic: null });
    expect(budget.asked).toHaveLength(5);
  });
});

describe("refused answers", () => {
  it("refuses an EVM endpoint of another chain before any balance is read", async () => {
    const { balances, recording } = await read("usdc-base");
    const { sent } = replay(recording, (index, body) =>
      index === 0
        ? (body as { id: string; result: string }[]).map((call) =>
            call.id === "chainId" ? { ...call, result: "0x1" } : call,
          )
        : body,
    );
    await expect(balances()).rejects.toThrow(
      /USDC on Base provider returned chain 1, not chain 8453/u,
    );
    expect(sent()).toBe(1);
  });

  it("refuses an eth_call answer that is not one 32-byte word", async () => {
    const { balances, recording } = await read("usdc-ethereum");
    replay(recording, (index, body) =>
      index === 1 ? (body as object[]).map((call) => ({ ...call, result: "0x" })) : body,
    );
    await expect(balances()).rejects.toThrow(/malformed balance/u);
  });

  it("refuses a Solana token account of another mint", async () => {
    const { balances, recording } = await read("usdc-solana");
    replay(recording, (_, body) => {
      const batch = body as {
        result: { value: { data: { parsed: { info: { mint: string } } } }[] };
      }[];
      const [account] = batch[0]?.result.value ?? [];
      if (account !== undefined)
        account.data.parsed.info.mint = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
      return batch;
    });
    await expect(balances()).rejects.toThrow(/token account of another owner or mint/u);
  });

  it("refuses a history transfer of another token of the same symbol", async () => {
    const { balances, history, recording } = await read("usdc-optimism");
    replay(recording, (index, body) => {
      if (index !== 2) return body;
      const page = body as { items: { token: { address_hash: string } }[] };
      const [first] = page.items;
      if (first !== undefined)
        first.token.address_hash = "0x7F5c764cBc14f9669B88837ca1490cCa17c31607";
      return page;
    });
    await balances();
    await expect(history()).rejects.toThrow(/transfer of another token/u);
  });

  it("refuses a history whose decimals differ from the token table's", async () => {
    const { balances, history, recording } = await read("usdt-tron");
    replay(recording, (index, body) => {
      if (index !== 1) return body;
      const page = body as { data: { token_info: { decimals: number } }[] };
      for (const item of page.data) item.token_info.decimals = 18;
      return page;
    });
    await balances();
    await expect(history()).rejects.toThrow(/other decimals than the token's/u);
  });

  it("refuses a jetton wallet that names another owner", async () => {
    const { balances, recording } = await read("usdt-ton");
    replay(recording, (index, body) => {
      if (index !== 0) return body;
      const page = body as { jetton_wallets: { owner: string }[] };
      const [wallet] = page.jetton_wallets;
      if (wallet !== undefined) wallet.owner = `0:${"AB".repeat(32)}`;
      return page;
    });
    await expect(balances()).rejects.toThrow(/jetton wallet of another owner or jetton/u);
  });

  it("follows a full Routescan page to the next and ends at a shorter one", async () => {
    const { history, recording } = await read("usdt-avalanche");
    const page = recording.exchanges[2]?.response.body as {
      result: { value: string; to: string; hash: string }[];
    };
    // A hundred distinct transfers, each of a transaction of its own.
    const full = {
      ...page,
      result: Array.from({ length: 100 }, (_, i) => ({
        ...(page.result[i % 3] as (typeof page.result)[number]),
        hash: `0x${(i + 1).toString(16).padStart(64, "0")}`,
      })),
    };
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = requestUrl(input);
        asked.push(url);
        return new Response(JSON.stringify(url.includes("&page=1&") ? full : page));
      }),
    );
    const found = await history();
    expect(asked.map((url) => new URL(url).searchParams.get("page"))).toEqual(["1", "2"]);
    expect(found.status).toBe("complete");
    const received = [...full.result, ...page.result].reduce(
      (sum, item) => sum + (item?.to === recording.address.toLowerCase() ? BigInt(item.value) : 0n),
      0n,
    );
    expect(found.totalReceivedAtomic).toBe(received.toString());
    expect(found.transactionCount).toBe(103);
  });

  // AUD-048-UI007: a movement is a transfer, however many of them one transaction makes.
  it("counts the transfers, not their transactions, in the note of a history cut at its page limit", async () => {
    const { history, recording } = await read("usdt-avalanche");
    const page = recording.exchanges[2]?.response.body as {
      result: { value: string; hash: string }[];
    };
    for (const each of [1, 2]) {
      let next = 0;
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => {
          const result = Array.from({ length: 100 }, () => {
            const number = next++;
            const hash = `0x${Math.floor(number / each)
              .toString(16)
              .padStart(64, "0")}`;
            return { ...page.result[0], value: String(number + 1), hash };
          });
          return new Response(JSON.stringify({ ...page, result }));
        }),
      );
      const found = await unpaced(history);
      expect(found.status).toBe("partial");
      expect(found.note).toContain("past the limit of 20 pages after 2000 transfers.");
    }
  });

  // AUD-036-FUN003: a transfer on two overlapping pages is one transfer, never counted twice.
  it("fails a Routescan history whose next page repeats a transfer", async () => {
    const { history, recording } = await read("usdt-avalanche");
    const page = recording.exchanges[2]?.response.body as { result: { hash: string }[] };
    const full = {
      ...page,
      result: Array.from({ length: 100 }, (_, i) => ({
        ...page.result[i % 3],
        hash: i < 3 ? page.result[i]?.hash : `0x${(i + 1).toString(16).padStart(64, "0")}`,
      })),
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = requestUrl(input);
        return new Response(JSON.stringify(url.includes("&page=1&") ? full : page));
      }),
    );
    await expect(history()).rejects.toThrow(/read twice/u);
  });

  // AUD-036-FUN003: equal transfers of one transaction on one page, such as two zero-value calls
  // of transferFrom that anyone can make, are two movements and never fail the history.
  it("counts equal transfers of one transaction on one Routescan page as two", async () => {
    const { history, recording } = await read("usdt-avalanche");
    const page = recording.exchanges[2]?.response.body as {
      result: { value: string; to: string }[];
    };
    const twice = { ...page, result: [...page.result, page.result.at(-1)] };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(twice))),
    );
    const found = await history();
    expect(found.status).toBe("complete");
    const received = twice.result.reduce(
      (sum, item) => sum + (item?.to === recording.address.toLowerCase() ? BigInt(item.value) : 0n),
      0n,
    );
    expect(found.totalReceivedAtomic).toBe(received.toString());
  });

  it("fails Routescan's no-transfer answer when it lists transfers", async () => {
    const { history, recording } = await read("usdt-avalanche");
    const page = recording.exchanges[2]?.response.body as { result: unknown[] };
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ status: "0", message: "No transactions found", result: page.result }),
          ),
      ),
    );
    await expect(history()).rejects.toThrow(/an error instead of a history page/u);
  });
});
