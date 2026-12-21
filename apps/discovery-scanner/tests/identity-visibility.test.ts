// An Identity without credits is listed only when used resources with a zero balance are asked
// for, as every other resource is, in the seed scan, the exact-key scan and the identity: lookup,
// and the exports list the same rows. A hidden Identity still counts as found and resets the seed
// scan's gap, so the scan stops where it did, and it gets no history request (AUD-042-FUN012).
// Synthetic Identity IDs and provider answers; no network.
// Imported first: it gives the Dash adapters the Orchard WebAssembly bytes.
import { WatchOnlyFixtures } from "./watch-only-fixtures.js";
import { bytesToHex, hash160, hexToBytes, wipe } from "@ckd/core/crypto.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import type { RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import { describe, expect, it } from "vitest";
import { DASH_RECOVERY_ADAPTER } from "../src/coins/dash/index.js";
import { scanDashIdentities } from "../src/coins/dash/identity-scanner.js";
import { DashPlatformClient } from "../src/coins/dash/platform-client.js";
import { createRecoveryExport } from "../src/export.js";
import { RecoveryNetworkGateway } from "../src/network-gateway.js";
import type { RecoveryScanConfig, RecoveryWalletResult } from "../src/types.js";

const { publicKey, config, context, scan } = WatchOnlyFixtures;
const IDENTITY = "3JF3sEqM796hk5WFqA6EtmEwJQ9quALszsfJyvXNQKy3";
const METADATA = { height: "1", protocolVersion: 1, coreChainLockedHeight: 1, timeMs: "1" };
// BIP39's public test vector.
const MNEMONIC =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const CASES = [
  ["0", false, 0],
  ["0", true, 1],
  ["100000000000", false, 1],
  ["100000000000", true, 1],
] as const;

/** The Identity findings of `result`'s identity section, and of its JSON export. */
function identityRows(result: RecoveryWalletResult): { shown: string[]; exported: string[] } {
  const section = result.sections.find(({ id }) => id === "identity");
  const json = JSON.parse(createRecoveryExport([result], "json").text) as {
    results: Array<{ sections: Array<{ id: string; findings: Array<{ title: string }> }> }>;
  };
  return {
    shown: section?.findings.map(({ title }) => title) ?? [],
    exported:
      json.results[0]?.sections
        .find(({ id }) => id === "identity")
        ?.findings.map(({ title }) => title) ?? [],
  };
}

describe("a found Identity against the zero-balance option", () => {
  it.each(CASES)(
    "with %s credits and the option on = %s, the exact-key scan and the lookup list %i",
    async (balance, includeUsedZeroBalance, listed) => {
      const ctx = context({
        coreStatus: async () => ({ status: "ok" }),
        coreTip: async () => ({ resultSet: [{ height: 1 }] }),
        coreAddressInfo: async (_network, addresses) =>
          addresses.map((address) => ({ address, balance: "0", txCount: 0 })),
        platformAddresses: async () => ({ entries: [], metadata: METADATA }),
        platformIdentityByPublicKeyHash: async () => ({
          identities: [{ identifier: IDENTITY, balance, revision: "0" }],
          metadata: METADATA,
          proofQueries: 1,
          dapiDurationsMs: [1],
        }),
      });
      const options = { ...config, includeUsedZeroBalance };
      const hash = bytesToHex(hash160(hexToBytes(publicKey)));
      for (const result of [
        await scan(DASH_RECOVERY_ADAPTER, `identity:${hash}`, ctx, options),
        await scan(DASH_RECOVERY_ADAPTER, publicKey, ctx, options),
      ]) {
        const expected = Array(listed).fill(IDENTITY);
        expect(identityRows(result)).toEqual({ shown: expected, exported: expected });
        const found = result.sections.find(({ id }) => id === "identity")?.metrics[0];
        expect(found).toEqual({ label: "Identities found", value: "1" });
      }
    },
  );

  it.each(CASES)(
    "with %s credits and the option on = %s, the seed scan lists %i and stops at the same index",
    async (balance, includeUsedZeroBalance, listed) => {
      let lookups = 0;
      let histories = 0;
      const unavailable = (): Promise<never> =>
        Promise.reject(new Error("Unexpected network operation."));
      // The scan asks for Identities by key hash and, for a listed one, for its history.
      const networkApi = {
        ping: async () => "isolated-network-worker-v1",
        coreTransaction: unavailable,
        platformIdentityByPublicKeyHash: async () => {
          lookups += 1;
          return {
            identities: lookups === 1 ? [{ identifier: IDENTITY, balance, revision: "1" }] : [],
            metadata: METADATA,
            proofQueries: 1,
            dapiDurationsMs: [1],
          };
        },
        platformIdentityHistory: async () => {
          histories += 1;
          return {
            resource: IDENTITY,
            balance,
            transactionCount: 1,
            incomingCount: 0,
            outgoingCount: 0,
            totalReceived: "0",
            totalSent: "0",
            totalFees: "0",
            firstSeen: "2026-09-05T00:00:00.000Z",
            lastSeen: "2026-09-05T00:00:00.000Z",
            indexedHeight: 1,
          };
        },
      } as unknown as RecoveryNetworkApi;
      const seed = mnemonicToSeed(MNEMONIC);
      const section = await scanDashIdentities(
        "seed-1",
        seed,
        { ...SEED_CONFIG, includeUsedZeroBalance },
        new DashPlatformClient(
          "mainnet",
          new RecoveryNetworkGateway(new SecretEgressGuard(), networkApi),
        ),
        new AbortController().signal,
        () => {},
        () => {},
      );
      wipe(seed);
      const metric = (label: string) => section.metrics.find((item) => item.label === label)?.value;
      expect(section.findings.map(({ title }) => title)).toEqual(Array(listed).fill(IDENTITY));
      expect([metric("Identities found"), metric("Indexes checked")]).toEqual(["1", "2"]);
      expect(section.state).toBe("complete");
      expect(histories).toBe(listed);
    },
  );
});

/** A seed scan of Identities alone: the gap ends after one empty index. */
const SEED_CONFIG: RecoveryScanConfig = {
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
  scanIdentityFunding: false,
  identityFundingCount: 0,
  scanProviderCollateral: false,
  providerCollateralCount: 0,
  scanPlatformAddresses: false,
  platformAddressCount: 0,
  scanPlatformIdentities: true,
  identityStartIndex: 0,
  identityGapLimit: 1,
  identityScanLimit: 3,
  includeUsedZeroBalance: false,
  scanShieldedPool: false,
};
