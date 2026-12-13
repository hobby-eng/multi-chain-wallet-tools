// The Viewer's stablecoin lookups on the answers recorded for the providers' tests
// (test/fixtures/tokens/): one typed address read on every network of the token that takes it.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { allTokensService } from "@ckd/public-data-providers/tokens/token-networks.js";
import { requestBodyText, requestUrl } from "../../../test/support/fetch-request.js";
import { createTokenActivityAdapter } from "../src/activity-token.js";
import { publicActivityRows } from "../src/export-public.js";
import { atCommonScale } from "../src/external-result-summary.js";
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
    recordedProviders(["usdt-ethereum", "usdt-avalanche"]);
    const usdt = createTokenActivityAdapter(USDT, allTokensService());
    const results = await usdt.queryAll?.(VITALIK, "mainnet", new AbortController().signal);
    expect(
      results?.map(({ coin, balanceAtomic, token }) => [coin, balanceAtomic, token?.networkName]),
    ).toEqual([
      ["ethereum", 337290488n, "Ethereum"],
      ["avalanche", 2002129n, "Avalanche C-Chain"],
    ]);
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
    recordedProviders(["usdt-ethereum", "usdt-avalanche"], ["api.routescan.io"]);
    const usdt = createTokenActivityAdapter(USDT, allTokensService());
    const results = await usdt.queryAll?.(VITALIK, "mainnet", new AbortController().signal);
    expect(results?.map(({ balanceAtomic }) => balanceAtomic)).toEqual([337290488n, 2002129n]);
    for (const { history } of results ?? []) {
      expect(history.status).toBe("unavailable");
      expect(history.totalReceivedAtomic).toBeNull();
      expect(history.note).toContain("history provider failed");
    }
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
