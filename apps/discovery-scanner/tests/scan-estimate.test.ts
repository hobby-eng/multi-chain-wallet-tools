import { describe, expect, it, vi } from "vitest";

// The Dash adapter loads the Dash shielded WASM; the test reads it from disk as the build embeds it.
vi.mock("@ckd/dash-wasm/dash_shielded_wasm_bg.wasm", async () => {
  const { readFileSync } = await import("node:fs");
  return {
    default: readFileSync(
      new URL(
        "../../../packages/dash-shielded-wasm/generated/dash_shielded_wasm_bg.wasm",
        import.meta.url,
      ),
    ),
  };
});
import {
  LARGE_SCAN_LOOKUPS,
  countCandidateLines,
  formatLookupEstimate,
  needsLargeScanConfirmation,
  seedLookupEstimate,
  seedLookupsPerPhrase,
  type SeedLookupSettings,
} from "../src/scan-estimate.js";
import { BITCOIN_RECOVERY_ADAPTER } from "../src/coins/bitcoin/index.js";
import { DASH_RECOVERY_ADAPTER } from "../src/coins/dash/index.js";
import { ETHEREUM_RECOVERY_ADAPTER } from "../src/coins/ethereum/index.js";
import { EVM_NETWORK_RECOVERY_ADAPTERS } from "../src/coins/evm-networks.js";
import { createRecoveryCoinRegistry } from "../src/coins/registry.js";

// The adapters of the coins whose estimates these tests read, each from its own module.
const { getRecoveryCoin } = createRecoveryCoinRegistry([
  BITCOIN_RECOVERY_ADAPTER,
  ETHEREUM_RECOVERY_ADAPTER,
  ...EVM_NETWORK_RECOVERY_ADAPTERS,
  DASH_RECOVERY_ADAPTER,
]);
const coins = (...ids: string[]) => ids.map(getRecoveryCoin);

/** The scanner's default address counts, with every optional Dash family off. */
const defaults: SeedLookupSettings = {
  coreReceiveCount: "100",
  coreChangeCount: "100",
  scanCore: true,
  scanLegacyCore: false,
  legacyCoreCount: "100",
  scanCoinJoin: false,
  coinJoinExternalCount: "100",
  coinJoinInternalCount: "20",
  scanIdentityFunding: false,
  scanProviderCollateral: false,
  providerCollateralCount: "100",
  scanPlatformAddresses: true,
  platformAddressCount: "100",
  scanPlatformIdentities: true,
  identityScanLimit: "10",
  requestConcurrency: "5",
  includeUsedZeroBalance: false,
  scanShieldedPool: false,
};

