// What a Dash seed scan keeps when Cancel stops one of its components: the sections that finished
// keep their findings and the stopped one is partial, in either order, while a component that
// fails stays failed (AUD-042-API001); every kept finding carries its balance unit in each export,
// whatever became of its history (AUD-042-API003). Synthetic provider answers for the public test
// phrase "abandon … about" only.
import { mockNetwork, restoreTimersAndGlobals } from "./recovery-scan-fixture.js";
import { afterEach, describe, expect, it } from "vitest";
import { bech32m } from "@scure/base";
import { bytesToHex } from "@ckd/core/crypto.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import { TEST_MNEMONIC } from "@ckd/test-support/helpers.js";
import { scanCandidates } from "../src/candidate-scan.js";
import { DASH_COIN } from "../src/coins/dash/coin.js";
import { DASH_SEED_RECOVERY_ADAPTER } from "../src/coins/dash/seed.js";
import { createRecoveryExport } from "../src/export.js";
import { emptyHistory, enrichRecoveryHistory } from "../src/history.js";
import { recoveryWorkbookRows } from "../src/report-workbook.js";
import type {
  RecoveryFinding,
  RecoveryScanConfig,
  RecoveryScanContext,
  RecoverySection,
  RecoveryWalletResult,
} from "../src/types.js";
import { CANCELLED_SCAN, WalletScan } from "../src/wallet-result.js";

afterEach(restoreTimersAndGlobals);

/** Core and Platform addresses only, one of each to start with. */
const CONFIG: RecoveryScanConfig = {
  network: "mainnet",
  account: 0,
  scanCore: true,
  coreReceiveCount: 1,
  coreChangeCount: 0,
  scanPlatformAddresses: true,
  platformAddressCount: 1,
  scanPlatformIdentities: false,
  identityScanLimit: 1,
  identityStartIndex: 0,
  identityGapLimit: 1,
  scanCoinJoin: false,
  coinJoinExternalCount: 0,
  coinJoinInternalCount: 0,
  scanLegacyCore: false,
  legacyCoreCount: 0,
  scanIdentityFunding: false,
  identityFundingCount: 0,
  scanProviderCollateral: false,
  providerCollateralCount: 0,
  scanShieldedPool: false,
  includeUsedZeroBalance: false,
};
const PROOF_METADATA = {
  height: "426137",
  coreChainLockedHeight: 2_000_000,
  protocolVersion: 13,
  timeMs: "10",
};
const DUFFS = { asset: "DASH", atomicUnit: "duffs", decimals: 8 };
const CREDITS = { asset: "DASH", atomicUnit: "credits", decimals: 11 };

/** The storage key that DAPI's proof keys a DIP18 address by: 00 and its public-key hash. */
function storageKey(address: string): string {
  const payload = bech32m.fromWords(bech32m.decode(address as `${string}1${string}`).words);
  return `00${bytesToHex(payload.subarray(1))}`;
}

/**
 * Answers for one funded Core address and one funded Platform address, each the first its scan
 * asks for, with its history. `gate` holds a component's first request until the test lets it go.
 */
function fundedAnswers(gate: { core?: () => Promise<void>; platform?: () => Promise<void> }) {
  let core: string | undefined;
  let platform: string | undefined;
  return mockNetwork({
    coreStatus: async () => ({ status: "ok" }),
    coreTip: async () => ({ resultSet: [{ height: 7 }] }),
    coreAddressInfo: async (_network, addresses) => {
      await gate.core?.();
      core ??= addresses[0];
      return addresses.map((address) => ({
        address,
        txCount: address === core ? 1 : 0,
        balance: address === core ? "1" : "0",
      }));
    },
    coreAddressHistory: async (_network, address) => ({
      address,
      txCount: 1,
      balance: "1",
      received: "1",
      sent: "0",
      firstSeenBlockTimestamp: null,
      lastSeenBlockTimestamp: null,
    }),
    platformAddresses: async (_network, addresses) => {
      await gate.platform?.();
      platform ??= storageKey(addresses[0]!);
      return {
        entries: addresses.map((address) => {
          const key = storageKey(address);
          return [key, key === platform ? { balance: "1000", nonce: "0" } : null];
        }),
        metadata: PROOF_METADATA,
      };
    },
    platformAddressHistory: async (_network, address) => ({
      resource: address,
      balance: "1000",
      transactionCount: 1,
      incomingCount: 1,
      outgoingCount: 0,
      totalReceived: "1000",
      totalSent: "0",
      totalFees: null,
      firstSeen: "2026-01-01T00:00:00.000Z",
      lastSeen: "2026-01-01T00:00:00.000Z",
      indexedHeight: 426_140,
    }),
  });
}

/**
 * A scan's context whose Cancel comes once the section `finished` reports its end; the other
 * component's next request then ends with the abort, as the network gateway's do.
 */
