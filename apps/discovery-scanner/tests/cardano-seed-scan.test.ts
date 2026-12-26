// Cardano's seed scan against a served stake account view of the public phrase "abandon … about":
// which stake keys it looks up, how it sorts the addresses under a seen one, what counts in the
// total, and that the person's provider key reaches only the Cardano reads. The addresses of
// another key and of a script are made here, under the phrase's own stake key.
import { describe, expect, it, vi } from "vitest";
import { bech32 } from "@scure/base";
import { cardanoIcarusRoot } from "@ckd/core/cardano-icarus.js";
import { bytesToHex, hexToBytes } from "@ckd/core/crypto.js";
import { CardanoSeedKeys } from "@ckd/coins/cardano/addresses.js";
import type {
  CardanoStakeAccountDetailView,
  CardanoStakeAccountView,
  CardanoUtxoView,
} from "@ckd/network-boundary/data-types.js";
import type { RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import { CARDANO_TEXTS } from "@ckd/public-data-providers/cardano/cardano-facts.js";
import { ProviderKey } from "@ckd/public-data-providers/cardano/provider-key.js";
import {
  CARDANO_PAYMENT_KEY_CEILING,
  CardanoPaymentKeys,
  classifyStakeKey,
  paymentKeyBound,
} from "../src/coins/cardano/classify.js";
import { CARDANO_SEED_RECOVERY_ADAPTER } from "../src/coins/cardano/seed.js";
import { createRecoveryExport } from "../src/export.js";
import { runCardanoScanSelfTest } from "../src/coins/cardano/self-test.js";
import { wipeRecoveryInputSnapshot } from "../src/input-snapshot.js";
import { openProviderKeys } from "../src/provider-keys.js";
import { recoveryWorkbookRows } from "../src/report-workbook.js";
import {
  formatLookupEstimate,
  lookupCountText,
  needsLargeScanConfirmation,
  seedLookupEstimate,
  seedLookupsPerPhrase,
  seedScanLookupEstimate,
  type SeedLookupSettings,
} from "../src/scan-estimate.js";
import type { RecoveryScanConfig, RecoveryScanContext } from "../src/types.js";
import type { RecoveryInputSnapshot } from "../src/view.js";

const PHRASE = `${"abandon ".repeat(11)}about`;
const TEST_KEY = "TESTONLY_TESTONLY_TESTONLY_TESTONLY";

/** A mainnet base address of a payment credential and a stake key hash (CIP-19 types 0 and 1). */
function baseAddress(script: boolean, payment: string, stakeAddress: string): string {
  const stake = bech32.decodeToBytes(stakeAddress, false).bytes.subarray(1);
  const bytes = Uint8Array.of(((script ? 1 : 0) << 4) | 1, ...hexToBytes(payment), ...stake);
  return bech32.encode("addr", bech32.toWords(bytes), false);
}

const icarusRoot = cardanoIcarusRoot(PHRASE, "", "icarus");
const keys = CardanoSeedKeys.open("icarus", icarusRoot);
const STAKE = keys.rewardAddress(0, 0);
const SECOND_STAKE = keys.rewardAddress(0, 1);
const OWN = {
  receive: baseAddress(false, keys.paymentKeyHash(0, 0, 0), STAKE),
  later: baseAddress(false, keys.paymentKeyHash(0, 0, 33), STAKE),
  change: baseAddress(false, keys.paymentKeyHash(0, 1, 2), STAKE),
  delegated: baseAddress(false, keys.paymentKeyHash(0, 0, 0), SECOND_STAKE),
};
keys.wipe();
const SCRIPT = baseAddress(true, "ab".repeat(28), STAKE);
const OTHER = baseAddress(false, "cd".repeat(28), STAKE);
const UNIT = `${"ef".repeat(28)}74657374`;

const utxo = (address: string, lovelace: string, assets: CardanoUtxoView["assets"] = []) => ({
  address,
  txHash: bytesToHex(new TextEncoder().encode(address).subarray(-32)).padStart(64, "0"),
  outputIndex: 0,
  lovelace,
  assets,
});

const DETAILS: Record<string, CardanoStakeAccountDetailView> = {
  [STAKE]: {
    stakeAddress: STAKE,
    height: "100",
    addresses: [OWN.receive, OWN.later, OWN.change, SCRIPT, OTHER],
    addressesComplete: true,
    utxos: [
      utxo(OWN.receive, "5000000", [{ unit: UNIT, quantity: "7" }]),
      utxo(OWN.later, "1000000"),
      utxo(OWN.change, "2500000"),
      utxo(SCRIPT, "40000000"),
      utxo(OTHER, "3000000"),
    ],
    utxosComplete: true,
  },
  [SECOND_STAKE]: {
    stakeAddress: SECOND_STAKE,
    height: "101",
    addresses: [OWN.delegated],
    addressesComplete: true,
    utxos: [utxo(OWN.delegated, "9000000")],
    utxosComplete: false,
  },
};

const account = (stakeAddress: string): CardanoStakeAccountView =>
  DETAILS[stakeAddress] === undefined
    ? {
        stakeAddress,
        seen: false,
        registered: false,
        controlled: "0",
        withdrawable: "0",
        pool: null,
        drep: null,
      }
    : {
        stakeAddress,
        seen: true,
        registered: stakeAddress === STAKE,
        controlled: stakeAddress === STAKE ? "51700000" : "9000000",
        withdrawable: stakeAddress === STAKE ? "200000" : "0",
        pool: null,
        drep: null,
      };

/**
 * A network that serves the views above (or `details` in place of their detail views) and records
 * what it was asked with which key.
 */
function served(details = DETAILS) {
  const asked: string[][] = [];
  const keys: string[] = [];
  const api = {
    cardanoStakeAccounts: vi.fn(
      async (_network: string, stakeAddresses: string[], key: { reveal(): string }) => {
        asked.push(stakeAddresses);
        keys.push(key.reveal());
        return stakeAddresses.map(account);
      },
    ),
    cardanoStakeAccountDetail: vi.fn(
      async (_network: string, stakeAddress: string, key: { reveal(): string }) => {
        keys.push(key.reveal());
        return details[stakeAddress]!;
      },
    ),
  };
  return { api, asked, keys };
}

function context(api: object): RecoveryScanContext {
  return {
    signal: new AbortController().signal,
    networkApi: api as unknown as RecoveryNetworkApi,
    onProgress: () => undefined,
    onFinding: () => undefined,
  };
}

const config = (providerKeys?: RecoveryScanConfig["providerKeys"]) =>
  ({
    network: "mainnet",
    account: 0,
    includeUsedZeroBalance: false,
    ...(providerKeys === undefined ? {} : { providerKeys }),
  }) as RecoveryScanConfig;

const input = (mnemonic = PHRASE) => ({
  id: "seed-1",
  label: "Seed phrase #1",
  mnemonic,
  passphrase: "",
});

/** A stake key's detail that lists `addresses` and has no outputs; only for the bound's count. */
const listing = (addresses: string[]): CardanoStakeAccountDetailView => ({
  ...DETAILS[STAKE]!,
  addresses,
  utxos: [],
});

describe("Cardano's seed scan", () => {
  it("looks up each root's accounts through their gap and a used account's further stake keys", async () => {
    const { api, asked, keys } = served();
    const key = new ProviderKey(TEST_KEY);
    await CARDANO_SEED_RECOVERY_ADAPTER.scan(
      input(),
      config(new Map([["cardano", key]])),
      context(api),
    );
    // Icarus: account 0 is used, so 20 more accounts; its stake keys /2/1 (used) to /2/7, the 7th
    // after /2/1 was found in the first 6. Ledger:
    // account 0 only.
    expect(asked.map((batch) => batch.length)).toEqual([1, 10, 10, 6, 1, 1]);
    expect(asked[0]?.[0]).toBe(STAKE);
    expect(asked[3]?.[0]).toBe(SECOND_STAKE);
    expect(new Set(keys)).toEqual(new Set([TEST_KEY]));
  });

  it("counts own keys' ADA and rewards, and shows script and other keys' ADA apart", async () => {
    const { api } = served();
    const result = await CARDANO_SEED_RECOVERY_ADAPTER.scan(
      input(),
      config(new Map([["cardano", new ProviderKey(TEST_KEY)]])),
      context(api),
    );
    const [section] = result.sections;
    expect(section?.state).toBe("partial");
    const findings = section?.findings ?? [];
    expect(findings.map(({ title }) => title)).toEqual([STAKE, SECOND_STAKE]);
    const [first, second] = findings;
    expect(first?.balanceAtomic).toBe(8_500_000n + 200_000n);
    expect(second?.balanceAtomic).toBe(9_000_000n);
    const fields = Object.fromEntries(first!.fields.map(({ label, value }) => [label, value]));
    expect(fields["ADA at this phrase's addresses"]).toBe("8.5 ADA · 1 native asset");
    expect(fields["At script addresses under this stake key (not in the total)"]).toMatch(
      /^40 ADA;/u,
    );
    expect(fields["At other keys' addresses under this stake key (not in the total)"]).toMatch(
      /^3 ADA;/u,
    );
    expect(fields["Demeter's controlled amount (for comparison)"]).toBe("51.7 ADA");
    expect(fields["Native assets (this phrase's addresses) · unit and quantity"]).toBe(`${UNIT} 7`);
    const addresses = first!.fields.filter(({ label }) => label.startsWith("Address · "));
    expect(addresses.map(({ label }) => label)).toEqual([
      "Address · own key m/1852'/1815'/0'/0/0",
      "Address · own key m/1852'/1815'/0'/0/33",
      "Address · own key m/1852'/1815'/0'/1/2",
      "Address · script",
      "Address · other key",
    ]);
    expect(result.overview[0]?.value).toBe("17.7 ADA");
    expect(
      JSON.stringify(result, (_key, value) => (typeof value === "bigint" ? `${value}` : value)),
    ).not.toContain(TEST_KEY);
  });

  it("keeps every address under a stake key in the CSV, the JSON and the XLSX alike", async () => {
    // A second script address and a second other key's address under the phrase's stake key, so
    // that each of their labels comes twice in the finding (0.1.5 Scanner review L-1).
    const script2 = baseAddress(true, "ac".repeat(28), STAKE);
    const other2 = baseAddress(false, "ce".repeat(28), STAKE);
    const detail = DETAILS[STAKE]!;
    const { api } = served({
      ...DETAILS,
      [STAKE]: {
        ...detail,
        addresses: [...detail.addresses, script2, other2],
        utxos: [...detail.utxos, utxo(script2, "4000000"), utxo(other2, "5000000")],
      },
    });
    const result = await CARDANO_SEED_RECOVERY_ADAPTER.scan(
      input(),
      config(new Map([["cardano", new ProviderKey(TEST_KEY)]])),
      context(api),
    );
    const json = createRecoveryExport([result], "json").text;
    const csv = createRecoveryExport([result], "csv").text;
    // The rows the shell's broker writes to the XLSX, from the JSON that passed the tripwire.
    const { resources } = recoveryWorkbookRows(json);
    const [header = []] = resources;
    const row = resources.find((cells) => cells[header.indexOf("resource")] === STAKE) ?? [];
    expect(row[header.indexOf("Address · script")]).toBe(
      `${SCRIPT} · 40 ADA in 1 output | ${script2} · 4 ADA in 1 output`,
    );
    expect(row[header.indexOf("Address · other key")]).toBe(
      `${OTHER} · 3 ADA in 1 output | ${other2} · 5 ADA in 1 output`,
    );
    for (const address of [SCRIPT, script2, OTHER, other2]) {
      expect(json).toContain(address);
      expect(csv).toContain(address);
    }
  });

  it("says every second that it waits for Demeter once a read has gone unanswered for 3 s", async () => {
    vi.useFakeTimers({ now: 0, toFake: ["setInterval", "clearInterval", "performance"] });
    try {
      const { api } = served();
      const answer = api.cardanoStakeAccounts.getMockImplementation()!;
      // The first lookup waits 5 s in the Network Worker, as after a 429 or for Demeter's cache.
      api.cardanoStakeAccounts.mockImplementationOnce(async (...args) => {
        await vi.advanceTimersByTimeAsync(5_000);
        return answer(...args);
      });
      const messages: string[] = [];
      await CARDANO_SEED_RECOVERY_ADAPTER.scan(
        input(),
        config(new Map([["cardano", new ProviderKey(TEST_KEY)]])),
        { ...context(api), onProgress: ({ message }) => messages.push(message) },
      );
      const waits = messages.filter((message) => message.startsWith("Waiting for Demeter"));
      expect(waits).toEqual([3, 4, 5].map((seconds) => CARDANO_TEXTS.answerWait(seconds)));
    } finally {
      vi.useRealTimers();
    }
  });

  it("refuses to start without the person's provider key, before any request", async () => {
    const { api } = served();
    await expect(
      CARDANO_SEED_RECOVERY_ADAPTER.scan(input(), config(), context(api)),
    ).rejects.toThrow(/need your own free Demeter key/u);
    expect(api.cardanoStakeAccounts).not.toHaveBeenCalled();
  });

  it("refuses a build whose network API has no Cardano reads", async () => {
    await expect(
      CARDANO_SEED_RECOVERY_ADAPTER.scan(
        input(),
        config(new Map([["cardano", new ProviderKey(TEST_KEY)]])),
        context({}),
      ),
    ).rejects.toThrow(/cannot read Cardano/u);
  });

  it("reads the three roots of a 24-word phrase, Icarus-Trezor's among them", async () => {
    const { api, asked } = served();
    const result = await CARDANO_SEED_RECOVERY_ADAPTER.scan(
      input(`${"abandon ".repeat(23)}art`),
      config(new Map([["cardano", new ProviderKey(TEST_KEY)]])),
      context(api),
    );
    expect(asked.map((batch) => batch.length)).toEqual([1, 1, 1]);
    expect(new Set(asked.flat()).size).toBe(3);
    expect(result.overview.find(({ label }) => label === "Wallet roots")?.value).toBe("3");
  });

  it("asks to confirm 400 phrases, since a 24-word phrase reads three roots' stake accounts", () => {
    // R63 L-1: at two lookups a phrase, 400 phrases stayed at 800, under the gate.
    const settings = {} as SeedLookupSettings; // Cardano's count reads no setting.
    const lookups = seedLookupsPerPhrase([CARDANO_SEED_RECOVERY_ADAPTER], settings);
    expect(lookups).toBe(3);
    const estimate = seedLookupEstimate(400, lookups, "5");
    expect(estimate.lookups).toBe(1_200);
    expect(needsLargeScanConfirmation(estimate)).toBe(true);
  });

  it("shows a 12-word phrase's two lookups as the lower end of the estimate, and keeps the gate at three", async () => {
    // R64 L-1: "at least 3" overstated a 12-word phrase, which reads two roots' stake accounts.
    // A phrase none of whose stake keys was ever seen reads each root's first stake key once.
    const asked: string[] = [];
    const unseen = {
      cardanoStakeAccounts: async (_network: string, stakeAddresses: string[]) => {
        asked.push(...stakeAddresses);
        return stakeAddresses.map((stakeAddress) => ({ ...account(stakeAddress), seen: false }));
      },
      cardanoStakeAccountDetail: vi.fn(),
    };
    await CARDANO_SEED_RECOVERY_ADAPTER.scan(
      input(PHRASE),
      config(new Map([["cardano", new ProviderKey(TEST_KEY)]])),
      context(unseen),
    );
    expect(asked).toHaveLength(2);
    const settings = {} as SeedLookupSettings; // Cardano's count reads no setting.
    const coins = [CARDANO_SEED_RECOVERY_ADAPTER];
    expect(formatLookupEstimate(1, seedScanLookupEstimate(1, coins, settings, "5"))).toBe(
      "1 phrase · at least 2 to 3 provider lookups · under a minute",
    );
    const batch = seedScanLookupEstimate(400, coins, settings, "5");
    expect(lookupCountText(batch)).toBe("at least 800 to 1,200");
    expect(needsLargeScanConfirmation(batch)).toBe(true);
  });

  it("searches an account's payment keys to one bound for all its stake keys, up to the ceiling", () => {
    const named = (count: number, from = 0) =>
      Array.from({ length: count }, (_, index) => `addr-${from + index}`);
    expect(paymentKeyBound([listing(named(5)), listing(named(3, 4))])).toEqual({
      bound: 20 * 8,
      capped: false,
    });
    expect(paymentKeyBound([listing(named(99))])).toEqual({ bound: 2_000, capped: false });
    expect(paymentKeyBound([listing(named(60)), listing(named(40, 60))])).toEqual({
      bound: CARDANO_PAYMENT_KEY_CEILING,
      capped: true,
    });
  });

  it("names the last index searched below the ceiling (AUD-047-UI007)", async () => {
    // 100 listed addresses want 2,000 indices, 101 more than the ceiling allows.
    const many = {
      [STAKE]: {
        ...DETAILS[STAKE]!,
        addresses: Array.from({ length: 101 }, (_, index) =>
          baseAddress(false, index.toString(16).padStart(56, "0"), STAKE),
        ),
        utxos: [],
      },
      [SECOND_STAKE]: { ...DETAILS[SECOND_STAKE]!, utxosComplete: true },
    };
    const result = await CARDANO_SEED_RECOVERY_ADAPTER.scan(
      input(PHRASE),
      config(new Map([["cardano", new ProviderKey(TEST_KEY)]])),
      context(served(many).api),
    );
    expect(result.sections[0]?.state).toBe("partial");
    expect(result.sections[0]?.warning).toContain(
      "Payment keys were searched through index 1,999 in each account; an address listed at another key may belong to this phrase past that index, so its owner is not established.",
    );
  });

  it("shows an own key past the bound as another key's, and stops when cancelled", async () => {
    const opened = CardanoSeedKeys.open("icarus", cardanoIcarusRoot(PHRASE, "", "icarus"));
    try {
      const detail = DETAILS[STAKE]!;
      const owners = async (bound: number) =>
        (
          await classifyStakeKey(
            detail,
            new CardanoPaymentKeys(opened, 0, new AbortController().signal),
            bound,
          )
        ).addresses.map(({ owner }) => owner.kind);
      expect(await owners(34)).toEqual(["own", "own", "own", "script", "other"]);
      expect(await owners(33)).toEqual(["own", "other", "own", "script", "other"]);
      const cancelled = new AbortController();
      cancelled.abort();
      await expect(
        classifyStakeKey(detail, new CardanoPaymentKeys(opened, 0, cancelled.signal), 34),
      ).rejects.toThrow(/cancelled/u);
    } finally {
      opened.wipe();
    }
  });

  it("searches payment keys while timers stand still, as they nearly do in a background tab", async () => {
    const opened = CardanoSeedKeys.open("icarus", cardanoIcarusRoot(PHRASE, "", "icarus"));
    vi.useFakeTimers();
    try {
      const keys = new CardanoPaymentKeys(opened, 0, new AbortController().signal);
      // 100 indices take four turns; a timer turn would wait here until the timers moved on.
      await expect(keys.find("00".repeat(28), 100)).resolves.toBeUndefined();
      expect(keys.derived).toBe(100);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
      opened.wipe();
    }
  });

  it("opens a selected coin's provider key from its field, refuses a missing one, and the wipe drops the texts", () => {
    const adapters = [CARDANO_SEED_RECOVERY_ADAPTER, { id: "bitcoin" }];
    const keys = openProviderKeys({ providerKeyTexts: { cardano: TEST_KEY } }, adapters);
    expect([...keys.keys()]).toEqual(["cardano"]);
    expect(keys.get("cardano")?.reveal()).toBe(TEST_KEY);
    expect(() => openProviderKeys({}, adapters)).toThrow();
    expect(openProviderKeys({}, [{ id: "bitcoin" }]).size).toBe(0);
    const snapshot = {
      providerKeyTexts: { cardano: TEST_KEY },
    } as unknown as RecoveryInputSnapshot;
    wipeRecoveryInputSnapshot(snapshot);
    expect(snapshot.providerKeyTexts).toBeUndefined();
  });

  it("reads the stake keys the Deriver shows (startup self-test)", () => {
    expect(runCardanoScanSelfTest().checks).toHaveLength(1);
  });
});
