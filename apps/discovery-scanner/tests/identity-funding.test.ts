import { requirePublic, rootFromSeed } from "@ckd/core/bip32.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { bytesToHex, hash160, wipe } from "@ckd/core/crypto.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import { describe, expect, it } from "vitest";
import { scanDashIdentities } from "../src/coins/dash/identity-scanner.js";
import { DashPlatformClient } from "../src/coins/dash/platform-client.js";
import { RecoveryNetworkGateway } from "../src/network-gateway.js";
import type { RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import type { RecoveryScanConfig } from "../src/types.js";

const MNEMONIC =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
// Synthetic identity ID and transaction hash (32 bytes of 0x22 each); the funding input address
// below is m/44'/5'/0'/0/1 of the same public test phrase.
const IDENTITY = "3JF3sEqM796hk5WFqA6EtmEwJQ9quALszsfJyvXNQKy3";
const FUNDING_TRANSACTION = "2222222222222222222222222222222222222222222222222222222222222222";

function unavailable(): Promise<never> {
  return Promise.reject(new Error("Unexpected network operation."));
}

function baseApi(): RecoveryNetworkApi {
  return {
    ping: async () => "isolated-network-worker-v1",
    coreStatus: unavailable,
    coreTip: unavailable,
    coreAddressInfo: unavailable,
    coreAddressHistory: unavailable,
    coreTransaction: unavailable,
    platformAddresses: unavailable,
    platformAddressHistory: unavailable,
    platformIdentityByPublicKeyHash: unavailable,
    platformIdentityHistory: unavailable,
    shieldedPage: unavailable,
    addressHistory: unavailable,
    utxoAddresses: unavailable,
    evmAccounts: unavailable,
    accountStates: unavailable,
  };
}

const config: RecoveryScanConfig = {
  network: "mainnet",
  account: 0,
  scanCore: false,
  coreReceiveCount: 0,
  coreChangeCount: 0,
  scanLegacyCore: false,
  legacyCoreCount: 0,
  scanCoinJoin: false,
  coinJoinExternalCount: 0,
  coinJoinInternalCount: 0,
  scanIdentityFunding: true,
  identityFundingCount: 1,
  scanProviderCollateral: false,
  providerCollateralCount: 0,
  scanPlatformAddresses: false,
  platformAddressCount: 0,
  scanPlatformIdentities: true,
  identityStartIndex: 0,
  identityGapLimit: 1,
  identityScanLimit: 2,
  includeUsedZeroBalance: false,
  scanShieldedPool: false,
};

describe("Dash identity registration funding", () => {
  it("links the asset-lock transaction and matches its DIP13 registration key", async () => {
    const seed = mnemonicToSeed(MNEMONIC);
    const network = getDashNetwork("mainnet");
    const root = rootFromSeed(seed, network.versions);
    const path = "m/9'/5'/5'/1'/0";
    const node = root.derive(path);
    const publicKey = requirePublic(node, path);
    const registrationKeyHash = bytesToHex(hash160(publicKey));
    wipe(publicKey);
    node.wipePrivateData();
    root.wipePrivateData();

    let identityLookup = 0;
    const networkApi: RecoveryNetworkApi = {
      ...baseApi(),
      platformIdentityByPublicKeyHash: async () => {
        identityLookup += 1;
        return {
          identities:
            identityLookup === 1
              ? [{ identifier: IDENTITY, balance: "150000000000", revision: "1" }]
              : [],
          metadata: { height: "100", coreChainLockedHeight: 99, protocolVersion: 1, timeMs: "1" },
          proofQueries: 1,
          dapiDurationsMs: [2],
        };
      },
      platformIdentityHistory: async () => ({
        resource: IDENTITY,
        balance: "150000000000",
        transactionCount: 1,
        incomingCount: 1,
        outgoingCount: 0,
        totalReceived: "150000000000",
        totalSent: "0",
        totalFees: "0",
        firstSeen: "2026-09-05T00:00:00.000Z",
        lastSeen: "2026-09-05T00:00:00.000Z",
        indexedHeight: 100,
        fundingCoreTx: FUNDING_TRANSACTION,
      }),
      coreTransaction: async () => ({
        hash: FUNDING_TRANSACTION,
        type: "ASSET_LOCK",
        timestamp: "2026-09-05T00:00:00.000Z",
        inputAddresses: ["XbctnEsgWTn5j1co3emZynemxSFPqkLRKZ"],
        assetLockCreditOutputs: [{ amount: "150000000", publicKeyHash: registrationKeyHash }],
      }),
    };
    const gateway = new RecoveryNetworkGateway(new SecretEgressGuard(), networkApi);
    const section = await scanDashIdentities(
      "seed-1",
      seed,
      config,
      new DashPlatformClient("mainnet", gateway),
      new AbortController().signal,
      () => {},
      () => {},
    );
    wipe(seed);

    expect(section.findings).toHaveLength(1);
    expect(
      Object.fromEntries(section.findings[0]!.fields.map(({ label, value }) => [label, value])),
    ).toMatchObject({
      "L1 funding transaction": FUNDING_TRANSACTION,
      "L1 funding inputs": "XbctnEsgWTn5j1co3emZynemxSFPqkLRKZ",
      "Asset-lock credit key hash": registrationKeyHash,
      "Registration funding key path": path,
    });
    expect(section.metrics).toContainEqual({ label: "L1 funding details", value: "1/1 linked" });
    expect(section.warning).toBeUndefined();

    // Each auxiliary read fails by its own name; the balance stays (AUD-047-UI005).
    const failing = async (failed: "coreTransaction" | "platformIdentityHistory") => {
      identityLookup = 0;
      const bytes = mnemonicToSeed(MNEMONIC);
      try {
        return await scanDashIdentities(
          "seed-1",
          bytes,
          config,
          new DashPlatformClient(
            "mainnet",
            new RecoveryNetworkGateway(new SecretEgressGuard(), {
              ...networkApi,
              [failed]: unavailable,
            }),
          ),
          new AbortController().signal,
          () => {},
          () => {},
        );
      } finally {
        wipe(bytes);
      }
    };
    const unfunded = await failing("coreTransaction");
    expect(unfunded.warning).toBe(
      "The L1 funding transaction could not be read for 1 identity; the history and the proof-verified balance of each remain valid.",
    );
    expect(unfunded.findings[0]?.history?.status).not.toBe("unavailable");
    expect(unfunded.findings[0]?.balanceAtomic).toBe(150_000_000_000n);
    const unread = await failing("platformIdentityHistory");
    expect(unread.warning).toBe(
      "Historical details were unavailable or failed the DAPI balance cross-check for 1 identity, so no L1 funding could be looked up there; proof-verified balances remain valid.",
    );
    expect(unread.findings[0]?.balanceAtomic).toBe(150_000_000_000n);
  });

  it("names every height its identities were proven at (AUD-047-UI004)", async () => {
    const seed = mnemonicToSeed(MNEMONIC);
    let height = 99;
    const networkApi: RecoveryNetworkApi = {
      ...baseApi(),
      platformIdentityByPublicKeyHash: async () => {
        height += 1;
        return {
          identities: [],
          metadata: {
            height: String(height),
            coreChainLockedHeight: 99,
            protocolVersion: 1,
            timeMs: "1",
          },
          proofQueries: 1,
          dapiDurationsMs: [2],
        };
      },
    };
    try {
      const section = await scanDashIdentities(
        "seed-1",
        seed,
        { ...config, scanIdentityFunding: false, identityGapLimit: 3, identityScanLimit: 3 },
        new DashPlatformClient(
          "mainnet",
          new RecoveryNetworkGateway(new SecretEgressGuard(), networkApi),
        ),
        new AbortController().signal,
        () => {},
        () => {},
      );
      expect(section.proof).toContain("Platform heights 100–102");
    } finally {
      wipe(seed);
    }
  });

  it("limits proof lookups to two concurrent unique-key requests", async () => {
    const seed = mnemonicToSeed(MNEMONIC);
    let active = 0;
    let maximumActive = 0;
    let lookupCount = 0;
    const networkApi: RecoveryNetworkApi = {
      ...baseApi(),
      platformIdentityByPublicKeyHash: async () => {
        lookupCount += 1;
        active += 1;
        maximumActive = Math.max(maximumActive, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active -= 1;
        return {
          identities: [],
          metadata: { height: "100", coreChainLockedHeight: 99, protocolVersion: 1, timeMs: "1" },
          proofQueries: 1,
          dapiDurationsMs: [2],
        };
      },
    };
    const gateway = new RecoveryNetworkGateway(new SecretEgressGuard(), networkApi);
    try {
      const section = await scanDashIdentities(
        "seed-1",
        seed,
        { ...config, scanIdentityFunding: false, identityGapLimit: 5, identityScanLimit: 5 },
        new DashPlatformClient("mainnet", gateway),
        new AbortController().signal,
        () => {},
        () => {},
      );

      expect(lookupCount).toBe(5);
      expect(maximumActive).toBe(2);
      expect(section.scanned).toBe(5);
      expect(section.metrics).toContainEqual({ label: "Proof queries", value: "5" });
    } finally {
      wipe(seed);
    }
  });

  it("rejects non-unique fallback proof responses for standard ECDSA identity keys", async () => {
    const seed = mnemonicToSeed(MNEMONIC);
    const networkApi: RecoveryNetworkApi = {
      ...baseApi(),
      platformIdentityByPublicKeyHash: async () => ({
        identities: [],
        metadata: { height: "100", coreChainLockedHeight: 99, protocolVersion: 1, timeMs: "1" },
        proofQueries: 2,
        dapiDurationsMs: [2, 3],
      }),
    };
    const gateway = new RecoveryNetworkGateway(new SecretEgressGuard(), networkApi);
    try {
      await expect(
        scanDashIdentities(
          "seed-1",
          seed,
          { ...config, scanIdentityFunding: false, identityGapLimit: 1, identityScanLimit: 1 },
          new DashPlatformClient("mainnet", gateway),
          new AbortController().signal,
          () => {},
          () => {},
        ),
      ).rejects.toThrow("Identity proof-query count must be one.");
    } finally {
      wipe(seed);
    }
  });
});
