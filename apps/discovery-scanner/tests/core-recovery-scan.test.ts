// The streamed Dash Core recovery scan: the chunks it derives and queries, and its address gap.
import { coreReads, mockNetwork, restoreTimersAndGlobals } from "./recovery-scan-fixture.js";
import { TEST_MNEMONIC as MNEMONIC } from "@ckd/test-support/helpers.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { scanDashCoinJoin } from "../src/coins/dash/coinjoin-scanner.js";
import { scanDashCore } from "../src/coins/dash/core-scanner.js";
import { scanDashProviderCollateral } from "../src/coins/dash/funding-scanner.js";
import { scanDashLegacyCore } from "../src/coins/dash/legacy-core-scanner.js";
import { DASH_SEED_RECOVERY_ADAPTER } from "../src/coins/dash/seed.js";
import { extendAddressTarget } from "../src/coins/dash/util.js";
import { AddressGapTracker } from "../src/address-gap.js";
import { BIP32_BRANCH_SIZE } from "@ckd/core/bip32-limits.js";
import { RecoveryNetworkGateway } from "../src/network-gateway.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import type { RecoveryScanConfig } from "../src/types.js";
import { afterEach, describe, expect, it } from "vitest";
afterEach(restoreTimersAndGlobals);

describe("streamed Core recovery scan", () => {
  it("uses the selected account for Dash Mobile CoinJoin discovery", async () => {
    const seed = mnemonicToSeed(MNEMONIC);
    const guard = new SecretEgressGuard();
    guard.registerBytes("seed", seed);
    const requestedAddresses: string[] = [];
    const gateway = new RecoveryNetworkGateway(
      guard,
      mockNetwork({
        coreStatus: async () => ({ status: "ok" }),
        coreTip: async () => ({ resultSet: [{ height: 2_300_000 }] }),
        coreAddressInfo: async (_network, addresses) => {
          requestedAddresses.push(...addresses);
          return addresses.map((address) => ({ address, balance: "0", txCount: 0 }));
        },
      }),
    );
    const config: RecoveryScanConfig = {
      network: "mainnet",
      account: 1,
      scanCore: false,
      scanPlatformAddresses: false,
      scanPlatformIdentities: false,
      coreReceiveCount: 0,
      coreChangeCount: 0,
      platformAddressCount: 0,
      scanLegacyCore: false,
      legacyCoreCount: 0,
      scanCoinJoin: true,
      coinJoinExternalCount: 1,
      coinJoinInternalCount: 0,
      scanIdentityFunding: false,
      identityFundingCount: 0,
      scanProviderCollateral: false,
      providerCollateralCount: 0,
      identityStartIndex: 0,
      identityGapLimit: 1,
      identityScanLimit: 1,
      includeUsedZeroBalance: false,
      scanShieldedPool: false,
    };
    try {
      await scanDashCoinJoin(
        "seed-1",
        seed,
        config,
        coreReads(gateway, config.network),
        new AbortController().signal,
        () => {},
        () => {},
      );
      expect(requestedAddresses).toEqual(["XueRMZYBUVDiqsg43YL769qepr7JmxGwhG"]);
    } finally {
      seed.fill(0);
    }
  });

  // AUD-042-UI002: the preview once showed account 0' for every account.
  it.each(["mainnet", "testnet"] as const)(
    "previews the CoinJoin chains that the scan of account 7 exports (%s)",
    async (network) => {
      const seed = mnemonicToSeed(MNEMONIC);
      // Synthetic answers: the first address of each chain is used, the rest are empty.
      const gateway = new RecoveryNetworkGateway(
        new SecretEgressGuard(),
        mockNetwork({
          coreStatus: async () => ({ status: "ok" }),
          coreTip: async () => ({ resultSet: [{ height: 2_300_000 }] }),
          coreAddressInfo: async (_network, addresses) =>
            addresses.map((address) => ({
              address,
              balance: addresses.length === 1 ? "1" : "0",
              txCount: addresses.length === 1 ? 1 : 0,
            })),
          coreAddressHistory: async (_network, address) => ({
            address,
            txCount: 1,
            received: "1",
            sent: "0",
            firstSeenBlockTimestamp: "2026-01-01T00:00:00.000Z",
            lastSeenBlockTimestamp: "2026-01-01T00:00:00.000Z",
          }),
        }),
      );
      const config: RecoveryScanConfig = {
        network,
        account: 7,
        scanCore: true,
        coreReceiveCount: 0,
        coreChangeCount: 0,
        scanLegacyCore: false,
        legacyCoreCount: 0,
        scanCoinJoin: true,
        coinJoinExternalCount: 1,
        coinJoinInternalCount: 1,
        scanIdentityFunding: false,
        identityFundingCount: 0,
        scanProviderCollateral: false,
        providerCollateralCount: 0,
        scanPlatformAddresses: false,
        platformAddressCount: 0,
        scanPlatformIdentities: false,
        identityStartIndex: 0,
        identityGapLimit: 0,
        identityScanLimit: 0,
        includeUsedZeroBalance: false,
        scanShieldedPool: false,
      };
      try {
        const section = await scanDashCoinJoin(
          "seed-1",
          seed,
          config,
          coreReads(gateway, config.network),
          new AbortController().signal,
          () => {},
          () => {},
        );
        const [external, internal] = section.findings.map(
          (finding) => finding.fields.find(({ label }) => label === "Derivation path")?.value,
        );
        const coin = network === "mainnet" ? 5 : 1;
        expect([external, internal]).toEqual([
          `m/9'/${coin}'/4'/7'/0/0`,
          `m/9'/${coin}'/4'/7'/1/0`,
        ]);
        expect(DASH_SEED_RECOVERY_ADAPTER.coinJoinPreview?.(network, 7)).toBe(
          `external ${external!.replace(/\/0$/u, "/i")} · internal ${internal!.replace(/\/0$/u, "/i")}`,
        );
      } finally {
        seed.fill(0);
      }
    },
  );

  it("derives and queries branch-bounded chunks without transmitting the seed", async () => {
    const seed = mnemonicToSeed(MNEMONIC);
    const guard = new SecretEgressGuard();
    guard.registerString("mnemonic", MNEMONIC);
    guard.registerBytes("seed", seed);
    let addressBatches = 0;
    const requestedAddresses: string[] = [];
    const networkApi = mockNetwork({
      coreStatus: async () => ({ status: "ok" }),
      coreTip: async () => ({
        resultSet: [{ height: 2_300_000, timestamp: "2026-09-02T00:00:00.000Z" }],
      }),
      coreAddressInfo: async (_network, addresses) => {
        addressBatches += 1;
        const batchStart = requestedAddresses.length;
        requestedAddresses.push(...addresses);
        return addresses.map((address, index) => ({
          address,
          balance: batchStart + index === 0 || batchStart + index === 201 ? "100000000" : "0",
          txCount: batchStart + index === 0 || batchStart + index === 201 ? 1 : 0,
        }));
      },
    });
    const gateway = new RecoveryNetworkGateway(guard, networkApi);
    const config: RecoveryScanConfig = {
      network: "testnet",
      account: 0,
      scanCore: true,
      scanPlatformAddresses: false,
      scanPlatformIdentities: false,
      coreReceiveCount: 201,
      coreChangeCount: 101,
      platformAddressCount: 0,
      scanLegacyCore: false,
      legacyCoreCount: 0,
      scanCoinJoin: false,
      coinJoinExternalCount: 0,
      coinJoinInternalCount: 0,
      scanIdentityFunding: false,
      identityFundingCount: 0,
      scanProviderCollateral: false,
      providerCollateralCount: 0,
      identityStartIndex: 0,
      identityGapLimit: 1,
      identityScanLimit: 1,
      includeUsedZeroBalance: false,
      scanShieldedPool: false,
    };
    const progress: number[] = [];
    const findings: string[] = [];
    try {
      const section = await scanDashCore(
        "seed-1",
        seed,
        config,
        coreReads(gateway, config.network),
        new AbortController().signal,
        (value) => progress.push(value.completed),
        (finding) => findings.push(finding.title),
      );
      expect(section.scanned).toBe(302);
      expect(addressBatches).toBe(5);
      expect(requestedAddresses).toHaveLength(302);
      expect(new Set(requestedAddresses).size).toBe(302);
      expect(progress.at(-1)).toBe(302);
      expect(findings).toHaveLength(2);
      expect(section.metrics[0]?.value).toBe("2 DASH");
      expect(gateway.requestCount).toBe(9);
    } finally {
      seed.fill(0);
    }
  });

  it.each([0, 7])(
    "derives opt-in Dash transparent recovery families for account %i without transmitting secret material",
    async (account) => {
      const seed = mnemonicToSeed(MNEMONIC);
      const guard = new SecretEgressGuard();
      guard.registerString("mnemonic", MNEMONIC);
      guard.registerBytes("seed", seed);
      const requestedAddresses: string[] = [];
      const networkApi = mockNetwork({
        coreStatus: async () => ({ status: "ok" }),
        coreTip: async () => ({
          resultSet: [{ height: 2_300_000, timestamp: "2026-09-02T00:00:00.000Z" }],
        }),
        coreAddressInfo: async (_network, addresses) => {
          requestedAddresses.push(...addresses);
          return addresses.map((address) => ({
            address,
            balance: addresses.length === 1 ? "1" : "0",
            txCount: addresses.length === 1 ? 1 : 0,
          }));
        },
        coreAddressHistory: async (_network, address) => ({
          address,
          txCount: 1,
          received: "1",
          sent: "0",
          firstSeenBlockTimestamp: "2026-01-01T00:00:00.000Z",
          lastSeenBlockTimestamp: "2026-01-01T00:00:00.000Z",
        }),
      });
      const gateway = new RecoveryNetworkGateway(guard, networkApi);
      const config: RecoveryScanConfig = {
        network: "testnet",
        account,
        scanCore: true,
        scanPlatformAddresses: false,
        scanPlatformIdentities: false,
        coreReceiveCount: 1,
        coreChangeCount: 0,
        platformAddressCount: 0,
        scanLegacyCore: true,
        legacyCoreCount: 1,
        scanCoinJoin: true,
        coinJoinExternalCount: 1,
        coinJoinInternalCount: 1,
        scanIdentityFunding: true,
        identityFundingCount: 1,
        scanProviderCollateral: true,
        providerCollateralCount: 1,
        identityStartIndex: 0,
        identityGapLimit: 1,
        identityScanLimit: 1,
        includeUsedZeroBalance: false,
        scanShieldedPool: false,
      };
      try {
        const coinjoin = await scanDashCoinJoin(
          "seed-1",
          seed,
          config,
          coreReads(gateway, config.network),
          new AbortController().signal,
          () => {},
          () => {},
        );
        const legacy = await scanDashLegacyCore(
          "seed-1",
          seed,
          config,
          coreReads(gateway, config.network),
          new AbortController().signal,
          () => {},
          () => {},
        );
        const providerCollateral = await scanDashProviderCollateral(
          "seed-1",
          seed,
          config,
          coreReads(gateway, config.network),
          new AbortController().signal,
          () => {},
          () => {},
        );
        const paths = [
          ...coinjoin.findings,
          ...legacy.findings,
          ...providerCollateral.findings,
        ].map((finding) => finding.fields.find(({ label }) => label === "Derivation path")?.value);
        expect(paths).toEqual(
          expect.arrayContaining([
            `m/9'/1'/4'/${account}'/0/0`,
            `m/9'/1'/4'/${account}'/1/0`,
            `m/${account}'/0/0`,
            `m/${account}'/1/0`,
            "m/9'/1'/3'/0'/0",
          ]),
        );
        expect(requestedAddresses).toHaveLength(105);
        expect(requestedAddresses).not.toContain(MNEMONIC);
        expect(requestedAddresses.some((value) => value.length > 0 && value !== MNEMONIC)).toBe(
          true,
        );
        expect(coinjoin.findings[0]?.fields).toContainEqual({
          label: "Scan family",
          value: "Dash Mobile CoinJoin · DIP9",
        });
      } finally {
        seed.fill(0);
      }
    },
  );
});

