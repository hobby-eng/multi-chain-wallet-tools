// Cardano in the Viewer without a real key: the lookup check, the asset lines, and the adapter's
// results from the provider's normalized reads, with the key read once and never shown.
import { afterEach, describe, expect, it, vi } from "vitest";
import { assetLine, cip67Label, createCardanoActivityAdapter } from "../src/activity-cardano.js";
import { CARDANO_LOOKUP_FORM } from "../src/cardano-lookup-form.js";
import { createPublicActivityExport, publicActivityRows } from "../src/export-public.js";
import { unreadResult, type AddressResult } from "../src/external-activity.js";
import { formatAtomic, resultCard, transactionCard } from "../src/external-result-cards.js";
import {
  countedOnce,
  countedWhereRead,
  distinctHistories,
  loadedBalance,
  resultHelpText,
  summaryStats,
} from "../src/external-result-summary.js";
import { document as textDocument, type Node } from "./minimal-document.js";
import { emptyRecoveryHistory } from "@ckd/network-boundary/recovery-history.js";
import {
  ADDRESS as FIXTURE_ADDRESS,
  changed,
  reader as blockfrostReader,
  serve,
} from "../../../test/support/blockfrost-fixture.js";
import { useDefaultLocale } from "../../../test/support/default-locale.js";
import { workbookRecords } from "./export-test-support.js";
import type { BlockfrostReader } from "@ckd/public-data-providers/cardano/blockfrost.js";
import { CARDANO_TEXTS } from "@ckd/public-data-providers/cardano/cardano-facts.js";
import type {
  CardanoAddressHistory,
  CardanoAddressSummary,
  CardanoStakeAccountSummary,
} from "@ckd/public-data-providers/cardano/chain-reader.js";

const KEY = "TESTONLY_TESTONLY_TESTONLY_TESTONLY";
// The provider fixtures' public address and stake address, and an enterprise address of CIP-19.
const ADDRESS =
  "addr1qy2vzmtlgvjrhkq50rngh8d482zj3l20kyrc6kx4ffl3zfqayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwqf7zhh2";
const STAKE = "stake1uywjy7h05jmhx9y3wzy94td6xz4txynuccgam0zfn800v8qq33z29";
const ENTERPRISE = "addr1vx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzers66hrl8";
const POINTER = "addr1gx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer5pnz75xxcrzqf96k";
const SPACEBUD = "d5e6bf0500378d4f0da4e8dde6becec7621cd8cbf5cbb9b87013d4cc537061636542756433343132";

const normalize = (value: string): string => CARDANO_LOOKUP_FORM.normalize(value, "mainnet");

// Ends the default locale a test set (useDefaultLocale).
afterEach(() => {
  vi.restoreAllMocks();
});

describe("Cardano lookup check", () => {
  it("reads base, enterprise and stake addresses, upper case in lower case", () => {
    for (const value of [ADDRESS, STAKE, ENTERPRISE]) {
      expect(normalize(value)).toBe(value);
      expect(normalize(` ${value.toUpperCase()} `)).toBe(value);
    }
  });

  it.each([
    [
      "addr_test1qz2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwq2ytjqp",
      /testnet addresses are not read/u,
    ],
    ["Ae2tdPwUPEZFRbyhz3cpfC2CumGzNkFBN2L42rcUc2yjQpEkxDbkPodpMAi", /Byron addresses/u],
    ["DdzFFzCqrhsjZHKn8Y9Txr4B2PaEtYqYsjuXJgkW8WEjfmRaVeuQ6WNC7k3Mob3Uk", /Byron addresses/u],
    [`acct_xvk1${"q".repeat(100)}`, /public key names no address/u],
    [POINTER, /Pointer addresses are not read/u],
    [`${ADDRESS.slice(0, 10)}${ADDRESS.slice(10).toUpperCase()}`, /no Cardano mainnet address/u],
    [`${ADDRESS.slice(0, -1)}q`, /no Cardano mainnet address/u],
  ])("refuses %s without repeating it", (value, message) => {
    let error: unknown;
    try {
      normalize(value);
    } catch (cause) {
      error = cause;
    }
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(message);
    expect((error as Error).message).not.toContain(value.slice(5, 25));
  });

  it("is mainnet only", () => {
    expect(() => CARDANO_LOOKUP_FORM.normalize(ADDRESS, "testnet")).toThrow(/mainnet only/u);
  });
});

