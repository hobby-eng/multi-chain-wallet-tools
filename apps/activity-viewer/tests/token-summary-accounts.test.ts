import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TokenService } from "@ckd/public-data-providers/tokens/token-service.js";
import {
  allTokensService,
  TOKEN_BALANCE_PROVIDERS,
  TOKEN_HISTORY_PROVIDERS,
  tokenNetwork,
} from "@ckd/public-data-providers/tokens/token-networks.js";
import { hederaLookupOf } from "@ckd/coins/hedera/account.js";
import { createTokenActivityAdapter } from "../src/activity-token.js";
import {
  atCommonScale,
  countedOnce,
  distinctHistories,
  loadedBalance,
  resultHelpText,
  summaryStats,
} from "../src/external-result-summary.js";
import type { AddressResult, ExternalActivityAdapter } from "../src/external-activity.js";

// The recorded mirror-node answers for the Hedera account 0.0.439909, which holds 162,296,466 USDC
// base units; its long-zero EVM address names the same account.
const FIXTURE = JSON.parse(
  readFileSync(new URL("../../../test/fixtures/tokens/usdc-hedera.json", import.meta.url), "utf8"),
) as { exchanges: { response: { body: unknown } }[] };
const LONG_ZERO = "0x000000000000000000000000000000000006b665";

afterEach(() => vi.unstubAllGlobals());

