// The token service's admission of requests and answers, the token rows it reads, and the exact
// amounts of the networks whose amounts are decimal text (Stellar, the XRP Ledger).
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  associatedTokenAccount,
  SPL_TOKEN_PROGRAM,
  TOKEN_2022_PROGRAM,
} from "@ckd/coins/solana/token-account.js";
import { STABLECOINS } from "@ckd/coins/stablecoins/table.js";
import { assertTokenBalancesView } from "../src/tokens/token-facts.js";
import { parseExactDecimal, unitsAt } from "../src/tokens/exact-decimal.js";
import {
  allTokensService,
  TOKEN_BALANCE_PROVIDERS,
  TOKEN_NETWORKS,
  tokenNetwork,
} from "../src/tokens/token-networks.js";
import { TokenService } from "../src/tokens/token-service.js";
import { accountCoin } from "../src/account-coins.js";
import { HORIZON_AMOUNT } from "../src/account-coins/horizon.js";
import { TONCENTER_PROVIDER } from "../src/account-coins/toncenter.js";
import { tonAccountHex } from "../src/account-forms/toncenter.js";
import { AccountStatesReader } from "../src/account-states-service.js";
import { OriginPaces } from "../src/pacer.js";
import { requestBodyText, requestUrl } from "../../../test/support/fetch-request.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const VITALIK = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";