describe("dynamic recovery discovery gap and history filter", () => {
  it("keeps scanning 20 positions past used addresses even when an empty historical row is hidden", async () => {
    const seed = mnemonicToSeed(MNEMONIC);
    const guard = new SecretEgressGuard();
    guard.registerBytes("seed", seed);
    let derivedOffset = 0;
    let fundedHistoryCalls = 0;
    const networkApi = mockNetwork({
      coreStatus: async () => ({ status: "ok" }),
      coreTip: async () => ({ resultSet: [{ height: 1 }] }),
      coreAddressInfo: async (_network, addresses) => {
        const start = derivedOffset;
        derivedOffset += addresses.length;
        return addresses.map((address, offset) => {
          const index = start + offset;
          return {
            address,
            balance: index === 99 ? "100000000" : "0",
            txCount: index === 99 || index === 119 ? 1 : 0,
          };
        });
      },
      coreAddressHistory: async (_network, address) => {
        fundedHistoryCalls += 1;
        return {
          address,
          txCount: 1,
          received: "100000000",
          sent: "0",
          firstSeenBlockTimestamp: "2025-03-01T00:00:00.000Z",
          lastSeenBlockTimestamp: "2025-03-01T00:00:00.000Z",
        };
      },
    });
    const gateway = new RecoveryNetworkGateway(guard, networkApi);
    const config: RecoveryScanConfig = {
      network: "testnet",
      account: 0,
      scanCore: true,
      scanPlatformAddresses: false,
      scanPlatformIdentities: false,
      coreReceiveCount: 100,
      coreChangeCount: 0,
      platformAddressCount: 0,
      scanLegacyCore: false,
      legacyCoreCount: 0,
      scanCoinJoin: false,
      coinJoinExternalCount: 0,
      coinJoinInternalCount: 0,
      scanIdentityFunding: false,
      identityFundingCount: 0,
      scanProviderCollateral: false,
      providerCollateralCount: 0,
      identityStartIndex: 0,
      identityGapLimit: 1,
      identityScanLimit: 1,
      includeUsedZeroBalance: false,
      scanShieldedPool: false,
    };
    try {
      const section = await scanDashCore(
        "gap",
        seed,
        config,
        coreReads(gateway, config.network),
        new AbortController().signal,
        () => {},
        () => {},
      );
      expect(section.scanned).toBe(140);
      expect(section.findings).toHaveLength(1);
      expect(fundedHistoryCalls).toBe(1);
      expect(section.findings[0]?.subtitle).toBe("Receive address #99");
      expect(section.findings[0]?.fields).toContainEqual({
        label: "First seen",
        value: "2025-03-01T00:00:00.000Z",
      });
      expect(section.metrics.find(({ label }) => label === "Previously used · empty")?.value).toBe(
        "1",
      );
    } finally {
      seed.fill(0);
    }
  });

  it("shows and enriches an empty historical address only when requested", async () => {
    const seed = mnemonicToSeed(MNEMONIC);
    const guard = new SecretEgressGuard();
    guard.registerBytes("seed", seed);
    let addressInfoCalls = 0;
    const historyAddresses: string[] = [];
    const networkApi = mockNetwork({
      coreStatus: async () => ({ status: "ok" }),
      coreTip: async () => ({ resultSet: [{ height: 1 }] }),
      coreAddressInfo: async (_network, addresses) => {
        addressInfoCalls += 1;
        return addresses.map((address, index) => ({
          address,
          balance: addressInfoCalls === 1 && index === 1 ? "100000000" : "0",
          txCount: addressInfoCalls === 1 && index < 2 ? 2 : 0,
        }));
      },
      coreAddressHistory: async (_network, address) => {
        historyAddresses.push(address);
        return {
          address,
          txCount: "2",
          received: "250000000",
          sent: "250000000",
          firstSeenBlockTimestamp: "2025-01-01T00:00:00.000Z",
          lastSeenBlockTimestamp: "2025-02-01T00:00:00.000Z",
        };
      },
    });
    const gateway = new RecoveryNetworkGateway(guard, networkApi);
    const config: RecoveryScanConfig = {
      network: "testnet",
      account: 0,
      scanCore: true,
      scanPlatformAddresses: false,
      scanPlatformIdentities: false,
      coreReceiveCount: 2,
      coreChangeCount: 0,
      platformAddressCount: 0,
      scanLegacyCore: false,
      legacyCoreCount: 0,
      scanCoinJoin: false,
      coinJoinExternalCount: 0,
      coinJoinInternalCount: 0,
      scanIdentityFunding: false,
      identityFundingCount: 0,
      scanProviderCollateral: false,
      providerCollateralCount: 0,
      identityStartIndex: 0,
      identityGapLimit: 1,
      identityScanLimit: 1,
      includeUsedZeroBalance: true,
      scanShieldedPool: false,
    };
    try {
      const section = await scanDashCore(
        "history",
        seed,
        config,
        coreReads(gateway, config.network),
        new AbortController().signal,
        () => {},
        () => {},
      );
      expect(section.scanned).toBe(22);
      expect(section.findings).toHaveLength(2);
      expect(historyAddresses).toHaveLength(2);
      expect(section.findings.some(({ balanceAtomic }) => (balanceAtomic ?? 0n) > 0n)).toBe(true);
      expect(section.findings[0]?.fields).toContainEqual({
        label: "Lifetime received",
        value: "2.5 DASH",
      });
      expect(section.findings[0]?.fields).toContainEqual({
        label: "Lifetime sent",
        value: "2.5 DASH",
      });
      expect(section.findings[0]?.fields).toContainEqual({
        label: "First seen",
        value: "2025-01-01T00:00:00.000Z",
      });
      expect(section.findings[0]?.fields).toContainEqual({
        label: "Last seen",
        value: "2025-02-01T00:00:00.000Z",
      });
    } finally {
      seed.fill(0);
    }
  });

  it("calculates an index-space-bounded 20-address extension", () => {
    expect(extendAddressTarget(100, 99)).toEqual({ target: 120, truncated: false });
    expect(extendAddressTarget(140, 99)).toEqual({ target: 140, truncated: false });
  });

  it("reports a gap that the end of the index space cut short as partial (AUD-035-FUN006)", () => {
    const last = BIP32_BRANCH_SIZE - 1;
    // A use 21 places before the end still leaves its whole gap.
    const whole = new AddressGapTracker();
    expect(whole.extend(1, last - 20)).toBe(BIP32_BRANCH_SIZE);
    expect([whole.truncated, whole.state, whole.warning]).toEqual([false, "complete", undefined]);
    // One place later, and at the last index 2,147,483,647, the gap is cut short.
    for (const used of [last - 19, last]) {
      const cut = new AddressGapTracker();
      expect(cut.extend(1, used)).toBe(BIP32_BRANCH_SIZE);
      expect([cut.truncated, cut.state]).toEqual([true, "partial"]);
      expect(cut.warning).toMatch(/end of the BIP32 index space/u);
      // A later, whole gap does not make the section complete again.
      cut.extend(BIP32_BRANCH_SIZE, 10);
      expect(cut.state).toBe("partial");
    }
  });
});
