// The token service's admission of requests and answers, the token rows it reads, and the exact
// amounts of the networks whose amounts are decimal text (Stellar, the XRP Ledger).
import { afterEach, describe, expect, it, vi } from "vitest";
import { associatedTokenAccount } from "@ckd/coins/solana/token-account.js";
import { STABLECOINS } from "@ckd/coins/stablecoins/table.js";
import { assertTokenBalancesView } from "../src/tokens/token-facts.js";
import { parseExactDecimal, unitsAt } from "../src/tokens/exact-decimal.js";
import {
  allTokensService,
  TOKEN_BALANCE_PROVIDERS,
  TOKEN_HISTORY_PROVIDERS,
  TOKEN_NETWORKS,
  tokenNetwork,
} from "../src/tokens/token-networks.js";
import { TokenService } from "../src/tokens/token-service.js";
import { accountCoin } from "../src/account-coins.js";
import { TONCENTER_PROVIDER } from "../src/account-coins/toncenter.js";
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

/** A rippled server answering ledger_entry and account_tx for one holder of USDC. */
function xrplServer(holder: string, lineValue: string, delivered: string[]) {
  const facts = tokenNetwork("usdc", "xrp");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { method } = JSON.parse(requestBodyText(init?.body ?? "")) as { method: string };
      const result =
        method === "ledger_entry"
          ? {
              status: "success",
              validated: true,
              ledger_index: 100,
              node: {
                LedgerEntryType: "RippleState",
                Balance: {
                  currency: facts.code,
                  issuer: "rrrrrrrrrrrrrrrrrrrrBZbvji",
                  value: lineValue,
                },
                HighLimit: { currency: facts.code, issuer: facts.id, value: "0" },
                LowLimit: { currency: facts.code, issuer: holder, value: "1000000" },
              },
            }
          : {
              status: "success",
              account: holder,
              ledger_index_min: 32570,
              transactions: delivered.map((value, index) => ({
                validated: true,
                tx: {
                  TransactionType: "Payment",
                  Account: facts.id,
                  Destination: holder,
                  date: 800_000_000 + index,
                  hash: String(index).padStart(64, "A"),
                },
                meta: {
                  TransactionResult: "tesSUCCESS",
                  delivered_amount: { currency: facts.code, issuer: facts.id, value },
                },
              })),
            };
      return new Response(JSON.stringify({ result }));
    }),
  );
}

describe("XRP Ledger amounts", () => {
  const holder = "rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3";
  it("reads a line's holding and delivered payments at the places they need", async () => {
    xrplServer(holder, "1.234567890123", ["1.234567890123", "0.5"]);
    // The row without its incomplete note, to see the sums the reader makes.
    const { history: rowHistory, ...row } = tokenNetwork("usdc", "xrp");
    if (rowHistory === undefined) throw new Error("No XRP Ledger history.");
    const { incomplete, ...whole } = rowHistory;
    const service = new TokenService(
      [{ ...row, history: whole }],
      TOKEN_BALANCE_PROVIDERS,
      TOKEN_HISTORY_PROVIDERS,
    );
    const view = await service.balances("usdc", "xrp", "mainnet", [holder]);
    expect(view.decimals).toBe(12);
    expect(view.entries).toEqual([{ address: holder, balance: "1234567890123", used: true }]);
    expect(await service.history("usdc", "xrp", "mainnet", holder)).toMatchObject({
      status: "complete",
      decimals: 12,
      totalReceivedAtomic: "1734567890123",
      transactionCount: 2,
    });
    // As the build reads it, the history leaves its sums out: offers and AMM trades are not read.
    xrplServer(holder, "1.234567890123", ["0.5"]);
    const built = await allTokensService().history("usdc", "xrp", "mainnet", holder);
    expect(built).toMatchObject({ status: "partial", totalReceivedAtomic: null });
    expect(built.note).toContain(incomplete);
    // What was read is told in the note, never as lifetime totals.
    expect(built.note).toContain("received 0.5 USDC, sent 0 USDC");
  });

  it("refuses an amount finer than the places the tools write", async () => {
    xrplServer(holder, "1e-31", []);
    await expect(allTokensService().balances("usdc", "xrp", "mainnet", [holder])).rejects.toThrow(
      /finer than 30 decimal places/u,
    );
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