describe("seed scan lookup estimate", () => {
  it("counts one lookup per batch of 100 addresses for each standard branch", () => {
    // Four address families with a receive and a change branch each.
    expect(seedLookupsPerPhrase(coins("bitcoin"), defaults)).toBe(8);
    // Three wallet profiles, receive addresses only.
    expect(seedLookupsPerPhrase(coins("ethereum"), defaults)).toBe(3);
    // Every EVM network scans the same three profiles on its own chain.
    expect(seedLookupsPerPhrase(coins("bnb-chain", "gnosis"), defaults)).toBe(6);
    // Core receive + change in two batches, two Platform batches, ten identity proof calls.
    expect(seedLookupsPerPhrase(coins("dash"), defaults)).toBe(14);
    expect(seedLookupsPerPhrase(coins("bitcoin", "ethereum", "dash"), defaults)).toBe(25);
    expect(seedLookupsPerPhrase(coins("bitcoin"), { ...defaults, coreReceiveCount: "101" })).toBe(
      12,
    );
  });

  it("rounds each Dash branch up on its own, since each branch is looked up in its own batches", () => {
    // AUD-034-FUN002: Core only, without Platform and identities.
    const dash = (settings: Partial<SeedLookupSettings>) =>
      seedLookupsPerPhrase(coins("dash"), {
        ...defaults,
        scanPlatformAddresses: false,
        scanPlatformIdentities: false,
        ...settings,
      });
    expect(dash({ coreReceiveCount: "1", coreChangeCount: "1" })).toBe(2);
    expect(dash({ coreReceiveCount: "99", coreChangeCount: "1" })).toBe(2);
    expect(dash({ coreReceiveCount: "100", coreChangeCount: "0" })).toBe(1);
    expect(dash({ coreReceiveCount: "101", coreChangeCount: "1" })).toBe(3);
    // Receive, change, legacy receive and change, CoinJoin external and internal, and holdings.
    const sevenBranches = dash({
      coreReceiveCount: "1",
      coreChangeCount: "1",
      scanLegacyCore: true,
      legacyCoreCount: "1",
      scanCoinJoin: true,
      coinJoinExternalCount: "1",
      coinJoinInternalCount: "1",
      scanProviderCollateral: true,
      providerCollateralCount: "1",
    });
    expect(sevenBranches).toBe(7);
    expect(dash({ scanCore: false, scanLegacyCore: true, scanCoinJoin: true })).toBe(0);
    // 600 phrases of one receive and one change address each pass the large-scan limit.
    const lookups = dash({ coreReceiveCount: "1", coreChangeCount: "1" });
    expect(needsLargeScanConfirmation(seedLookupEstimate(600, lookups, "5"))).toBe(true);
  });

  it("lets each standard coin state its scan form, and Dash keep its components", () => {
    const options = {
      customPath: false,
      customRange: false,
      requests: "5",
      includeUsedZero: false,
    };
    const bnb = getRecoveryCoin("bnb-chain").standardScan!;
    expect(bnb).toMatchObject({
      receiveLabel: "BNB Chain EOA address minimum",
      startLabel: "Scan BNB Chain holdings",
    });
    expect(bnb.estimate("100", "0", options)).toBe(
      "BNB Chain EOA · 3 standard wallet profiles · 100 minimum derivations per profile + 20-address post-use gaps · 5 network requests at once",
    );
    expect(bnb.changeLabel).toBeUndefined();
    expect(getRecoveryCoin("bitcoin").standardScan).toMatchObject({
      changeLabel: "Change addresses per Bitcoin family",
      startLabel: "Scan Bitcoin holdings",
    });
    expect(getRecoveryCoin("dash").standardScan).toBeUndefined();
  });

  it("refuses a coin it has no estimate for instead of dropping it", () => {
    expect(() => seedLookupsPerPhrase([{ id: "unknown-coin" }], defaults)).toThrow(
      "No lookup estimate",
    );
  });

  it("counts candidate lines the way the scan pairs them", () => {
    expect(countCandidateLines("")).toBe(0);
    expect(countCandidateLines("one")).toBe(1);
    expect(countCandidateLines("one\n")).toBe(1);
    expect(countCandidateLines("one\r\n\n  \ntwo\r\n")).toBe(2);
  });

  it("estimates total lookups and time at the selected concurrency", () => {
    const estimate = seedLookupEstimate(25_000, 8, "5");
    expect(estimate).toEqual({ lookups: 200_000, fewestLookups: 200_000, seconds: 40_000 });
    expect(formatLookupEstimate(25_000, estimate)).toBe(
      "25,000 phrases · at least 200,000 provider lookups · about 11 h 7 min",
    );
    expect(formatLookupEstimate(1, seedLookupEstimate(1, 8, "5"))).toBe(
      "1 phrase · at least 8 provider lookups · under a minute",
    );
    // The shared concurrency rule names the field and its range.
    expect(() => seedLookupEstimate(1, 8, "6")).toThrow(
      /^Estimate concurrency must be an integer/u,
    );
  });

  it("asks for confirmation only above the large-scan limit", () => {
    expect(
      needsLargeScanConfirmation({ lookups: LARGE_SCAN_LOOKUPS, fewestLookups: 0, seconds: 0 }),
    ).toBe(false);
    expect(
      needsLargeScanConfirmation({ lookups: LARGE_SCAN_LOOKUPS + 1, fewestLookups: 0, seconds: 0 }),
    ).toBe(true);
  });
});