describe("native asset lines", () => {
  it("names CIP-67 labels by their checked number", () => {
    expect(cip67Label("000643b0")).toBe(100);
    expect(cip67Label("000de140")).toBe(222);
    expect(cip67Label("0014df10")).toBe(333);
    expect(cip67Label("000643b1")).toBeNull();
    expect(cip67Label("537061")).toBeNull();
  });

  it("shows the policy, the name in hex and as text when printable, and the raw quantity", () => {
    expect(assetLine({ unit: SPACEBUD, quantity: "1234" })).toBe(
      `policy ${SPACEBUD.slice(0, 56)} · name ${SPACEBUD.slice(56)} · "SpaceBud3412" · quantity 1,234`,
    );
    const labelled = `${"ab".repeat(28)}000de1404275643132`;
    expect(assetLine({ unit: labelled, quantity: "1" })).toMatch(
      / · CIP-67 label 222 · "Bud12" · quantity 1$/u,
    );
    expect(assetLine({ unit: `${"ab".repeat(28)}00ff`, quantity: "5" })).not.toMatch(/"/u);
    expect(assetLine({ unit: "ab".repeat(28), quantity: "5" })).toMatch(/ · empty name · /u);
  });
});

const ADDRESS_SUMMARY: CardanoAddressSummary = {
  address: ADDRESS,
  seen: true,
  balance: { lovelace: "1500000", assets: [{ unit: SPACEBUD, quantity: "1" }] },
  stakeAddress: STAKE,
  script: false,
  totals: {
    received: { lovelace: "4500000", assets: [] },
    sent: { lovelace: "3000000", assets: [] },
    transactions: 3,
  },
};

const STAKE_SUMMARY: CardanoStakeAccountSummary = {
  account: {
    stakeAddress: STAKE,
    seen: true,
    registered: true,
    controlled: "1004500083",
    withdrawable: "500083",
    pool: "pool1pu5jlj4q9w9jlxeu370a3c9myx47md5j5m2str0naunn2q3lkdy",
    drep: null,
  },
  totals: {
    received: { lovelace: "9000000", assets: [] },
    sent: { lovelace: "4000000", assets: [] },
    transactions: 7,
  },
  addresses: [ADDRESS],
  addressesComplete: true,
  assets: [{ unit: SPACEBUD, quantity: "1" }],
  assetsComplete: false,
};

/** The newest two of the address's three transactions. */
const HISTORY: CardanoAddressHistory = {
  transactions: [
    {
      hash: "3e".repeat(32),
      height: 12_000_000,
      time: 1_750_000_000,
      valid: true,
      direction: "received",
      received: "500000",
      spent: "0",
      net: "500000",
      fee: null,
      assetsMoved: 1,
    },
    {
      hash: "93".repeat(32),
      height: 11_500_000,
      time: 1_740_000_000,
      valid: false,
      direction: "self",
      received: "1000000",
      spent: "3000000",
      net: "-2000000",
      fee: "2000000",
      assetsMoved: 0,
    },
  ],
  total: 3,
  firstTime: 1_730_000_000,
};

/** A fake reader of the summaries above, or of `stake` in place of the stake summary. */
function reader(stake = STAKE_SUMMARY) {
  return {
    tip: vi.fn<BlockfrostReader["tip"]>(async () => "15243593"),
    addressSummary: vi.fn<BlockfrostReader["addressSummary"]>(async () => ADDRESS_SUMMARY),
    addressHistory: vi.fn<BlockfrostReader["addressHistory"]>(async () => HISTORY),
    stakeAccountSummary: vi.fn<BlockfrostReader["stakeAccountSummary"]>(async () => stake),
    onWait: vi.fn<BlockfrostReader["onWait"]>(() => () => undefined),
  };
}

/** The public activity export state of Cardano `results`. */
const exportState = (results: readonly AddressResult[]) => ({
  coin: "cardano",
  asset: "ADA",
  decimals: 6,
  network: "mainnet" as const,
  mode: "batch" as const,
  results,
});

/** The stake summary with 1,234.56789 ADA of rewards and 1,000 of an asset. */
const LARGE_STAKE: CardanoStakeAccountSummary = {
  ...STAKE_SUMMARY,
  account: { ...STAKE_SUMMARY.account, withdrawable: "1234567890" },
  assets: [{ unit: SPACEBUD, quantity: "1000" }],
};

describe("Cardano activity adapter", () => {
  const signal = new AbortController().signal;

  it("asks for the key's shape before any read, and never shows the key", async () => {
    const provider = reader();
    const adapter = createCardanoActivityAdapter(provider);
    expect(adapter.providerKey?.fieldId).toBe("cardano-provider-key");
    expect(adapter.providerKey?.notice).toBe(CARDANO_TEXTS.keyNotice);
    expect(() => adapter.providerKey?.open("")).toThrow(/16 to 128 letters/u);
    expect(() => adapter.providerKey?.open(` ${KEY}`)).toThrow(/16 to 128 letters/u);
    await expect(adapter.query(ADDRESS, "mainnet", signal)).rejects.toThrow(
      /need your own free Demeter key/u,
    );
    expect(provider.tip).not.toHaveBeenCalled();

    const lookup = adapter.providerKey!.open(KEY);
    const result = await lookup.query(ADDRESS, "mainnet", signal);
    const key = provider.addressSummary.mock.calls[0]?.[1];
    expect(key?.reveal()).toBe(KEY);
    expect(String(key)).toBe("[Demeter API key]");
    const rows = publicActivityRows({
      coin: "cardano",
      asset: "ADA",
      decimals: 6,
      network: "mainnet",
      mode: "single",
      results: [result],
    });
    expect(JSON.stringify(rows)).not.toContain(KEY);
    expect(rows[1]?.[rows[0]?.indexOf("assets") ?? -1]).toBe(1);
  });

  it("shows the reader's waits during a lookup through its onWait, and stops listening after it", async () => {
    const provider = reader();
    const unlisten = vi.fn();
    let heard: ((status: string) => void) | undefined;
    provider.onWait.mockImplementation((listener) => {
      heard = listener;
      return unlisten;
    });
    provider.tip.mockImplementation(async () => {
      heard?.(CARDANO_TEXTS.rateLimitWait(3));
      return "15243593";
    });
    const statuses: string[] = [];
    await createCardanoActivityAdapter(provider)
      .providerKey!.open(KEY)
      .query(ADDRESS, "mainnet", signal, { onWait: (status) => statuses.push(status) });
    expect(statuses).toEqual([CARDANO_TEXTS.rateLimitWait(3)]);
    expect(unlisten).toHaveBeenCalledOnce();
  });

  it("gives an address's balance, totals, stake address and assets", async () => {
    const result = await createCardanoActivityAdapter(reader())
      .providerKey!.open(KEY)
      .query(ADDRESS, "mainnet", new AbortController().signal);
    expect(result.balanceAtomic).toBe(1_500_000n);
    expect(result.blockHeight).toBe(15_243_593n);
    expect(result.history.totalReceivedAtomic).toBe("4500000");
    expect(result.history.transactionCount).toBe(3);
    expect(result.history.firstSeen).toBe("2024-10-27T03:33:20.000Z");
    expect(result.details).toContainEqual(["Stake address", STAKE]);
    expect(result.details).toContainEqual(["Native assets", "1"]);
    // Its stake address's lookup counts it too.
    expect(result.includedIn).toBe(STAKE);
  });

  it("gives an address's newest transactions up to the history limit, and its dates", async () => {
    const provider = reader();
    const adapter = createCardanoActivityAdapter(provider);
    expect(adapter.historyLimit).toMatchObject({ minimum: 1, maximum: 200, defaultLimit: 20 });
    expect(adapter.historyLimit?.note).toMatch(/two Demeter requests/u);
    const lookup = adapter.providerKey!.open(KEY);
    await lookup.query(ADDRESS, "mainnet", signal);
    expect(provider.addressHistory.mock.calls[0]?.slice(0, 2)).toEqual([ADDRESS_SUMMARY, 20]);
    const result = await lookup.query(ADDRESS, "mainnet", signal, { historyLimit: 2 });
    expect(provider.addressHistory.mock.calls[1]?.[1]).toBe(2);
    expect(result.history.firstSeen).toBe("2024-10-27T03:33:20.000Z");
    expect(result.history.lastSeen).toBe("2025-06-15T15:06:40.000Z");
    expect(result.details).toContainEqual(["Transactions shown", "The newest 2 of 3"]);
    expect(result.transactions?.[1]).toEqual({
      hash: "93".repeat(32),
      height: 11_500_000,
      time: "2025-02-19T21:20:00.000Z",
      direction: "self",
      valid: false,
      receivedAtomic: "1000000",
      sentAtomic: "3000000",
      netAtomic: "-2000000",
      feeAtomic: "2000000",
      assetsMoved: 0,
    });
    // A stake address has no transaction list.
    await lookup.query(STAKE, "mainnet", signal);
    expect(provider.addressHistory).toHaveBeenCalledTimes(2);
  });

  it("gives a stake address's controlled ADA, delegation and every address naming its key", async () => {
    const provider = reader();
    const result = await createCardanoActivityAdapter(provider)
      .providerKey!.open(KEY)
      .query(STAKE, "mainnet", new AbortController().signal);
    expect(provider.addressSummary).not.toHaveBeenCalled();
    expect(result.balanceAtomic).toBe(1_004_500_083n);
    expect(result.history.note).toMatch(/cannot tell which of them belong/u);
    expect(result.details).toContainEqual(["Stake key", "Registered"]);
    expect(result.details).toContainEqual(["Withdrawable rewards", "0.500083 ADA"]);
    expect(result.details).toContainEqual(["Vote delegated to DRep", "None"]);
    expect(result.details).toContainEqual(["Addresses naming this stake key", `1: ${ADDRESS}`]);
    expect(result.details).toContainEqual([
      "Native assets",
      "1 or more (the list reached its read limit or moved while read)",
    ]);
    // A count that may miss assets is not exported as a count.
    expect(result.assetCount).toBeUndefined();
    expect(result.includedIn).toBeUndefined();
  });

  // AUD-048-FUN014: the list lacks a transaction that the count holds, perhaps the newest.
  it("keeps the totals and withholds the dates where the provider's list and count disagree", async () => {
    const provider = reader();
    provider.addressHistory.mockResolvedValue({
      transactions: [],
      total: 3,
      firstTime: null,
      listed: 2,
    });
    const result = await createCardanoActivityAdapter(provider)
      .providerKey!.open(KEY)
      .query(ADDRESS, "mainnet", signal, { historyLimit: 1 });
    expect(result.balanceAtomic).toBe(1_500_000n);
    expect(result.transactions).toEqual([]);
    expect(result.history).toMatchObject({
      status: "partial",
      totalReceivedAtomic: "4500000",
      totalSentAtomic: "3000000",
      transactionCount: 3,
      firstSeen: null,
      lastSeen: null,
    });
    expect(result.history.note).toContain(
      "lists 2 of the address's transactions where it counts 3",
    );
    expect(result.details).toContainEqual([
      "Transactions shown",
      "None: the provider lists 2 where it counts 3",
    ]);
  });

  // AUD-048-FUN004: a stake address counts its addresses only where its own lookup read a balance.
  describe("in a batch of addresses and their stake address", () => {
    const failed = (address: string) =>
      unreadResult("cardano", address, emptyRecoveryHistory("ADA", "lovelace", 6));
    /** What the page's balance card and the exports' rows make of `loaded`, in either order. */
    const totals = (loaded: readonly AddressResult[]) =>
      [loaded, [...loaded].reverse()].map((results) => {
        const shown = countedWhereRead(results);
        const { balance } = loadedBalance(countedOnce(shown));
        const [header = [], ...table] = publicActivityRows(exportState(shown));
        const cell = (row: (typeof table)[number], name: string) => row[header.indexOf(name)];
        const named = new Set(table.map((row) => cell(row, "address")));
        const own = table.filter((row) => !named.has(cell(row, "included_in")));
        const read = own
          .map((row) => cell(row, "balance_atomic"))
          .filter((value) => value !== null && value !== undefined);
        const sum = read.reduce<bigint>((total, value) => total + BigInt(value), 0n);
        const exported = read.length === 0 ? null : sum;
        expect(exported).toBe(balance);
        const [card] = summaryStats(
          textDocument,
          { ...createCardanoActivityAdapter(reader()) },
          shown,
          countedOnce(shown),
          balance,
        );
        return (card as unknown as Node).children.slice(1).map(({ textContent }) => textContent);
      });
    const both = (card: string[]) => [card, card];

    it("counts an address where its stake address's lookup failed, as a partial balance", async () => {
      const lookup = createCardanoActivityAdapter(reader()).providerKey!.open(KEY);
      const address = await lookup.query(ADDRESS, "mainnet", signal);
      const stake = await lookup.query(STAKE, "mainnet", signal);
      const second = { ...address, address: ENTERPRISE };
      expect(totals([address, stake])).toEqual(both(["Current balance", "1,004.500083 ADA"]));
      expect(totals([address, second, stake])).toEqual(
        both(["Current balance", "1,004.500083 ADA"]),
      );
      expect(totals([address, failed(STAKE)])).toEqual(both(["Partial balance", "1.5 ADA"]));
      expect(totals([address, second, failed(STAKE)])).toEqual(both(["Partial balance", "3 ADA"]));
      expect(totals([failed(ADDRESS), stake])).toEqual(
        both(["Partial balance", "1,004.500083 ADA"]),
      );
      expect(totals([failed(ADDRESS), failed(STAKE)])).toEqual(
        both(["Current balance", "Unavailable"]),
      );
      // The notes then name the failed lookup, and claim no address was counted in it.
      const shown = countedWhereRead([address, failed(STAKE)]);
      const counted = countedOnce(shown);
      const help = resultHelpText(shown, loadedBalance(counted), shown.length - counted.length);
      expect(help).toContain(`The balance leaves out ${STAKE}`);
      expect(help).not.toContain("also counted in a stake address");
      expect(distinctHistories(counted)?.map((result) => result.history.status)).toEqual([
        "complete",
        "unavailable",
      ]);
    });
  });

  it("names in every export the stake address that counts an address, so rows add up as on screen", async () => {
    // 0.1.5 Viewer review L-2: a batch of an address and its stake address.
    const lookup = createCardanoActivityAdapter(reader()).providerKey!.open(KEY);
    const results = [
      await lookup.query(ADDRESS, "mainnet", signal),
      await lookup.query(STAKE, "mainnet", signal),
    ];
    const state = exportState(results);
    const [header = [], ...rows] = publicActivityRows(state);
    const cell = (row: readonly unknown[], name: string) => row[header.indexOf(name)];
    expect(rows.map((row) => cell(row, "included_in"))).toEqual([STAKE, null]);
    // Left out: every row whose included_in is another row's address, as the screen leaves it.
    const addresses = new Set(rows.map((row) => cell(row, "address")));
    const total = rows
      .filter((row) => !addresses.has(cell(row, "included_in")))
      .reduce((sum, row) => sum + BigInt(String(cell(row, "balance_atomic"))), 0n);
    expect(total).toBe(1_004_500_083n);
    expect(total).toBe(loadedBalance(countedOnce(results)).balance);
    const [csvHeader, csvAddress] = (
      await (await createPublicActivityExport(state, "csv")).blob.text()
    ).split("\r\n");
    expect(
      csvHeader?.endsWith(
        ',"assets","included_in","token_network","token_id","deleted_account_ids"',
      ),
    ).toBe(true);
    expect(csvAddress?.endsWith(`,"1","${STAKE}","","",""`)).toBe(true);
    const workbook = (await createPublicActivityExport(state, "xlsx")).blob;
    expect((await workbookRecords(workbook, 1)).map((row) => row.included_in)).toEqual([STAKE, ""]);
    const json = JSON.parse(
      await (await createPublicActivityExport(state, "json")).blob.text(),
    ) as {
      results: { includedIn?: string }[];
    };
    expect(json.results.map(({ includedIn }) => includedIn ?? null)).toEqual([STAKE, null]);
  });

  it("exports rewards, delegation and assets as exact fields, alike in every locale", async () => {
    // 0.1.5 Viewer review L-3.
    const exported = async () => {
      const lookup = createCardanoActivityAdapter(reader(LARGE_STAKE)).providerKey!.open(KEY);
      const results = [
        await lookup.query(ADDRESS, "mainnet", signal),
        await lookup.query(STAKE, "mainnet", signal),
      ];
      const date = new Date("2026-01-02T03:04:05Z");
      return (await createPublicActivityExport(exportState(results), "json", date)).blob.text();
    };
    const asTested = await exported();
    useDefaultLocale("de-DE");
    expect(await exported()).toBe(asTested);
    const [address, stake] = (JSON.parse(asTested) as { results: AddressResult[] }).results;
    expect(address?.assets).toEqual({ complete: true, held: [{ unit: SPACEBUD, quantity: "1" }] });
    expect(address?.stake).toBeUndefined();
    expect(stake?.stake).toEqual({
      withdrawableAtomic: "1234567890",
      pool: "pool1pu5jlj4q9w9jlxeu370a3c9myx47md5j5m2str0naunn2q3lkdy",
      drep: null,
    });
    expect(stake?.assets).toEqual({
      complete: false,
      held: [{ unit: SPACEBUD, quantity: "1000" }],
    });
  });

  // AUD-042-FUN005, with Demeter's published totals and a count of 0. Single and Batch both run
  // this query, once per value.
  it("refuses lifetime sums beside a count of no transaction, and reads an unseen address as empty", async () => {
    const lookup = createCardanoActivityAdapter(blockfrostReader()).providerKey!.open(KEY);
    serve({
      [`/addresses/${ADDRESS}/total`]: { body: changed("address-total.json", { tx_count: 0 }) },
      [`/accounts/${STAKE}/addresses/total`]: {
        body: changed("account-addresses-total.json", { tx_count: 0 }),
      },
    });
    try {
      for (const value of [ADDRESS, STAKE])
        await expect(lookup.query(value, "mainnet", signal)).rejects.toThrow(/in no transaction/u);
      const unseen = await lookup.query(FIXTURE_ADDRESS.cip19Base, "mainnet", signal);
      expect(unseen.history).toMatchObject({
        status: "complete",
        totalReceivedAtomic: "0",
        transactionCount: 0,
      });
      expect(unseen.details).toContainEqual([
        "Transactions shown",
        "None: the address has no transaction",
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("passes its startup self-test", () => {
    expect(createCardanoActivityAdapter(reader()).selfTest()).toEqual([
      "Cardano address and stake address check",
      "Cardano CIP-67 asset labels",
    ]);
  });
});

describe("amounts where the locale groups with dots", () => {
  it("shows 1,234 ADA and 1.234 ADA apart, and every coin's amounts alike", async () => {
    // 0.1.5 Viewer review M-1, in German, whose grouping is ".".
    useDefaultLocale("de-DE");
    expect(formatAtomic(1_234_000_000n, "ADA", 6)).toBe("1,234 ADA");
    expect(formatAtomic(1_234_000n, "ADA", 6)).toBe("1.234 ADA");
    expect(formatAtomic("123456789012", "BTC", 8)).toBe("1,234.56789012 BTC");
    expect(formatAtomic(-1_234_500_000_000_000_000_000n, "ETH", 18)).toBe("−1,234.5 ETH");
    expect(assetLine({ unit: SPACEBUD, quantity: "1000" })).toMatch(/ · quantity 1,000$/u);
    const result = await createCardanoActivityAdapter(reader(LARGE_STAKE))
      .providerKey!.open(KEY)
      .query(STAKE, "mainnet", new AbortController().signal);
    expect(result.details).toContainEqual(["Withdrawable rewards", "1,234.56789 ADA"]);
  });

  it("groups the counts and heights beside those amounts the same way", async () => {
    // R63 Viewer L-1: in German, 1234 transactions read "1.234" beside "1,234 ADA".
    useDefaultLocale("de-DE");
    expect((1234).toLocaleString()).toBe("1.234");
    const [newest] = HISTORY.transactions;
    const provider = {
      ...reader(),
      addressSummary: vi.fn<BlockfrostReader["addressSummary"]>(async () => ({
        ...ADDRESS_SUMMARY,
        totals: { ...ADDRESS_SUMMARY.totals!, transactions: 1_234 },
      })),
      addressHistory: vi.fn<BlockfrostReader["addressHistory"]>(async () => ({
        ...HISTORY,
        transactions: [{ ...newest!, height: 12_345_678, assetsMoved: 1_234 }],
        total: 1_234,
      })),
    };
    const adapter = createCardanoActivityAdapter(provider);
    const result = await adapter
      .providerKey!.open(KEY)
      .query(ADDRESS, "mainnet", new AbortController().signal);
    const counted = countedOnce([result]);
    const stats = summaryStats(page, adapter, [result], counted, loadedBalance(counted).balance);
    expect(stats.map((card) => texts(card).slice(1))).toContainEqual(["Transactions", "1,234"]);
    expect(detailRows(resultCard(page, result, adapter))).toEqual(
      expect.arrayContaining([
        ["Transactions", "1,234"],
        ["Account query block height", "15,243,593"],
        ["Transactions shown", "The newest 1 of 1,234"],
      ]),
    );
    expect(detailRows(transactionCard(page, result.transactions![0]!, adapter))).toEqual(
      expect.arrayContaining([
        ["Block height", "12,345,678"],
        ["Native assets moved", "1,234"],
      ]),
    );
  });
});

/** An element as the Viewer's cards build it: its text and its children, nothing else. */
class CardElement {
  className = "";
  textContent = "";
  readonly children: CardElement[] = [];
  constructor(readonly tagName: string) {}
  append(...nodes: CardElement[]): void {
    this.children.push(...nodes);
  }
}

/** A page that makes the elements the cards ask for: the DOM is the page's edge. */
const page = {
  createElement: (tagName: string) => new CardElement(tagName),
} as unknown as Document;

/** The texts of an element's children, in order. */
const texts = (element: HTMLElement): string[] =>
  (element as unknown as CardElement).children.map(({ textContent }) => textContent);

/** The term and definition pairs of a card's description list. */
function detailRows(card: HTMLElement): [string, string][] {
  const list = (card as unknown as CardElement).children.find(({ tagName }) => tagName === "dl");
  const cells = list === undefined ? [] : texts(list as unknown as HTMLElement);
  return cells.flatMap((term, index) =>
    index % 2 === 0 ? [[term, cells[index + 1] ?? ""] as [string, string]] : [],
  );
}
