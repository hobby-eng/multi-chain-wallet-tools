// The TON account reader on the public responses of test/fixtures/account-coins/
// (account-coin-fixture.ts): its liteserver answers, TON Center's rate limit and its pace.
import { afterEach, describe, expect, it, vi } from "vitest";
import { tonAccountId, tonFriendlyAddress } from "@ckd/coins/ton/address.js";
import { accountCoin, accountStatesReader } from "../src/account-coins.js";
import { provider, read, recorded, restoreClockAndFetch } from "./account-coin-fixture.js";

afterEach(restoreClockAndFetch);

const TON = {
  trust: "UQAzWZa6nM5mJev91wGc7VCSfBoIsYRqKJpV78N8Add9-RKY", // m/44'/607'/0', v4R2
  trustSixth: "UQDXMfQkzNDVkxAfR5EZ0TMEEwujq6jKInAtoBfxj55OyF_p", // m/44'/607'/5'
  ledger: "UQAhEnZmOZ4XCJ1BKsvvt4D1DobiFgIf8nbZdTiT0l-8mOpj", // m/44'/607'/0'/0'/0'/0'
  trustRaw: "0:335996ba9cce6625ebfdd7019ced50927c1a08b1846a289a55efc37c01d77df9",
};

describe("TON's reader", () => {
  const center = "https://toncenter.com/api/v3/walletInformation";
  const fakeClock = () =>
    vi.useFakeTimers({ now: 0, toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });

  it("reads an active wallet's seqno from a liteserver, and an uninitialized address with nothing as unused", async () => {
    const { sent, mostPending } = provider(({ url }) =>
      recorded(url.includes(encodeURIComponent(TON.trust)) ? "ton-active" : "ton-uninit"),
    );
    const view = await read("ton", [TON.trust, TON.ledger]);
    expect(mostPending()).toBe(1);
    expect(sent.map(({ url }) => url)).toEqual(
      [TON.trust, TON.ledger].map(
        (address) => `${center}?address=${encodeURIComponent(address)}&use_v2=true`,
      ),
    );
    expect(view).toEqual({
      coin: "ton",
      height: null,
      entries: [
        { address: TON.trust, exists: true, used: true, balance: "0", sequence: "84" },
        { address: TON.ledger, exists: false, used: false, balance: "0", sequence: null },
      ],
    });
  });

  it.each([
    [
      "an uninitialized account that received TON",
      { last_transaction_lt: "47000001", balance: "5" },
      { exists: true, used: true, balance: "5", sequence: null },
    ],
    [
      "an uninitialized account with a transaction and nothing left",
      { last_transaction_lt: "47000001" },
      { exists: true, used: true, balance: "0", sequence: null },
    ],
    [
      "a frozen account",
      { status: "frozen", last_transaction_lt: "47000001" },
      { exists: true, used: true, balance: "0", sequence: null },
    ],
  ])("reads %s", async (_name, change, expected) => {
    provider(() => ({ ...(recorded("ton-uninit") as object), ...change }));
    expect((await read("ton", [TON.ledger])).entries[0]).toEqual({
      address: TON.ledger,
      ...expected,
    });
  });

  it.each([
    ["an unknown status", { status: "deleted" }],
    // The indexer's statuses, which a liteserver's answer does not use.
    ["the indexer's uninit", { status: "uninit" }],
    ["the indexer's nonexist", { status: "nonexist" }],
    ["a malformed seqno", { seqno: -1 }],
    ["no transaction mark", { last_transaction_lt: undefined }],
  ])("refuses %s", async (_name, change) => {
    provider(() => ({ ...(recorded("ton-active") as object), ...change }));
    await expect(read("ton", [TON.trust])).rejects.toMatchObject({ code: "account.response" });
  });

  it("asks again once, a pace later, after TON Center's rate limit, and fails on a second", async () => {
    fakeClock();
    const times: number[] = [];
    const answers = [429, 200, 429, 429];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        times.push(performance.now());
        const status = answers.shift() ?? 200;
        const body = status === 429 ? recorded("ton-rate-limited") : recorded("ton-active");
        return new Response(JSON.stringify(body), { status });
      }),
    );
    const reader = accountStatesReader(accountCoin("ton"));
    const first = reader.read([TON.trust]);
    await vi.advanceTimersByTimeAsync(1100);
    expect((await first).entries[0]?.sequence).toBe("84");
    expect(times).toEqual([0, 1100]);
    const second = reader.read([TON.trust]);
    const failed = expect(second).rejects.toThrow(/HTTP 429/u);
    await vi.advanceTimersByTimeAsync(5000);
    await failed;
    // The next lookup waited a pace after the last answer, and then a pace before its retry.
    expect(times).toEqual([0, 1100, 2200, 3300]);
  });

  it("paces its requests from the end of the last one, across lookups", async () => {
    fakeClock();
    const times: number[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        times.push(performance.now());
        // Each request takes half a second, as over a slow connection.
        await new Promise((resolve) => setTimeout(resolve, 500));
        return new Response(JSON.stringify(recorded("ton-uninit")));
      }),
    );
    const reader = accountStatesReader(accountCoin("ton"));
    const first = reader.read([TON.trust, TON.trustSixth]);
    // A lookup that starts meanwhile waits its turn behind the first.
    const second = reader.read([TON.ledger]);
    await vi.advanceTimersByTimeAsync(10_000);
    await Promise.all([first, second]);
    expect(times).toEqual([0, 1600, 3200]);
  });

  it("lets a lookup cancelled while it waits leave its place without delaying the next", async () => {
    fakeClock();
    const times: number[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        times.push(performance.now());
        return new Response(JSON.stringify(recorded("ton-uninit")));
      }),
    );
    const reader = accountStatesReader(accountCoin("ton"));
    await reader.read([TON.trust]);
    const cancelled = Array.from({ length: 8 }, () => new AbortController());
    const outcomes = cancelled.map((controller) =>
      reader.read([TON.ledger], controller.signal).then(
        () => null,
        (cause: unknown) => cause,
      ),
    );
    for (const controller of cancelled) controller.abort();
    for (const cause of await Promise.all(outcomes))
      expect(cause).toMatchObject({ name: "AbortError" });
    const next = reader.read([TON.trustSixth]);
    await vi.advanceTimersByTimeAsync(1100);
    await next;
    expect(times).toEqual([0, 1100]);
  });

  it("takes the user-friendly forms in either alphabet and the raw form", () => {
    const ton = accountStatesReader(accountCoin("ton"));
    const accountId = tonAccountId(TON.trust);
    if (accountId === null) throw new Error("No account id.");
    const bounceable = tonFriendlyAddress(accountId, true);
    expect(bounceable.startsWith("EQ")).toBe(true);
    expect(ton.account(bounceable)).toBe(TON.trust);
    expect(ton.account(TON.trustRaw)).toBe(TON.trust);
    expect(ton.account(TON.trust.replaceAll("-", "+").replaceAll("_", "/"))).toBe(TON.trust);
    expect(ton.canonical(bounceable)).toBeNull();
    expect(ton.canonical(TON.trust)).toBe(TON.trust);
    // Another workchain (the masterchain) is not a wallet the tools read.
    expect(ton.account(TON.trustRaw.replace(/^0:/u, "-1:"))).toBeNull();
  });
});