describe("the token rows", () => {
  it("hold every network of the token table once, its identifier and decimals as the table's", () => {
    const table = STABLECOINS.flatMap(({ id, networks }) =>
      networks.map((network) => [id, network.network, network.id, network.decimals] as const),
    );
    expect(TOKEN_NETWORKS.map((row) => [row.token, row.network, row.id, row.decimals])).toEqual(
      table,
    );
  });

  it("read each balance from its network's own endpoint and name a history only where keyless", () => {
    const evm = tokenNetwork("usdc", "base");
    expect(evm.balance).toEqual({
      api: "evm-erc20",
      form: "evm",
      endpoint: "https://base-rpc.publicnode.com",
      batch: 100,
      addressesPerRequest: 100,
    });
    expect(tokenNetwork("usdt", "ton").balance.pace).toBe(1100);
    expect(tokenNetwork("usdt", "ton").history).toEqual({
      api: "toncenter-jetton",
      endpoint: "https://toncenter.com",
      operator: "toncenter.com",
      pace: 1100,
      incomplete: expect.stringMatching(/mint or a burn is no transfer/u),
    });
    expect(tokenNetwork("usdc", "arbitrum").history).toBeUndefined();
    expect(tokenNetwork("usdc", "solana").history).toBeUndefined();
  });

  it("derives Solana's associated token account of a public owner as the program does", () => {
    // An exchange's public wallet and USDC's mint; the account the network holds (2026-12-13).
    expect(
      associatedTokenAccount(
        "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9",
        "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      ),
    ).toBe("FzbcyEZ9m8xjtergWgWDq7mfPoHEbboBF791B6cTpzbq");
    expect(
      associatedTokenAccount("not base58 0", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"),
    ).toBeNull();
  });
});

describe("token.balances requests", () => {
  const service = allTokensService();
  it.each([
    [
      "a token on a network it is not minted on",
      { network: "mainnet", token: "usdt", coin: "base", addresses: [VITALIK] },
      /does not include/u,
    ],
    [
      "testnet",
      { network: "testnet", token: "usdc", coin: "base", addresses: [VITALIK] },
      /no testnet/u,
    ],
    [
      "an empty batch",
      { network: "mainnet", token: "usdc", coin: "base", addresses: [] },
      /1 to 100 addresses/u,
    ],
    [
      "a lower-case address, which is not canonical",
      { network: "mainnet", token: "usdc", coin: "base", addresses: [VITALIK.toLowerCase()] },
      /canonical form/u,
    ],
    [
      "an address of another network",
      { network: "mainnet", token: "usdt", coin: "tron", addresses: [VITALIK] },
      /canonical form/u,
    ],
    [
      "an extra field",
      { network: "mainnet", token: "usdc", coin: "base", addresses: [VITALIK], extra: 1 },
      /unsupported fields/u,
    ],
    [
      "a batch over Solana's 10",
      {
        network: "mainnet",
        token: "usdc",
        coin: "solana",
        addresses: Array.from({ length: 11 }, () => "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9"),
      },
      /1 to 10 addresses/u,
    ],
  ])("refuses %s before any request", (_, payload, message) => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(() => service.validatePayload(payload)).toThrow(message);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("names the typed address of each network in its canonical form", () => {
    const base = tokenNetwork("usdc", "base");
    const injective = tokenNetwork("usdc", "injective");
    expect(service.lookup(base, VITALIK.toLowerCase())).toBe(VITALIK);
    expect(service.lookup(injective, VITALIK)).toMatch(/^inj1/u);
    expect(service.lookup(tokenNetwork("usdt", "tron"), VITALIK)).toBeNull();
  });
});

describe("token.balances answers", () => {
  const facts = tokenNetwork("usdc", "base");
  const view = {
    token: "usdc",
    coin: "base",
    id: facts.id,
    decimals: 6,
    height: "1",
    entries: [{ address: VITALIK, balance: "5", used: true }],
  };
  it("admit a view of the asked token, network, decimals and addresses", () => {
    expect(assertTokenBalancesView(facts, [VITALIK], view)).toEqual(view);
  });
  it.each([
    ["another token's identifier", { ...view, id: "0x0000000000000000000000000000000000000000" }],
    ["other decimals", { ...view, decimals: 18 }],
    [
      "a held balance marked unused",
      { ...view, entries: [{ address: VITALIK, balance: "5", used: false }] },
    ],
    [
      "another address",
      { ...view, entries: [{ address: VITALIK.toLowerCase(), balance: "5", used: true }] },
    ],
    [
      "a fractional balance",
      { ...view, entries: [{ address: VITALIK, balance: "5.5", used: true }] },
    ],
    ["an extra field", { ...view, extra: true }],
  ])("refuse %s", (_, changed) => {
    expect(() => assertTokenBalancesView(facts, [VITALIK], changed)).toThrow(
      /USDC on Base provider returned/u,
    );
  });
});

describe("exact decimal amounts", () => {
  it.each([
    ["12.5", 125n, 1],
    ["0.000001", 1n, 6],
    ["1.234567890123456e-5", 1234567890123456n, 20],
    ["1e3", 1000n, 0],
    ["-3.10", -31n, 1],
  ])("read %s exactly", (text, units, places) => {
    expect(parseExactDecimal(text)).toEqual({ units, places });
  });
  it("refuses what is not a bounded decimal", () => {
    for (const text of ["1.2.3", "NaN", "1e", "", "0x10", "1".repeat(41)])
      expect(parseExactDecimal(text)).toBeNull();
  });
  it("writes an amount at more places, never fewer", () => {
    const amount = parseExactDecimal("12.5");
    if (amount === null) throw new Error("unreadable");
    expect(unitsAt(amount, 6)).toBe(12_500_000n);
    expect(unitsAt(amount, 0)).toBeNull();
  });
});

const XRPL_USDC = tokenNetwork("usdc", "xrp");
const XRPL_ISSUER = XRPL_USDC.id;
const XRPL_CODE = XRPL_USDC.code ?? "";
/** The ACCOUNT_ZERO issuer that a trust line's Balance names. */
const ACCOUNT_ZERO = "rrrrrrrrrrrrrrrrrrrrBZbvji";

/** One side of a trust line: its account's limit in `currency`. */
const limit = (account: string, currency = XRPL_CODE) => ({
  currency,
  issuer: account,
  value: "0",
});

/** A trust line amount of `value`, as its low account holds it. */
const lineBalance = (value: string, currency = XRPL_CODE) => ({
  currency,
  issuer: ACCOUNT_ZERO,
  value,
});

/**
 * A transaction's change of the trust line between `low` and `high`: its balance from the low
 * side `before` (null where the line is created) and `after`.
 */
function lineChange(
  low: string,
  high: string,
  before: string | null,
  after: string,
  currency = XRPL_CODE,
) {
  const fields = {
    Balance: lineBalance(after, currency),
    LowLimit: limit(low, currency),
    HighLimit: limit(high, currency),
  };
  return before === null
    ? { CreatedNode: { LedgerEntryType: "RippleState", NewFields: fields } }
    : {
        ModifiedNode: {
          LedgerEntryType: "RippleState",
          FinalFields: fields,
          PreviousFields: { Balance: lineBalance(before, currency) },
        },
      };
}

/** One validated transaction of an account_tx page: its sender, receiver, delivery and nodes. */
interface XrplTx {
  readonly account: string;
  readonly destination?: string;
  readonly delivered?: unknown;
  readonly nodes: readonly unknown[];
}

/**
 * A rippled server answering ledger_entry with `holder`'s USDC line at `lineValue` (from the
 * holder's side; null for none) and account_tx with `transactions`.
 */
function xrplServer(holder: string, lineValue: string | null, transactions: readonly XrplTx[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { method } = JSON.parse(requestBodyText(init?.body ?? "")) as { method: string };
      const result =
        method === "ledger_entry"
          ? lineValue === null
            ? { status: "error", error: "entryNotFound", validated: true, ledger_index: 100 }
            : {
                status: "success",
                validated: true,
                ledger_index: 100,
                node: {
                  LedgerEntryType: "RippleState",
                  Balance: lineBalance(lineValue),
                  HighLimit: limit(XRPL_ISSUER),
                  LowLimit: limit(holder),
                },
              }
          : {
              status: "success",
              account: holder,
              ledger_index_min: 32570,
              transactions: transactions.map((tx, index) => ({
                validated: true,
                tx: {
                  TransactionType: "Payment",
                  Account: tx.account,
                  Destination: tx.destination ?? tx.account,
                  date: 800_000_000 + index,
                  hash: String(index).padStart(64, "A"),
                },
                meta: {
                  TransactionResult: "tesSUCCESS",
                  AffectedNodes: tx.nodes,
                  ...(tx.delivered === undefined ? {} : { delivered_amount: tx.delivered }),
                },
              })),
            };
      return new Response(JSON.stringify({ result }));
    }),
  );
}

/** USDC delivered in `value`, as meta.delivered_amount writes it. */
const deliveredUsdc = (value: string) => ({ currency: XRPL_CODE, issuer: XRPL_ISSUER, value });

describe("XRP Ledger amounts", () => {
  const holder = "rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3";
  it("reads a line's holding and its changes at the places they need", async () => {
    xrplServer(holder, "1.234567890123", [
      {
        account: XRPL_ISSUER,
        destination: holder,
        delivered: deliveredUsdc("1.234567890123"),
        nodes: [lineChange(holder, XRPL_ISSUER, null, "1.234567890123")],
      },
      {
        account: XRPL_ISSUER,
        destination: holder,
        delivered: deliveredUsdc("0.5"),
        nodes: [lineChange(holder, XRPL_ISSUER, "1.234567890123", "1.734567890123")],
      },
    ]);
    const service = allTokensService();
    const view = await service.balances("usdc", "xrp", "mainnet", [holder]);
    expect(view.decimals).toBe(12);
    expect(view.entries).toEqual([{ address: holder, balance: "1234567890123", used: true }]);
    expect(await service.history("usdc", "xrp", "mainnet", holder)).toMatchObject({
      status: "complete",
      decimals: 12,
      totalReceivedAtomic: "1734567890123",
      totalSentAtomic: "0",
      transactionCount: 2,
    });
  });

  it("counts the holder's own trust line change, never the amount a payment delivered", async () => {
    const merchant = "rPEPPER7kfTD9w2To4CQk6UCfuHM9c6GDY";
    const other = "rLNaPoKeeBjZe2qs6x52yVPZpZ8td4dc6w";
    xrplServer(holder, "120", [
      // The issuer pays the holder 100 USDC: the line is opened with them.
      {
        account: XRPL_ISSUER,
        destination: holder,
        delivered: deliveredUsdc("100"),
        nodes: [lineChange(holder, XRPL_ISSUER, null, "100")],
      },
      // The holder pays a merchant 100 USDC with XRP: the holder's own USDC line does not move.
      {
        account: holder,
        destination: merchant,
        delivered: deliveredUsdc("100"),
        nodes: [lineChange(merchant, XRPL_ISSUER, "0", "100")],
      },
      // XRP converted into 50 USDC by a payment to itself: received, never sent as well.
      {
        account: holder,
        destination: holder,
        delivered: deliveredUsdc("50"),
        nodes: [lineChange(holder, XRPL_ISSUER, "100", "150")],
      },
      // 30 USDC spent to deliver another currency, and lines of another currency or issuer.
      {
        account: holder,
        destination: merchant,
        delivered: { currency: "EUR", issuer: other, value: "27" },
        nodes: [
          lineChange(holder, XRPL_ISSUER, "150", "120"),
          lineChange(holder, XRPL_ISSUER, "0", "5", "EUR"),
          lineChange(holder, other, "0", "7"),
        ],
      },
    ]);
    expect(await allTokensService().history("usdc", "xrp", "mainnet", holder)).toMatchObject({
      status: "complete",
      decimals: 6,
      totalReceivedAtomic: "150000000",
      totalSentAtomic: "30000000",
      transactionCount: 3,
    });
  });

  it("reads a holder on a line's high side with the balance's sign turned", async () => {
    // A line's Balance is its low account's holding: the issuer low and the holder high hold -40.
    const high = "rUpy3eEg8rqjqfUoLeBnZkscbKbFsKXC3v";
    xrplServer(high, null, [
      {
        account: XRPL_ISSUER,
        destination: high,
        delivered: deliveredUsdc("40"),
        nodes: [lineChange(XRPL_ISSUER, high, "-10", "-50")],
      },
      {
        account: high,
        destination: XRPL_ISSUER,
        delivered: deliveredUsdc("15"),
        nodes: [lineChange(XRPL_ISSUER, high, "-50", "-35")],
      },
    ]);
    expect(await allTokensService().history("usdc", "xrp", "mainnet", high)).toMatchObject({
      status: "complete",
      totalReceivedAtomic: "40000000",
      totalSentAtomic: "15000000",
    });
  });

  it("rounds dust finer than the places the tools write toward zero instead of failing", async () => {
    // 2.000000000000001 × 10^-20 needs 35 places; the tools write 30.
    xrplServer(holder, "1.5e-40", [
      {
        account: XRPL_ISSUER,
        destination: holder,
        nodes: [lineChange(holder, XRPL_ISSUER, "0", "2.000000000000001e-20")],
      },
    ]);
    const service = allTokensService();
    const view = await service.balances("usdc", "xrp", "mainnet", [holder]);
    // The line still marks the address used, while its dust rounds to nothing, which the entry says.
    expect(view.entries).toEqual([{ address: holder, balance: "0", used: true, rounded: true }]);
    const history = await service.history("usdc", "xrp", "mainnet", holder);
    expect(history).toMatchObject({ decimals: 20, totalReceivedAtomic: "2" });
    expect(history.note).toContain("rounded toward zero");
  });
});

describe("a rounded XRP Ledger balance", () => {
  const holder = "rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3";

  it.each([
    ["0", { balance: "0", used: true }],
    ["1e-30", { balance: "1", used: true }],
    ["1e-31", { balance: "0", used: true, rounded: true }],
    ["1.5e-30", { balance: "1", used: true, rounded: true }],
  ])("is marked for a holding of %s", async (held, entry) => {
    xrplServer(holder, held, []);
    const view = await allTokensService().balances("usdc", "xrp", "mainnet", [holder]);
    expect(view.entries).toEqual([{ address: holder, ...entry }]);
  });
});

describe("Hedera token histories", () => {
  /** A mirror node holding the account 0.0.12345, deleted or live, whose pages hold nothing. */
  function mirrorNode(deleted: boolean, delayMs = 0) {
    let page = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((resolve, reject) => {
            const url = requestUrl(input);
            const body = url.includes("/api/v1/accounts/")
              ? {
                  account: "0.0.12345",
                  deleted,
                  balance: { balance: 0 },
                  evm_address: null,
                  key: null,
                  created_timestamp: "1600000000.000000000",
                }
              : {
                  transactions: [],
                  links: {
                    next: `/api/v1/transactions?account.id=0.0.12345&order=asc&limit=100&timestamp=gt:16000${String((page += 1)).padStart(5, "0")}.000000000`,
                  },
                };
            const timer = setTimeout(() => resolve(new Response(JSON.stringify(body))), delayMs);
            init?.signal?.addEventListener("abort", () => {
              clearTimeout(timer);
              reject(init.signal?.reason);
            });
          }),
      ),
    );
  }

  it("call a history partial when the value names only a deleted account", async () => {
    mirrorNode(true);
    const history = await allTokensService().history("usdc", "hedera", "mainnet", "0.0.12345");
    expect(history.status).toBe("partial");
    expect(history.totalReceivedAtomic).toBeNull();
    expect(history.note).toContain("0.0.12345");
  });

  it("say that a history running past its time limit timed out, not that it was cancelled", async () => {
    vi.useFakeTimers();
    // Each answer takes 25 seconds: the fifth page is still on its way at 120 seconds.
    mirrorNode(false, 25_000);
    const pending = allTokensService().history("usdc", "hedera", "mainnet", "0.0.12345");
    const refused = expect(pending).rejects.toThrow(/timed out after 120 seconds/u);
    await vi.advanceTimersByTimeAsync(130_000);
    await refused;
  });
});

