// Cardano in the Viewer without a real key: the lookup check, the asset lines, and the adapter's
// results from the provider's normalized reads, with the key read once and never shown.
import { describe, expect, it, vi } from "vitest";
import { assetLine, cip67Label, createCardanoActivityAdapter } from "../src/activity-cardano.js";
import { CARDANO_LOOKUP_FORM } from "../src/cardano-lookup-form.js";
import { publicActivityRows } from "../src/export-public.js";
import type { BlockfrostReader } from "@ckd/public-data-providers/cardano/blockfrost.js";
import type {
  CardanoAddressHistory,
  CardanoAddressSummary,
  CardanoStakeAccountSummary,
} from "@ckd/public-data-providers/cardano/chain-reader.js";

const KEY = "mainnetTESTONLYTESTONLYTESTONLYTESTONLY";
// The provider fixtures' public address and stake address, and an enterprise address of CIP-19.
const ADDRESS =
  "addr1qy2vzmtlgvjrhkq50rngh8d482zj3l20kyrc6kx4ffl3zfqayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwqf7zhh2";
const STAKE = "stake1uywjy7h05jmhx9y3wzy94td6xz4txynuccgam0zfn800v8qq33z29";
const ENTERPRISE = "addr1vx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzers66hrl8";
const POINTER = "addr1gx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer5pnz75xxcrzqf96k";
const SPACEBUD = "d5e6bf0500378d4f0da4e8dde6becec7621cd8cbf5cbb9b87013d4cc537061636542756433343132";

const normalize = (value: string): string => CARDANO_LOOKUP_FORM.normalize(value, "mainnet");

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

function reader() {
  return {
    tip: vi.fn<BlockfrostReader["tip"]>(async () => "15243593"),
    addressSummary: vi.fn<BlockfrostReader["addressSummary"]>(async () => ADDRESS_SUMMARY),
    addressHistory: vi.fn<BlockfrostReader["addressHistory"]>(async () => HISTORY),
    stakeAccountSummary: vi.fn<BlockfrostReader["stakeAccountSummary"]>(async () => STAKE_SUMMARY),
  };
}

describe("Cardano activity adapter", () => {
  const signal = new AbortController().signal;

  it("asks for the key's shape before any read, and never shows the key", async () => {
    const provider = reader();
    const adapter = createCardanoActivityAdapter(provider);
    expect(adapter.providerKey?.fieldId).toBe("cardano-provider-key");
    expect(() => adapter.providerKey?.open("")).toThrow(/mainnet followed by 32/u);
    expect(() => adapter.providerKey?.open(`preview${"A".repeat(32)}`)).toThrow(/mainnet only/u);
    expect(() => adapter.providerKey?.open(` ${KEY}`)).toThrow(/mainnet followed by 32/u);
    await expect(adapter.query(ADDRESS, "mainnet", signal)).rejects.toThrow(/project ID/u);
    expect(provider.tip).not.toHaveBeenCalled();

    const lookup = adapter.providerKey!.open(KEY);
    const result = await lookup.query(ADDRESS, "mainnet", signal);
    const key = provider.addressSummary.mock.calls[0]?.[1];
    expect(key?.reveal()).toBe(KEY);
    expect(String(key)).toBe("[Blockfrost project ID]");
    const rows = publicActivityRows({
      coin: "cardano",
      asset: "ADA",
      decimals: 6,
      network: "mainnet",
      mode: "single",
      results: [result],
    });
    expect(JSON.stringify(rows)).not.toContain(KEY);
    expect(rows[0]?.at(-1)).toBe("assets");
    expect(rows[1]?.at(-1)).toBe(1);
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
    expect(adapter.historyLimit?.note).toMatch(/two Blockfrost requests/u);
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

  it("passes its startup self-test", () => {
    expect(createCardanoActivityAdapter(reader()).selfTest()).toEqual([
      "Cardano address and stake address check",
      "Cardano CIP-67 asset labels",
    ]);
  });
});
