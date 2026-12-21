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
  assertLargeScanConfirmed,
  countCandidateLines,
  dashScanEstimate,
  formatLookupEstimate,
  needsLargeScanConfirmation,
  seedLookupEstimate,
  seedLookupsPerPhrase,
  seedScanLookupEstimate,
  type SeedLookupSettings,
} from "../src/scan-estimate.js";
import { BITCOIN_RECOVERY_ADAPTER } from "../src/coins/bitcoin/index.js";
import { customScanPaths } from "../src/coins/custom-path.js";
import { DASH_RECOVERY_ADAPTER } from "../src/coins/dash/index.js";
import { scanDashIdentities } from "../src/coins/dash/identity-scanner.js";
import { DashPlatformClient } from "../src/coins/dash/platform-client.js";
import { ETHEREUM_RECOVERY_ADAPTER } from "../src/coins/ethereum/index.js";
import { createEvmSeedRecoveryAdapter } from "../src/coins/evm/seed.js";
import { EVM_NETWORK_RECOVERY_ADAPTERS } from "../src/coins/evm-networks.js";
import { createRecoveryCoinRegistry } from "../src/coins/registry.js";
import { tokenScan } from "../src/coins/token-holdings.js";
import { RecoveryNetworkGateway } from "../src/network-gateway.js";
import { recoveryScanConfig } from "../src/seed-scan-input.js";
import { mockNetwork } from "./recovery-scan-fixture.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { wipe } from "@ckd/core/crypto.js";
import { evmNetwork } from "@ckd/public-data-providers/evm-networks.js";
import { tokenNetwork } from "@ckd/public-data-providers/tokens/token-networks.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";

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
  network: "mainnet",
  coreReceiveCount: 100,
  coreChangeCount: 100,
  scanCore: true,
  scanCustomPath: false,
  scanLegacyCore: false,
  legacyCoreCount: 100,
  scanCoinJoin: false,
  coinJoinExternalCount: 100,
  coinJoinInternalCount: 20,
  scanProviderCollateral: false,
  providerCollateralCount: 100,
  scanPlatformAddresses: true,
  platformAddressCount: 100,
  scanPlatformIdentities: true,
  identityGapLimit: 20,
  identityScanLimit: 10,
};

/**
 * The page's settings of a Bitcoin seed scan as typed, every value valid: one receive and one
 * change address a family, and every optional part off.
 */
function typed(
  overrides: Partial<Parameters<typeof recoveryScanConfig>[0]> = {},
): Parameters<typeof recoveryScanConfig>[0] {
  return {
    network: "mainnet",
    account: "0",
    scanCore: true,
    coreReceiveCount: "1",
    coreChangeCount: "1",
    scanCustomPath: false,
    customPathTemplate: "m/44'/0'/0'/0/{index}",
    scanCustomRange: false,
    customPathRangeEnd: "",
    customPathFormat: "legacy",
    customPathCount: "20",
    scanLegacyCore: false,
    legacyCoreCount: "20",
    scanCoinJoin: false,
    coinJoinExternalCount: "20",
    coinJoinInternalCount: "20",
    scanIdentityFunding: false,
    identityFundingCount: "1",
    scanProviderCollateral: false,
    providerCollateralCount: "20",
    scanPlatformAddresses: false,
    platformAddressCount: "20",
    scanPlatformIdentities: false,
    identityStartIndex: "0",
    identityGapLimit: "20",
    identityScanLimit: "100",
    includeUsedZeroBalance: false,
    scanShieldedPool: false,
    ...overrides,
  };
}

/** The parsed settings of a scan of the accounts `first`' to `last`' as custom paths of one address. */
function accountRange(coin: number, first: number, last: number, format: string) {
  return recoveryScanConfig(
    typed({
      scanCustomPath: true,
      scanCustomRange: true,
      customPathTemplate: `m/44'/${coin}'/${first}'/0/{index}`,
      customPathRangeEnd: `m/44'/${coin}'/${last}'/0/{index}`,
      customPathFormat: format,
      customPathCount: "1",
    }),
  );
}