describe("Hedera token histories of the accounts one key controls (AUD-039-FUN004)", () => {
  // A synthetic Ed25519 key's alias and two accounts of that key.
  const alias = `0.0.302a300506032b6570032100${"5a".repeat(32)}`;
  const [first, second] = ["0.0.5000", "0.0.5001"] as const;
  const token = tokenNetwork("usdc", "hedera").id;
  const one = "1700000100.000000000";
  const two = "1700000200.000000000";

  /** A successful transaction at `time` moving the token by `amounts` at the accounts named. */
  const transaction = (time: string, amounts: Record<string, number>) => ({
    consensus_timestamp: time,
    result: "SUCCESS",
    token_transfers: Object.entries(amounts).map(([account, amount]) => ({
      account,
      amount,
      token_id: token,
    })),
  });

  type Copy = ReturnType<typeof transaction>;

  /** A mirror node whose accounts of the key each answer their history pages in turn. */
  function keyMirror(pages: Record<string, unknown[][]>) {
    const next = new Map<string, number>();
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = requestUrl(input);
      const account = (id: string, key: string) => ({
        account: id,
        deleted: false,
        balance: { balance: 100, timestamp: one, tokens: [] },
        created_timestamp: "1700000000.000000000",
        evm_address: null,
        key: { _type: "ED25519", key },
      });
      const key = /account\.publickey=([0-9a-f]+)/u.exec(url)?.[1];
      if (key !== undefined)
        return Response.json({
          accounts: [first, second].map((id) => account(id, key)),
          links: { next: null },
        });
      const named = /\/accounts\/(0\.0\.[0-9]+)\?/u.exec(url)?.[1];
      if (named !== undefined) return Response.json(account(named, "5a".repeat(32)));
      const id = /account\.id=(0\.0\.[0-9]+)/u.exec(url)?.[1] ?? "";
      const page = next.get(id) ?? 0;
      next.set(id, page + 1);
      const last = page + 1 >= (pages[id]?.length ?? 0);
      return Response.json({
        transactions: pages[id]?.[page] ?? [],
        links: {
          next: last ? null : `/api/v1/transactions?account.id=${id}&timestamp=gt:${one}`,
        },
      });
    });
  }

  it("count a transaction between two accounts of the key once and keep both movements", async () => {
    const shared = transaction(one, { [first]: -300, [second]: 300 });
    keyMirror({ [first]: [[shared]], [second]: [[shared]] });
    const history = await allTokensService().history("usdc", "hedera", "mainnet", alias);
    expect(history).toMatchObject({
      status: "complete",
      transactionCount: 1,
      totalReceivedAtomic: "300",
      totalSentAtomic: "300",
      firstSeen: "2023-11-14T22:15:00.000Z",
    });
  });

  it("count two transactions of the key's accounts as two", async () => {
    keyMirror({
      [first]: [[transaction(one, { [first]: -300, [second]: 300 })]],
      [second]: [
        [transaction(one, { [first]: -300, [second]: 300 })],
        [transaction(two, { [second]: -100, "0.0.9": 100 })],
      ],
    });
    const history = await allTokensService().history("usdc", "hedera", "mainnet", alias);
    expect(history).toMatchObject({
      status: "complete",
      transactionCount: 2,
      totalReceivedAtomic: "300",
      totalSentAtomic: "400",
    });
  });

  it("count the shared transaction once when the value names one account", async () => {
    keyMirror({ [first]: [[transaction(one, { [first]: -300, [second]: 300 })]] });
    const history = await allTokensService().history("usdc", "hedera", "mainnet", first);
    expect(history).toMatchObject({
      status: "complete",
      transactionCount: 1,
      totalReceivedAtomic: "0",
      totalSentAtomic: "300",
    });
  });

  it("refuse an account's movement read again on an overlapping page", async () => {
    const shared = transaction(one, { [first]: -300, [second]: 300 });
    keyMirror({ [first]: [[shared], [shared]], [second]: [[shared]] });
    await expect(allTokensService().history("usdc", "hedera", "mainnet", alias)).rejects.toThrow(
      /a transfer read twice/u,
    );
  });

  // AUD-042-FUN008: a receiving copy without its result or its transfers is missing evidence,
  // never a transaction that moved nothing there, so the key's history never reads 0 in, 300 out.
  const missing: readonly (readonly [string, (copy: Copy) => object, RegExp])[] = [
    ["without its result", ({ result: _result, ...rest }) => rest, /without its result/u],
    ["with token transfers null", (copy) => ({ ...copy, token_transfers: null }), /transfers/u],
    ["without token transfers", ({ token_transfers: _list, ...rest }) => rest, /transfers/u],
  ];
  it.each(missing)("refuse a successful transaction's copy %s", async (_name, change, refusal) => {
    const shared = transaction(one, { [first]: -300, [second]: 300 });
    keyMirror({ [first]: [[shared]], [second]: [[change(shared)]] });
    await expect(allTokensService().history("usdc", "hedera", "mainnet", alias)).rejects.toThrow(
      refusal,
    );
  });

  // AUD-042-API008: a date keeps its consensus timestamp's milliseconds, truncated, while the
  // timestamp itself, to the nanosecond, still names the transaction.
  it("date a transfer to its consensus millisecond, and keep two within one millisecond apart", async () => {
    const history = () => allTokensService().history("usdc", "hedera", "mainnet", first);
    for (const [fraction, date] of [
      ["961124000", "2023-11-14T22:15:00.961Z"],
      ["001000000", "2023-11-14T22:15:00.001Z"],
      ["000999999", "2023-11-14T22:15:00.000Z"],
    ]) {
      const time = `1700000100.${fraction}`;
      keyMirror({ [first]: [[transaction(time, { [first]: 300, "0.0.9": -300 })]] });
      expect(await history()).toMatchObject({ firstSeen: date, lastSeen: date });
    }
    keyMirror({
      [first]: [
        [
          transaction("1700000100.961124000", { [first]: 1 }),
          transaction("1700000100.961124001", { [first]: 2 }),
        ],
      ],
    });
    expect(await history()).toMatchObject({
      transactionCount: 2,
      totalReceivedAtomic: "3",
      firstSeen: "2023-11-14T22:15:00.961Z",
      lastSeen: "2023-11-14T22:15:00.961Z",
    });
    for (const time of ["1700000100", "1700000100.1"]) {
      keyMirror({ [first]: [[transaction(time, { [first]: 1 })]] });
      await expect(history()).rejects.toThrow(/an invalid time/u);
    }
  });

  it("read a failed transaction without transfers and an empty transfer list as moving nothing", async () => {
    const shared = transaction(one, { [first]: -300, [second]: 300 });
    const { token_transfers: _list, ...failed } = { ...shared, result: "INVALID_SIGNATURE" };
    for (const copy of [failed, { ...shared, token_transfers: [] }]) {
      keyMirror({ [first]: [[shared]], [second]: [[copy]] });
      const history = await allTokensService().history("usdc", "hedera", "mainnet", alias);
      expect(history).toMatchObject({
        status: "complete",
        totalReceivedAtomic: "0",
        totalSentAtomic: "300",
      });
    }
  });
});