describe("a stablecoin summary", () => {
  it("counts a Hedera account two lookups reach once", async () => {
    const [account, tokens] = FIXTURE.exchanges.map(({ response }) => response.body);
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("/tokens?token.id=")) return Response.json(tokens);
      if (url.includes("/api/v1/accounts/0.0.439909?") || url.includes(`/accounts/${LONG_ZERO}?`))
        return Response.json(account);
      throw new Error(`Unexpected request ${url}`);
    });
    const service = new TokenService([tokenNetwork("usdc", "hedera")], TOKEN_BALANCE_PROVIDERS, {});
    const usdc = createTokenActivityAdapter({ id: "usdc", label: "USDC", symbol: "USDC" }, service);
    const signal = new AbortController().signal;
    const loaded = [
      ...(await usdc.queryAll!("0.0.439909", "mainnet", signal, {})),
      ...(await usdc.queryAll!(LONG_ZERO, "mainnet", signal, {})),
    ];
    expect(loaded.map(({ accounts }) => accounts)).toEqual([
      [{ id: "0.0.439909", balance: 162_296_466n }],
      [{ id: "0.0.439909", balance: 162_296_466n }],
    ]);
    const total = loadedBalance(countedOnce(atCommonScale(usdc, loaded).loaded));
    expect(total).toEqual({ balance: 162_296_466n, repeated: 1, conflicting: [] });
  });

  it("adds the history of a Hedera account two lookups reach once after it left the token (B1-V-API001)", async () => {
    // Synthetic mirror-node answers: the account 0.0.5000, typed by its number and by its Ed25519
    // key alias, received 300 and sent 300 base units of USDC, then dissociated the token.
    const ACCOUNT = "0.0.5000";
    const ALIAS = `0.0.302a300506032b6570032100${"5a".repeat(32)}`;
    const lookup = hederaLookupOf(ALIAS);
    if (lookup?.kind !== "key") throw new Error("The alias must name a key.");
    const account = {
      account: ACCOUNT,
      deleted: false,
      balance: { balance: 100, timestamp: "1700000000.000000000", tokens: [] },
      created_timestamp: "1700000000.000000000",
      evm_address: null,
      key: { _type: "ED25519", key: lookup.publicKey },
    };
    const transfer = (seconds: number, amount: number) => ({
      consensus_timestamp: `${seconds}.000000000`,
      result: "SUCCESS",
      token_transfers: [{ token_id: "0.0.456858", account: ACCOUNT, amount }],
    });
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes(`/api/v1/accounts/${ACCOUNT}/tokens?`))
        return Response.json({ tokens: [], links: { next: null } });
      if (url.includes(`/api/v1/accounts/${ACCOUNT}?`)) return Response.json(account);
      if (url.includes("/api/v1/accounts?account.publickey="))
        return Response.json({ accounts: [account], links: { next: null } });
      if (url.includes("/api/v1/transactions?"))
        return Response.json({
          transactions: [transfer(1_700_000_100, 300), transfer(1_700_000_200, -300)],
          links: { next: null },
        });
      throw new Error(`Unexpected request ${url}`);
    });
    const usdc = createTokenActivityAdapter(
      { id: "usdc", label: "USDC", symbol: "USDC" },
      allTokensService(),
    );
    const signal = new AbortController().signal;
    const loaded = [
      ...(await usdc.queryAll!(ACCOUNT, "mainnet", signal, {})),
      ...(await usdc.queryAll!(usdc.normalize(ALIAS, "mainnet"), "mainnet", signal, {})),
    ];
    // Each lookup names the account it found, holding none of the token now.
    expect(loaded.map(({ accounts }) => accounts)).toEqual([
      [{ id: ACCOUNT, balance: 0n }],
      [{ id: ACCOUNT, balance: 0n }],
    ]);
    const counted = countedOnce(atCommonScale(usdc, loaded).loaded);
    expect(distinctHistories(counted)).toHaveLength(1);
    const { balance, repeated } = loadedBalance(counted);
    expect({ balance, repeated }).toEqual({ balance: 0n, repeated: 1 });
    const cards = summaryStats(page, usdc, counted, counted, balance).map((card) =>
      (card as unknown as CardElement).children.slice(1).map(({ textContent }) => textContent),
    );
    expect(cards).toEqual(
      expect.arrayContaining([
        ["Current balance", "0 USDC"],
        ["Total received", "0.0003 USDC"],
        ["Total sent", "0.0003 USDC"],
        ["Transactions", "2"],
      ]),
    );
  });

  it("counts a stablecoin account once on its network, whichever form reached it", () => {
    const result = (network: string, address: string, balance: bigint) =>
      ({
        address,
        balanceAtomic: balance,
        token: { networkName: network },
      }) as unknown as AddressResult;
    // An Injective account typed as 0x… and as inj1… is read, and named, as its canonical inj1… form.
    const total = loadedBalance([
      result("Injective", "inj1account", 5n),
      result("Injective", "inj1account", 5n),
      result("Ethereum", "0xabc", 7n),
      result("Polygon", "0xabc", 11n),
    ]);
    expect(total).toEqual({ balance: 23n, repeated: 1, conflicting: [] });
  });

  // AUD-048-FUN005: the mirror node may answer the balance and the history read of one key with
  // different accounts, so the history names those it read.
  describe("of a Hedera account typed by its number and by its key", () => {
    const ACCOUNT = "0.0.5000";
    const SECOND = "0.0.5001";
    const ALIAS = `0.0.302a300506032b6570032100${"5a".repeat(32)}`;
    const publicKey = "5a".repeat(32);
    const account = (id: string, deleted = false) => ({
      account: id,
      deleted,
      balance: { balance: 0, timestamp: "1700000000.000000000", tokens: [] },
      created_timestamp: "1700000000.000000000",
      evm_address: null,
      key: { _type: "ED25519", key: publicKey },
    });

    /**
     * The summary of both lookups, the key's first where `keyFirst`, whose key read finds
     * `atBalance` and then `atHistory`: the received and sent totals and the transactions.
     */
    async function totals(
      atBalance: readonly object[],
      atHistory: readonly object[],
      keyFirst: boolean,
    ) {
      let keyReads = 0;
      vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
        const url = new URL(String(input instanceof Request ? input.url : input));
        const id = /accounts\/(0\.0\.\d+)/u.exec(url.pathname)?.[1];
        if (url.pathname.endsWith("/tokens"))
          return Response.json({ tokens: [], links: { next: null } });
        if (id !== undefined) return Response.json(account(id));
        if (url.searchParams.has("account.publickey")) {
          keyReads += 1;
          const accounts = keyReads === 1 ? atBalance : atHistory;
          return Response.json({ accounts, links: { next: null } });
        }
        const moved = url.searchParams.get("account.id");
        const transfer = (seconds: number, amount: number) => ({
          consensus_timestamp: `${seconds}.000000000`,
          result: "SUCCESS",
          token_transfers: [{ token_id: "0.0.456858", account: moved, amount }],
        });
        return Response.json({
          transactions: [transfer(1_700_000_100, 300), transfer(1_700_000_200, -300)],
          links: { next: null },
        });
      });
      const usdc = createTokenActivityAdapter(
        { id: "usdc", label: "USDC", symbol: "USDC" },
        new TokenService(
          [{ ...tokenNetwork("usdc", "hedera") }],
          TOKEN_BALANCE_PROVIDERS,
          TOKEN_HISTORY_PROVIDERS,
        ),
      );
      const signal = new AbortController().signal;
      const loaded: AddressResult[] = [];
      for (const value of keyFirst ? [ALIAS, ACCOUNT] : [ACCOUNT, ALIAS])
        loaded.push(
          ...(await usdc.queryAll!(usdc.normalize(value, "mainnet"), "mainnet", signal, {})),
        );
      const counted = countedOnce(atCommonScale(usdc, loaded).loaded);
      return summaryStats(page, usdc, counted, counted, loadedBalance(counted).balance)
        .slice(1, 4)
        .map((card) => (card as unknown as CardElement).children[2]?.textContent);
    }
    const once = ["0.0003 USDC", "0.0003 USDC", "2"];
    const unknown = ["Unavailable", "Unavailable", "Unavailable"];

    it.each([
      ["finds the account both times", [account(ACCOUNT)], [account(ACCOUNT)], once],
      ["finds it for the history only", [], [account(ACCOUNT)], once],
      ["finds it for the balance only", [account(ACCOUNT)], [], once],
      ["finds it deleted for the history", [account(ACCOUNT)], [account(ACCOUNT, true)], unknown],
      [
        "finds another account beside it for the history",
        [account(ACCOUNT)],
        [account(ACCOUNT), account(SECOND)],
        unknown,
      ],
    ])("counts its transfers once where the key %s", async (_, atBalance, atHistory, expected) => {
      for (const keyFirst of [false, true])
        expect(await totals(atBalance, atHistory, keyFirst)).toEqual(expected);
    });
  });

  // AUD-048-FUN015: nothing in two reads of one account says which is the later.
  it("gives no balance where two reads of one account differ, in either order", () => {
    const read = (balance: bigint | null) =>
      ({
        address: "typed",
        balanceAtomic: balance ?? 0n,
        accounts: balance === null ? [] : [{ id: "0.0.5", balance }],
        ...(balance === null ? { deletedAccounts: ["0.0.5"] } : {}),
        history: { note: "" },
      }) as unknown as AddressResult;
    const summed = (...held: (bigint | null)[]) =>
      [held, [...held].reverse()].map((reads) => loadedBalance(reads.map(read)));
    const both = (balance: bigint | null, repeated: number, conflicting: string[]) =>
      Array.from({ length: 2 }, () => ({ balance, repeated, conflicting }));
    expect(summed(14_285n, 14_285n)).toEqual(both(14_285n, 1, []));
    expect(summed(null, null)).toEqual(both(0n, 1, []));
    expect(summed(14_285n, 14_000n)).toEqual(both(null, 0, ["0.0.5"]));
    expect(summed(14_285n, null)).toEqual(both(null, 0, ["0.0.5"]));
    const differing = [read(14_285n), read(null)];
    expect(resultHelpText(differing, loadedBalance(differing), 0)).toContain(
      "The provider gave different states of 0.0.5 to the lookups that reached it, so the summary shows no balance.",
    );
  });

  it("adds the history of an account two lookups reached once, and none of a partial overlap", () => {
    const result = (accounts: string[], received: string) =>
      ({
        address: accounts.join("+"),
        balanceAtomic: 1n,
        accounts: accounts.map((id) => ({ id, balance: 1n })),
        history: { totalReceivedAtomic: received },
      }) as unknown as AddressResult;
    // The account's number and its key alias reach the one account 0.0.5: one history.
    expect(distinctHistories([result(["0.0.5"], "300"), result(["0.0.5"], "300")])).toHaveLength(1);
    // A key that also reaches 0.0.6: no sum of the two histories counts 0.0.5 once.
    expect(distinctHistories([result(["0.0.5"], "300"), result(["0.0.5", "0.0.6"], "400")])).toBe(
      null,
    );
    expect(distinctHistories([result(["0.0.5"], "300"), result(["0.0.7"], "400")])).toHaveLength(2);
  });
});