/** Bitcoin accounts 7' to `last`' as custom paths, beside one receive and one change address. */
const bitcoinRange = (last: number) => accountRange(0, 7, last, "legacy");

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
    expect(seedLookupsPerPhrase(coins("bitcoin"), { ...defaults, coreReceiveCount: 101 })).toBe(12);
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
    expect(dash({ coreReceiveCount: 1, coreChangeCount: 1 })).toBe(2);
    expect(dash({ coreReceiveCount: 99, coreChangeCount: 1 })).toBe(2);
    expect(dash({ coreReceiveCount: 100, coreChangeCount: 0 })).toBe(1);
    expect(dash({ coreReceiveCount: 101, coreChangeCount: 1 })).toBe(3);
    // Receive, change, legacy receive and change, CoinJoin external and internal, and holdings.
    const sevenBranches = dash({
      coreReceiveCount: 1,
      coreChangeCount: 1,
      scanLegacyCore: true,
      legacyCoreCount: 1,
      scanCoinJoin: true,
      coinJoinExternalCount: 1,
      coinJoinInternalCount: 1,
      scanProviderCollateral: true,
      providerCollateralCount: 1,
    });
    expect(sevenBranches).toBe(7);
    expect(dash({ scanCore: false, scanLegacyCore: true, scanCoinJoin: true })).toBe(0);
    // 600 phrases of one receive and one change address each pass the large-scan limit.
    const lookups = dash({ coreReceiveCount: 1, coreChangeCount: 1 });
    expect(needsLargeScanConfirmation(seedLookupEstimate(600, lookups, "5"))).toBe(true);
  });

  it("lets each standard coin state its scan form, and Dash keep its components", () => {
    const bnb = getRecoveryCoin("bnb-chain").standardScan!;
    expect(bnb).toMatchObject({
      receiveLabel: "BNB Chain EOA address minimum",
      startLabel: "Scan BNB Chain holdings",
    });
    const settings = recoveryScanConfig(typed({ coreReceiveCount: "100", coreChangeCount: "0" }));
    expect(bnb.estimate(settings, "5")).toBe(
      "BNB Chain EOA · 3 standard wallet profiles · 100 minimum derivations per profile + 20-address post-use gaps · 5 network requests at once",
    );
    expect(getRecoveryCoin("bitcoin").standardScan!.estimate(bitcoinRange(8), "5")).toBe(
      "Bitcoin · 4 standard address families + custom account range · 8 standard minimum addresses + 20-address post-use gaps · 5 network requests at once",
    );
    expect(bnb.changeLabel).toBeUndefined();
    expect(getRecoveryCoin("bitcoin").standardScan).toMatchObject({
      changeLabel: "Change minimum per Bitcoin family",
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

describe("custom paths in the lookup estimate (AUD-042-FUN006)", () => {
  it("adds 20,853 address checks for accounts 7' to 999', in provider batches of their own", () => {
    const paths = customScanPaths(bitcoinRange(999));
    // 993 accounts, each from one address and the range's 20-address margin.
    expect([paths.length, paths.minimum]).toEqual([993, 21]);
    expect(paths.length * paths.minimum).toBe(20_853);
    // Each account is a branch of its own, looked up in its own batches: 993 lookups, not the 209
    // batches of 100 that its addresses would fill side by side.
    expect(seedLookupsPerPhrase(coins("bitcoin"), bitcoinRange(999))).toBe(8 + 993);
  });

  it("asks to confirm the scan above 1,000 lookups, and only there", () => {
    for (const [last, lookups, confirm] of [
      [997, 999, false],
      [998, 1_000, false],
      [999, 1_001, true],
    ] as const) {
      const estimate = seedScanLookupEstimate(1, coins("bitcoin"), bitcoinRange(last), "5");
      expect([estimate.lookups, needsLargeScanConfirmation(estimate)]).toEqual([lookups, confirm]);
    }
    const start = (last: number, largeScanConfirmed: boolean) => () =>
      assertLargeScanConfirmed(
        { batchMnemonics: "", requestConcurrency: "5", largeScanConfirmed },
        bitcoinRange(last),
        coins("bitcoin"),
        "single",
      );
    expect(start(999, false)).toThrow(
      "This scan needs at least 1,001 provider lookups. Confirm the warning above the Start button first.",
    );
    expect(start(999, true)).not.toThrow();
    expect(start(998, false)).not.toThrow();
  });

  it("counts the custom paths of each coin that offers them, with their token reads", () => {
    const ethereum = accountRange(60, 7, 8, "eoa");
    // Three standard profiles and two custom accounts, a batch each.
    expect(seedLookupsPerPhrase(coins("ethereum"), ethereum)).toBe(3 + 2);
    // USDC reads every one of those batches again.
    const withUsdc = createEvmSeedRecoveryAdapter(evmNetwork("ethereum"), {
      tokens: tokenScan([tokenNetwork("usdc", "ethereum")]),
    });
    expect(withUsdc.minimumSeedLookups!(ethereum)).toBe(2 * (3 + 2));
    // Dash scans its custom paths in its Core section, with or without the BIP44 branches.
    const dash = accountRange(5, 7, 8, "p2pkh");
    const onlyCustom = { ...dash, scanCore: false };
    expect(seedLookupsPerPhrase(coins("dash"), dash)).toBe(2 + 2);
    expect(seedLookupsPerPhrase(coins("dash"), onlyCustom)).toBe(2);
    expect(dashScanEstimate(onlyCustom, "5")).toContain("2 minimum address batches + gap 20");
  });

  it("refuses the counts the scan refuses, since it reads the scan's own parsed settings", () => {
    // The estimate once read "" as 0 and "0x10" as 16, where the scan refused both.
    for (const text of ["", " ", "0x10"])
      expect(() => recoveryScanConfig(typed({ coreChangeCount: text }))).toThrow(
        "Core change count must be a whole number of at least 0.",
      );
  });
});

describe("Identity and token work in the lookup estimate (AUD-042-UI008)", () => {
  const identities = recoveryScanConfig(
    typed({
      scanCore: false,
      scanPlatformIdentities: true,
      identityGapLimit: "5",
      identityScanLimit: "100",
    }),
  );

  it("counts the identity calls of a scan without hits, and names the maximum beside them", () => {
    expect(seedLookupsPerPhrase(coins("dash"), identities)).toBe(5);
    expect(dashScanEstimate(identities, "5")).toContain(
      "5 to 100 identity proof calls per seed phrase",
    );
    // A gap as long as the maximum leaves one count.
    const whole = { ...identities, identityGapLimit: 100 };
    expect(seedLookupsPerPhrase(coins("dash"), whole)).toBe(100);
    expect(dashScanEstimate(whole, "5")).toContain(" 100 identity proof calls per seed phrase");
  });

  it("makes as many identity calls without hits as the estimate counts", async () => {
    const seed = mnemonicToSeed(`${"abandon ".repeat(11)}about`);
    let calls = 0;
    const network = mockNetwork({
      platformIdentityByPublicKeyHash: async () => {
        calls += 1;
        // Synthetic proof metadata: no identity at this key.
        return {
          identities: [],
          metadata: { height: "100", coreChainLockedHeight: 99, protocolVersion: 1, timeMs: "1" },
          proofQueries: 1,
          dapiDurationsMs: [2],
        };
      },
    });
    const gateway = new RecoveryNetworkGateway(new SecretEgressGuard(), network);
    try {
      await scanDashIdentities(
        "seed-1",
        seed,
        identities,
        new DashPlatformClient("mainnet", gateway),
        new AbortController().signal,
        () => {},
        () => {},
      );
    } finally {
      wipe(seed);
    }
    expect(calls).toBe(seedLookupsPerPhrase(coins("dash"), identities));
  });

  it("counts token reads only on the network that has the tokens", () => {
    const withUsdc = createEvmSeedRecoveryAdapter(evmNetwork("ethereum"), {
      tokens: tokenScan([tokenNetwork("usdc", "ethereum")]),
    });
    expect(withUsdc.minimumSeedLookups!(recoveryScanConfig(typed()))).toBe(3 + 3);
    // Sepolia has no USDC here: its scan reads no token (token-holdings.test.ts).
    expect(withUsdc.minimumSeedLookups!(recoveryScanConfig(typed({ network: "testnet" })))).toBe(3);
  });
});