function cancelledAfter(finished: "core" | "platform") {
  const stop = new AbortController();
  let finish: () => void = () => {};
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const aborted = async (): Promise<void> => {
    await done;
    stop.abort();
    throw new DOMException("Recovery network operation cancelled.", "AbortError");
  };
  const context: RecoveryScanContext = {
    signal: stop.signal,
    sessionSecretGuard: new SecretEgressGuard(),
    networkApi: fundedAnswers(finished === "core" ? { platform: aborted } : { core: aborted }),
    onProgress: ({ section, message }) => {
      if (section === finished && message.startsWith("Complete")) finish();
    },
    onFinding: () => {},
  };
  return context;
}

function seed(): { id: string; label: string; mnemonic: string; passphrase: string } {
  return { id: "seed-1", label: "Public test phrase", mnemonic: TEST_MNEMONIC, passphrase: "" };
}

function section(result: RecoveryWalletResult, id: RecoverySection["id"]): RecoverySection {
  const found = result.sections.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`The report has no ${id} section.`);
  return found;
}

/** Expects `id` to be the partial section of a cancelled component: no finding, no balance. */
function expectCancelled(result: RecoveryWalletResult, id: RecoverySection["id"]): void {
  expect(section(result, id)).toMatchObject({
    state: "partial",
    findings: [],
    metrics: [{ label: "Status", value: "Cancelled" }],
    warning: "This query was cancelled; its result is unknown.",
  });
}