describe("Injective bank balances", () => {
  it("refuse a denomination the chain has no supply of rather than read every balance as 0", async () => {
    // The contract in lower case: the bank's denomination is case-sensitive, so the chain holds none.
    const row = tokenNetwork("usdc", "injective");
    const wrong = { ...row, id: row.id.toLowerCase() };
    const service = new TokenService([wrong], TOKEN_BALANCE_PROVIDERS);
    const denom = `erc20:${wrong.id}`;
    const fetch = vi.fn(async (input: RequestInfo | URL) =>
      requestUrl(input).includes("/supply/by_denom")
        ? new Response(JSON.stringify({ amount: { denom, amount: "0" } }))
        : new Response(JSON.stringify({ balance: { denom, amount: "0" } })),
    );
    vi.stubGlobal("fetch", fetch);
    const holder = service.lookup(wrong, VITALIK) ?? "";
    await expect(service.balances("usdc", "injective", "mainnet", [holder])).rejects.toThrow(
      /USDC on Injective provider returned a denomination the chain does not hold/u,
    );
  });
});

describe("Solana token accounts", () => {
  const owner = "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9";

  /** A Solana endpoint that holds no token account; the accounts each read asked for. */
  function emptySolana(): string[][] {
    const asked: string[][] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        const [call] = JSON.parse(requestBodyText(init?.body ?? "")) as {
          params: [string[]];
        }[];
        asked.push(call?.params[0] ?? []);
        return new Response(
          JSON.stringify([
            { jsonrpc: "2.0", id: "accounts", result: { context: { slot: 1 }, value: [null] } },
          ]),
        );
      }),
    );
    return asked;
  }

  it("derive the account under the token program the row names, and refuse a row without one", async () => {
    const row = tokenNetwork("usdc", "solana");
    expect(row.tokenProgram).toBe(SPL_TOKEN_PROGRAM);
    const asked = emptySolana();
    const token2022 = { ...row, tokenProgram: TOKEN_2022_PROGRAM };
    const service = new TokenService([token2022], TOKEN_BALANCE_PROVIDERS);
    const view = await service.balances("usdc", "solana", "mainnet", [owner]);
    expect(view.entries).toEqual([{ address: owner, balance: "0", used: false }]);
    const account = associatedTokenAccount(owner, row.id, TOKEN_2022_PROGRAM);
    expect(account).not.toBe(associatedTokenAccount(owner, row.id));
    expect(asked).toEqual([[account]]);
    const { tokenProgram: _program, ...unnamed } = row;
    const refused = new TokenService([unnamed], TOKEN_BALANCE_PROVIDERS);
    await expect(refused.balances("usdc", "solana", "mainnet", [owner])).rejects.toThrow(
      /USDC on Solana names no token program/u,
    );
    expect(asked).toHaveLength(1);
  });
});

