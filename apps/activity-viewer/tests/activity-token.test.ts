// The Viewer's stablecoin lookups on the answers recorded for the providers' tests
// (test/fixtures/tokens/): one typed address read on every network of the token that takes it.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  allTokensService,
  TOKEN_BALANCE_PROVIDERS,
  TOKEN_HISTORY_PROVIDERS,
  tokenNetwork,
} from "@ckd/public-data-providers/tokens/token-networks.js";
import { TokenService } from "@ckd/public-data-providers/tokens/token-service.js";
import { requestBodyText, requestUrl } from "../../../test/support/fetch-request.js";
import { createTokenActivityAdapter } from "../src/activity-token.js";
import { publicActivityRows } from "../src/export-public.js";
import {
  atCommonScale,
  completenessText,
  loadedBalance,
  resultHelpText,
} from "../src/external-result-summary.js";
import type { AddressResult } from "../src/external-activity.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

interface Exchange {
  readonly request: { readonly url: string; readonly body?: unknown };
  readonly response: { readonly status: number; readonly body: unknown };
}

const VITALIK = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
const USDT = { id: "usdt", label: "USDT (Tether)", symbol: "USDT" };
const USDC = { id: "usdc", label: "USDC", symbol: "USDC" };

/** The body of the answer `index` of the recording `name`. */
const recordedAnswer = (name: string, index: number): unknown =>
  (
    JSON.parse(
      readFileSync(new URL(`../../../test/fixtures/tokens/${name}.json`, import.meta.url), "utf8"),
    ) as { exchanges: Exchange[] }
  ).exchanges[index]?.response.body;

/**
 * A provider answering each recorded request of `names` (by URL and body) with its recorded answer,
 * whatever their order; `failing` hosts answer 500.
 */