describe("a Dash seed scan cancelled while one component runs", () => {
  it("keeps a finished Core section's finding and marks Platform cancelled", async () => {
    const context = cancelledAfter("core");
    const result = await DASH_SEED_RECOVERY_ADAPTER.scan(seed(), CONFIG, context);
    expect(section(result, "core")).toMatchObject({ state: "complete" });
    expect(section(result, "core").findings.map(({ balanceAtomic }) => balanceAtomic)).toEqual([
      1n,
    ]);
    expectCancelled(result, "platform");
    expect(await enrichRecoveryHistory(DASH_SEED_RECOVERY_ADAPTER, result, context)).toBe(
      "cancelled",
    );
    // The Core finding's history came with its scan; its unit comes with its balance.
    expect(JSON.parse(createRecoveryExport([result], "json").text)).toMatchObject({
      results: [
        {
          sections: expect.arrayContaining([
            expect.objectContaining({
              id: "core",
              findings: [expect.objectContaining({ balanceAtomic: "1", balanceUnit: DUFFS })],
            }),
          ]),
        },
      ],
    });
  });

  it("keeps a finished Platform section's finding and marks Core cancelled", async () => {
    const context = cancelledAfter("platform");
    const result = await DASH_SEED_RECOVERY_ADAPTER.scan(seed(), CONFIG, context);
    expect(section(result, "platform")).toMatchObject({ state: "complete" });
    expect(section(result, "platform").findings.map(({ balanceUnit }) => balanceUnit)).toEqual([
      CREDITS,
    ]);
    expectCancelled(result, "core");
  });

  it("keeps a component that fails failed, beside the finished one", async () => {
    const networkApi = fundedAnswers({
      platform: async () => {
        throw new Error("Synthetic Platform failure.");
      },
    });
    const result = await DASH_SEED_RECOVERY_ADAPTER.scan(seed(), CONFIG, {
      signal: new AbortController().signal,
      sessionSecretGuard: new SecretEgressGuard(),
      networkApi,
      onProgress: () => {},
      onFinding: () => {},
    });
    expect(section(result, "core")).toMatchObject({ state: "complete" });
    expect(section(result, "platform")).toMatchObject({
      state: "failed",
      metrics: [{ label: "Status", value: "Stopped" }],
    });
  });

  it("keeps the finding in an automatic candidate check, stopped as cancelled", async () => {
    const context = cancelledAfter("core");
    const results: RecoveryWalletResult[] = [];
    await expect(
      scanCandidates(
        [seed()],
        [DASH_SEED_RECOVERY_ADAPTER],
        CONFIG,
        context,
        (phrase) => phrase,
        (result) => results.push(result),
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(results).toHaveLength(1);
    const [dash] = results;
    expect(dash!.warnings).toContain(CANCELLED_SCAN);
    expect(section(dash!, "core").findings.map(({ balanceAtomic }) => balanceAtomic)).toEqual([1n]);
    expectCancelled(dash!, "platform");
  });
});

/** A Core finding of the synthetic report, with its history where the scan loaded one. */
function finding(id: string, history?: RecoveryFinding["history"]): RecoveryFinding {
  return {
    id,
    title: `X${id}`,
    subtitle: "",
    balanceAtomic: 100n,
    balanceLabel: "0.000001 DASH",
    fields: [],
    ...(history === undefined ? {} : { history }),
  };
}

function historyIn(unit: typeof DUFFS): NonNullable<RecoveryFinding["history"]> {
  return {
    ...emptyHistory(unit.asset, unit.atomicUnit, unit.decimals),
    status: "complete",
    totalReceivedAtomic: "100",
    totalSentAtomic: "0",
    transactionCount: 1,
  };
}

/** The cells of the CSV report's finding rows, by the header's column names. */
function csvRows(result: RecoveryWalletResult): Record<string, string>[] {
  const lines = createRecoveryExport([result], "csv").text.trim().split("\r\n");
  const cells = (line: string): string[] =>
    [...line.matchAll(/"((?:[^"]|"")*)"/gu)].map((match) => match[1]!.replaceAll('""', '"'));
  const at = lines.findIndex((line) => line.includes("balance_atomic_unit"));
  const header = cells(lines[at]!);
  return lines
    .slice(at + 1)
    .map(cells)
    .map((row) => Object.fromEntries(header.map((name, column) => [name, row[column] ?? ""])));
}

describe("the balance units of a report whose history pass is cancelled", () => {
  it("are in every export, also for findings whose history came with the scan", async () => {
    const stop = new AbortController();
    const result = new WalletScan(seed(), DASH_COIN, "mainnet").result({
      overview: [],
      sections: [
        // Row two's history came with the scan, as DashScan's Core scan loads it.
        syntheticSection("core", [finding("row-1"), finding("row-2", historyIn(DUFFS))]),
        syntheticSection("platform", [finding("row-3", historyIn(CREDITS))]),
      ],
      warnings: [],
    });
    const outcome = await enrichRecoveryHistory(
      {
        ...DASH_SEED_RECOVERY_ADAPTER,
        // Cancel comes while row one's history is read.
        getHistory: async () => {
          stop.abort();
          throw new DOMException("Stopped", "AbortError");
        },
      },
      result,
      {
        signal: stop.signal,
        networkApi: mockNetwork(),
        onProgress: () => {},
        onFinding: () => {},
      },
    );
    expect(outcome).toBe("cancelled");
    const expected = [
      ["Xrow-1", DUFFS],
      ["Xrow-2", DUFFS],
      ["Xrow-3", CREDITS],
    ] as const;
    const json = JSON.parse(createRecoveryExport([result], "json").text) as {
      results: { sections: { findings: { title: string; balanceUnit?: unknown }[] }[] }[];
    };
    const exported = json.results[0]!.sections.flatMap(({ findings }) => findings);
    expect(exported.map(({ title, balanceUnit }) => [title, balanceUnit])).toEqual(expected);
    const units = ({ asset, atomicUnit, decimals }: typeof DUFFS) => [
      asset,
      atomicUnit,
      String(decimals),
    ];
    expect(
      csvRows(result).map((row) => [
        row.balance_atomic,
        row.balance_asset,
        row.balance_atomic_unit,
        row.balance_decimals,
      ]),
    ).toEqual(expected.map(([, unit]) => ["100", ...units(unit)]));
    const workbook = recoveryWorkbookRows(createRecoveryExport([result], "json").text).resources;
    expect(workbook.slice(1).map((row) => [row[4], row[5], ...row.slice(7, 10)])).toEqual(
      expected.map(([title, unit]) => [title, "100", ...units(unit)]),
    );
  });

  it("keep a unit the scan stated, through its history", async () => {
    const stated: RecoveryFinding = { ...finding("row-1"), balanceUnit: DUFFS };
    // A coin whose section unit differs from the stated one, and whose history is in the latter.
    const coin = {
      ...DASH_SEED_RECOVERY_ADAPTER,
      amountUnit: () => CREDITS,
      getHistory: async () => historyIn(DUFFS),
    };
    const result = new WalletScan(seed(), coin, "mainnet").result({
      overview: [],
      sections: [syntheticSection("core", [stated])],
      warnings: [],
    });
    expect(stated.balanceUnit).toEqual(DUFFS);
    const context: RecoveryScanContext = {
      signal: new AbortController().signal,
      networkApi: mockNetwork(),
      onProgress: () => {},
      onFinding: () => {},
    };
    expect(await enrichRecoveryHistory(coin, result, context)).toBe("complete");
    expect(stated.balanceUnit).toEqual(DUFFS);
    expect(stated.history?.status).toBe("complete");
  });
});

/** A complete section of the synthetic report with `findings`. */
function syntheticSection(id: "core" | "platform", findings: RecoveryFinding[]): RecoverySection {
  return {
    id,
    title: id === "core" ? "Dash Core" : "Dash Platform",
    description: "",
    state: "complete",
    scanned: findings.length,
    source: "",
    proof: "",
    metrics: [],
    findings,
  };
}