describe("the shared address and amount forms", () => {
  it("read a TON account and a Horizon amount in one module each", () => {
    const raw = "0:335996ba9cce6625ebfdd7019ced50927c1a08b1846a289a55efc37c01d77df9";
    expect(tonAccountHex("UQAzWZa6nM5mJev91wGc7VCSfBoIsYRqKJpV78N8Add9-RKY")).toBe(raw.slice(2));
    expect(tonAccountHex(raw)).toBe(raw.slice(2));
    expect(tonAccountHex(7)).toBeNull();
    expect(HORIZON_AMOUNT.test("12.5000000")).toBe(true);
    expect(HORIZON_AMOUNT.test("12.500000")).toBe(false);
  });
});

describe("rate limits", () => {
  it("ask a 429 again once after the wait its Retry-After names", async () => {
    vi.useFakeTimers();
    const replies = [
      new Response("{}", { status: 429, headers: { "retry-after": "3" } }),
      new Response(
        JSON.stringify({ result: { result: true }, constant_result: ["0".repeat(63) + "7"] }),
      ),
    ];
    const fetch = vi.fn(async (_input: RequestInfo | URL) => replies.shift());
    vi.stubGlobal("fetch", fetch);
    const pending = allTokensService().balances("usdt", "tron", "mainnet", [
      "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH",
    ]);
    await vi.advanceTimersByTimeAsync(2_999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toMatchObject({ entries: [{ balance: "7", used: true }] });
    expect(requestUrl(fetch.mock.calls[1]?.[0] ?? "")).toBe(
      "https://api.trongrid.io/wallet/triggerconstantcontract",
    );
  });

  it("fail on a second 429 rather than read the balance as zero", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 429 })),
    );
    const pending = allTokensService().balances("usdt", "tron", "mainnet", [
      "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH",
    ]);
    const refused = expect(pending).rejects.toThrow(/HTTP status 429/u);
    await vi.advanceTimersByTimeAsync(2_000);
    await refused;
  });
});

describe("paces shared with the account coins' readers", () => {
  it("keep TON Center's one pace between a TON account read and a jetton read", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const times: number[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        times.push(performance.now());
        const url = requestUrl(input);
        const body = url.includes("walletInformation")
          ? { status: "uninitialized", balance: "0", last_transaction_lt: "0" }
          : { jetton_wallets: [] };
        return new Response(JSON.stringify(body));
      }),
    );
    const paces = new OriginPaces();
    const ton = accountCoin("ton");
    const reader = new AccountStatesReader(ton, TONCENTER_PROVIDER, paces);
    const tokens = new TokenService(
      [tokenNetwork("usdt", "ton")],
      TOKEN_BALANCE_PROVIDERS,
      {},
      paces,
    );
    const owner = "UQAzWZa6nM5mJev91wGc7VCSfBoIsYRqKJpV78N8Add9-RKY";
    const account = reader.read([owner]);
    const token = tokens.balances("usdt", "ton", "mainnet", [owner]);
    await vi.advanceTimersByTimeAsync(5_000);
    await Promise.all([account, token]);
    const [first = 0, second = 0] = times;
    expect(second - first).toBeGreaterThanOrEqual(1100);
  });
});