/** An element as the summary cards build it: its text and its children, nothing else. */
class CardElement {
  className = "";
  textContent = "";
  readonly children: CardElement[] = [];
  constructor(readonly tagName: string) {}
  append(...nodes: CardElement[]): void {
    this.children.push(...nodes);
  }
}
const page = {
  createElement: (tagName: string) => new CardElement(tagName),
} as unknown as Document;

describe("the summary balance of a stablecoin's networks (AUD-035-FUN006)", () => {
  const usdt = { asset: "USDT", decimals: 6, readsHistory: true } as ExternalActivityAdapter;
  const network = (networkName: string, balanceAtomic: bigint | null) =>
    ({
      address: "0xabc",
      balanceAtomic,
      token: { networkName },
      history: {
        status: "unavailable",
        note: "",
        transactionCount: null,
        totalReceivedAtomic: null,
        totalSentAtomic: null,
      },
    }) as unknown as AddressResult;
  const balanceCard = (loaded: AddressResult[]) => {
    const [card] = summaryStats(page, usdt, loaded, loaded, loadedBalance(loaded).balance);
    return (card as unknown as CardElement).children.slice(1).map(({ textContent }) => textContent);
  };

  it("shows no number when no network supplied a balance, and says none was read", () => {
    const none = [network("Ethereum", null), network("Avalanche", null), network("BNB", null)];
    expect(loadedBalance(none).balance).toBe(null);
    expect(balanceCard(none)).toEqual(["Current balance", "Unavailable"]);
    expect(resultHelpText(none, loadedBalance(none), 0)).toContain(
      "No balance could be read for Ethereum, Avalanche, BNB",
    );
    expect(resultHelpText(none, loadedBalance(none), 0)).not.toContain("leaves out");
  });

  it("shows a measured zero or amount as partial while another network is unknown", () => {
    expect(balanceCard([network("Ethereum", 0n), network("Avalanche", null)])).toEqual([
      "Partial balance",
      "0 USDT",
    ]);
    expect(balanceCard([network("Ethereum", 1_500_000n), network("Avalanche", null)])).toEqual([
      "Partial balance",
      "1.5 USDT",
    ]);
    const partial = [network("Ethereum", 0n), network("Avalanche", null)];
    expect(resultHelpText(partial, loadedBalance(partial), 0)).toContain(
      "The balance leaves out Avalanche, whose balance could not be read",
    );
  });

  it("shows the current balance when every network supplied one", () => {
    expect(balanceCard([network("Ethereum", 0n), network("Avalanche", 2_000_000n)])).toEqual([
      "Current balance",
      "2 USDT",
    ]);
  });
});