function recordedProviders(names: readonly string[], failing: readonly string[] = []) {
  const answers = new Map<string, Exchange["response"]>();
  for (const name of names) {
    const { exchanges } = JSON.parse(
      readFileSync(new URL(`../../../test/fixtures/tokens/${name}.json`, import.meta.url), "utf8"),
    ) as { exchanges: Exchange[] };
    for (const { request, response } of exchanges)
      answers.set(`${request.url} ${JSON.stringify(request.body ?? null)}`, response);
  }
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    if (failing.includes(new URL(url).host)) return new Response("{}", { status: 500 });
    const body = init?.body === undefined ? null : JSON.parse(requestBodyText(init.body));
    const answer = answers.get(`${url} ${JSON.stringify(body)}`);
    if (answer === undefined) throw new Error(`Unrecorded request ${url}`);
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("a stablecoin's lookup check", () => {
  const usdt = createTokenActivityAdapter(USDT, allTokensService());
  it("reads a value in the form of the first network that takes it", () => {
    expect(usdt.normalize(VITALIK.toLowerCase(), "mainnet")).toBe(VITALIK);
    expect(usdt.normalize("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t", "mainnet")).toBe(
      "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
    );
  });
  it("refuses a value no network of the token takes, without repeating it", () => {
    // A Stellar account: USDT has no Stellar network here.
    const stellar = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
    expect(() => usdt.normalize(stellar, "mainnet")).toThrow(/USDT \(Tether\) network only/u);
    try {
      usdt.normalize(stellar, "mainnet");
    } catch (cause) {
      expect(String(cause)).not.toContain(stellar);
    }
  });
  it("offers Mainnet only and checks Solana's token account at startup", () => {
    expect(usdt.networks).toEqual(["mainnet"]);
    expect(usdt.selfTest()).toEqual(["Solana associated token account"]);
  });
});

describe("a stablecoin's lookup", () => {
  it("reads an 0x address on each EVM network of the token, one result each", async () => {
    recordedProviders(["usdt-ethereum", "usdt-avalanche", "usdt-bnb-chain"]);
    const usdt = createTokenActivityAdapter(USDT, allTokensService());
    const results = await usdt.queryAll?.(VITALIK, "mainnet", new AbortController().signal);
    expect(
      results?.map(({ coin, balanceAtomic, decimals, token }) => [
        coin,
        balanceAtomic,
        decimals,
        token?.networkName,
      ]),
    ).toEqual([
      ["ethereum", 337290488n, 6, "Ethereum"],
      ["avalanche", 2002129n, 6, "Avalanche C-Chain"],
      [
        "bnb-chain",
        1225471001558912395507n,
        18,
        "BNB Smart Chain · Binance-Peg (bridged by Binance)",
      ],
    ]);
    // Binance's copy says that Tether does not issue it, and reads no history.
    expect(results?.[2]?.details).toContainEqual([
      "Issuer",
      "Not issued by Tether: Binance mints it against tokens it holds, and only Binance redeems it.",
    ]);
    expect(results?.[2]?.history.note).toContain("balance only");
    // The summary, which adds the networks, lists the notes: it says the total holds the copy.
    expect(results?.[2]?.history.note).toContain(
      "USDT on BNB Chain is not issued by Tether: Binance mints it against tokens it holds, and only Binance redeems it.",
    );
    expect(results?.[0]?.history.note ?? "").not.toContain("not issued by");
    expect((results?.[0]?.details ?? []).map(([label]) => label)).not.toContain("Issuer");
    expect(results?.[0]?.history).toMatchObject({
      status: "complete",
      source: "Powered by Routescan.io APIs",
    });
    expect(results?.[0]?.details).toContainEqual([
      "Network fees",
      "Moving USDT on Ethereum pays fees in ETH, which this lookup does not read.",
    ]);
  });

  it("keeps a network's balance when its history provider fails, its history unknown", async () => {
    recordedProviders(["usdt-ethereum", "usdt-avalanche", "usdt-bnb-chain"], ["api.routescan.io"]);
    const usdt = createTokenActivityAdapter(USDT, allTokensService());
    const results = await usdt.queryAll?.(VITALIK, "mainnet", new AbortController().signal);
    expect(results?.map(({ balanceAtomic }) => balanceAtomic)).toEqual([
      337290488n,
      2002129n,
      1225471001558912395507n,
    ]);
    for (const { history } of (results ?? []).slice(0, 2)) {
      expect(history.status).toBe("unavailable");
      expect(history.totalReceivedAtomic).toBeNull();
      expect(history.note).toContain("history provider failed");
    }
  });

  it("shows a network whose balance read failed as unavailable and reads the others", async () => {
    recordedProviders(
      ["usdt-ethereum", "usdt-avalanche", "usdt-bnb-chain"],
      ["avalanche-c-chain-rpc.publicnode.com"],
    );
    const usdt = createTokenActivityAdapter(USDT, allTokensService());
    const results = (await usdt.queryAll?.(VITALIK, "mainnet", new AbortController().signal)) ?? [];
    expect(
      results.map(({ coin, balanceAtomic, history }) => [coin, balanceAtomic, history.status]),
    ).toEqual([
      ["ethereum", 337290488n, "complete"],
      ["avalanche", null, "unavailable"],
      ["bnb-chain", 1225471001558912395507n, "unsupported"],
    ]);
    expect(results[1]?.history.note).toContain("balance provider failed");
    // The summary adds the networks it read, at BNB Smart Chain's 18 places, and names the one it
    // leaves out.
    expect(loadedBalance(atCommonScale(usdt, results).loaded).balance).toBe(
      337290488n * 10n ** 12n + 1225471001558912395507n,
    );
    expect(resultHelpText(results, loadedBalance(results), 0)).toContain(
      "The balance leaves out Avalanche C-Chain, whose balance could not be read",
    );
  });

  it("says a zero balance on a network without token accounts is no balance, not no account", async () => {
    // Tron keeps no token account: an address that spent all its USDT holds nothing there. The
    // service reads no history of it (no history reader given).
    const tron = tokenNetwork("usdt", "tron");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ result: { result: true }, constant_result: ["0".repeat(64)] }),
          ),
      ),
    );
    const usdt = createTokenActivityAdapter(
      USDT,
      new TokenService([tron], TOKEN_BALANCE_PROVIDERS),
    );
    const [result] =
      (await usdt.queryAll?.(
        "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH",
        "mainnet",
        new AbortController().signal,
      )) ?? [];
    expect(result?.details).toContainEqual([
      "Token account",
      "No balance now; this network keeps no token account",
    ]);
  });

  it("reads a network without a keyless history as balance only", async () => {
    recordedProviders(["usdc-solana"]);
    const usdc = createTokenActivityAdapter(USDC, allTokensService());
    const [result] =
      (await usdc.queryAll?.(
        "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9",
        "mainnet",
        new AbortController().signal,
      )) ?? [];
    expect(result).toMatchObject({ coin: "solana", balanceAtomic: 1972502781730n, decimals: 6 });
    expect(result?.history.status).toBe("unsupported");
    expect(result?.history.note).toContain("No provider without a key serves");
  });

  // AUD-048-UI004: only the associated token account is read, held, empty or absent.
  it("names the one Solana token account it read, on the card and in the exports", async () => {
    const owner = "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9";
    const service = new TokenService([tokenNetwork("usdc", "solana")], TOKEN_BALANCE_PROVIDERS);
    const usdc = createTokenActivityAdapter(USDC, service);
    for (const [amount, held] of [
      ["1972502781730", "Opened for the token"],
      ["0", "Opened for the token"],
      [null, "None"],
    ] as const) {
      const answer = recordedAnswer("usdc-solana", 0) as {
        result: { value: ({ data: { parsed: { info: { tokenAmount: object } } } } | null)[] };
      }[];
      const [account] = answer[0]!.result.value;
      if (amount === null) answer[0]!.result.value = [null];
      else
        Object.assign(account!.data.parsed.info.tokenAmount, { amount, uiAmountString: undefined });
      vi.stubGlobal("fetch", async () => Response.json(answer));
      const results = await usdc.queryAll!(owner, "mainnet", new AbortController().signal);
      expect(results[0]?.balanceAtomic).toBe(BigInt(amount ?? 0));
      expect(results[0]?.details).toContainEqual([
        "Associated token account",
        `${held}; other accounts of the address are not read`,
      ]);
      const [header = [], row = []] = publicActivityRows({
        coin: "usdc",
        asset: "USDC",
        decimals: 6,
        network: "mainnet",
        mode: "single",
        results,
      });
      expect(row[header.indexOf("note")]).toContain(
        "USDC on Solana: the balance is that of the address's associated token account; its other token accounts are not read.",
      );
    }
  });

  // AUD-048-UI005: the balance keeps its own rounding note, whatever becomes of the history.
  it.each([
    ["0", null, null],
    ["1e-30", null, null],
    [
      "1.5e-40",
      /above zero, though too small to write/u,
      /^Above zero, but less than 10\^-30 USDC/u,
    ],
    ["1.5e-30", /rounded toward zero at 10\^-30 USDC\./u, /^Rounded toward zero at 10\^-30 USDC/u],
  ])("says whether an XRP Ledger holding of %s was rounded", async (held, note, detail) => {
    const holder = "rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3";
    // The network's row without its provider's pace: the answers here are the test's own.
    const paced = tokenNetwork("usdc", "xrp");
    const row = {
      ...paced,
      balance: { ...paced.balance, pace: 0 },
      history: { ...paced.history!, pace: 0 },
    };
    const line = (currency: string, value: string, issuer: string) => ({ currency, value, issuer });
    const node = {
      LedgerEntryType: "RippleState",
      Balance: line(row.code!, `-${held}`, "rrrrrrrrrrrrrrrrrrrrBZbvji"),
      LowLimit: line(row.code!, "0", row.id),
      HighLimit: line(row.code!, "0", holder),
    };
    for (const historyServed of [true, false]) {
      vi.stubGlobal("fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
        const { method } = JSON.parse(requestBodyText(init?.body ?? "")) as { method: string };
        if (method === "ledger_entry")
          return Response.json({
            result: { status: "success", validated: true, ledger_index: 100, node },
          });
        if (!historyServed) return new Response("{}", { status: 403 });
        return Response.json({
          result: { status: "success", account: holder, ledger_index_min: 1, transactions: [] },
        });
      });
      const usdc = createTokenActivityAdapter(
        USDC,
        new TokenService([row], TOKEN_BALANCE_PROVIDERS, TOKEN_HISTORY_PROVIDERS),
      );
      const [result] = await usdc.queryAll!(holder, "mainnet", new AbortController().signal);
      expect(result?.history.status === "unavailable").toBe(!historyServed);
      const rounding = result?.details?.find(([name]) => name === "Balance rounding")?.[1];
      if (note === null || detail === null) {
        expect(result?.history.note).not.toContain("the balance is rounded");
        expect(rounding).toBeUndefined();
      } else {
        expect(result?.history.note).toMatch(note);
        expect(rounding).toMatch(detail);
      }
    }
  });
});

describe("a stablecoin's results together", () => {
  const result = (coin: string, balance: bigint, decimals: number): AddressResult => ({
    coin,
    address: coin,
    balanceAtomic: balance,
    decimals,
    nonce: null,
    blockHeight: null,
    token: { network: coin, networkName: coin, id: `${coin}-id`, feeCoin: "X" },
    history: {
      asset: "USDC",
      atomicUnit: "base unit",
      decimals,
      status: "complete",
      source: "",
      scope: "",
      note: "",
      totalReceivedAtomic: balance.toString(),
      totalSentAtomic: "0",
      totalFeesAtomic: null,
      firstSeen: null,
      lastSeen: null,
      firstReceived: null,
      lastReceived: null,
      firstSpent: null,
      lastSpent: null,
      transactionCount: 1,
      pendingTransactionCount: null,
    },
  });

  it("are added in one unit, at the most decimal places any network writes", () => {
    // 1.5 USDC on Base (6 places) and 2.25 USDC on Stellar (7 places).
    const loaded = [result("base", 1_500_000n, 6), result("stellar", 22_500_000n, 7)];
    const { metadata, loaded: scaled } = atCommonScale({ decimals: 6 }, loaded);
    expect(metadata.decimals).toBe(7);
    expect(scaled.map(({ balanceAtomic }) => balanceAtomic)).toEqual([15_000_000n, 22_500_000n]);
    expect(scaled[0]?.history.totalReceivedAtomic).toBe("15000000");
  });

  it("name why their histories are not whole instead of blaming a page limit", () => {
    const balanceOnly = {
      ...result("arbitrum", 1n, 6),
      token: { network: "arbitrum", networkName: "Arbitrum One", id: "a", feeCoin: "ETH" },
    };
    balanceOnly.history = { ...balanceOnly.history, status: "unsupported" };
    const text = completenessText({}, [result("base", 1n, 6), balanceOnly]);
    expect(text).not.toContain("pagination");
    expect(text).toContain("Balance only, no history read: Arbitrum One.");
  });

  it("export each network's row with its own places, network and token identifier", () => {
    const rows = publicActivityRows({
      coin: "usdc",
      asset: "USDC",
      decimals: 6,
      network: "mainnet",
      mode: "single",
      results: [result("base", 1_500_000n, 6), result("stellar", 22_500_000n, 7)],
    });
    const header = rows[0] ?? [];
    const column = (row: readonly unknown[], name: string) => row[header.indexOf(name)];
    expect(
      rows
        .slice(1)
        .map((row) => [
          column(row, "decimals"),
          column(row, "balance_atomic"),
          column(row, "token_network"),
          column(row, "token_id"),
        ]),
    ).toEqual([
      [6, "1500000", "base", "base-id"],
      [7, "22500000", "stellar", "stellar-id"],
    ]);
  });
});
