// The lookups the page counts for public keys, against the scans' own requests (AUD-047-UI010).
import { WatchOnlyFixtures } from "./watch-only-fixtures.js";
import { describe, expect, it, vi } from "vitest";
import { HDKey } from "@scure/bip32";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import type { RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import { TEST_MNEMONIC } from "@ckd/test-support/helpers.js";
import type { RecoveryCoinAdapter } from "../src/types.js";
import { needsLargeScanConfirmation } from "../src/scan-estimate.js";
import { describeWatchOnlyInput } from "../src/watch-only-description.js";
import { watchOnlyLookupEstimate } from "../src/watch-only-estimate.js";
import { ALL_DISCOVERY_FEATURES } from "./all-discovery-features.js";

const { adapters, context, publicKey, resolve } = WatchOnlyFixtures;
const [bitcoin, ethereum, dash] = adapters as [
  RecoveryCoinAdapter,
  RecoveryCoinAdapter,
  RecoveryCoinAdapter,
];
const account = (path: string) =>
  HDKey.fromMasterSeed(mnemonicToSeed(TEST_MNEMONIC)).derive(path).publicExtendedKey;

/** The features with the key forms that a multi-chain build reads, as its composition binds them. */
const FEATURES = {
  ...ALL_DISCOVERY_FEATURES,
  resolveWatchOnlyTargets: (raw: string) => resolve(raw, [ethereum]),
};

/** The estimate of `raw` for `adapter`, each branch to `minimumCount` addresses. */
function estimate(adapter: RecoveryCoinAdapter, raw: string, minimumCount: number) {
  const targets = resolve(raw, [adapter]).map(({ material }) => ({ adapter, input: material }));
  return watchOnlyLookupEstimate(targets, { network: "mainnet", minimumCount }, "5");
}

describe("the lookup estimate of a public-key scan", () => {
  it("counts the batches of each branch, and one lookup for an exact key", () => {
    const xpub = account("m/44'/60'/0'/0");
    // One receive chain: 100,000 addresses are 1,000 lookups, and one more address is one more.
    const limit = estimate(ethereum, xpub, 100_000);
    expect(limit.lookups).toBe(1_000);
    expect(needsLargeScanConfirmation(limit)).toBe(false);
    const above = estimate(ethereum, xpub, 100_001);
    expect(above.lookups).toBe(1_001);
    expect(needsLargeScanConfirmation(above)).toBe(true);
    expect(estimate(ethereum, publicKey, 100_001).lookups).toBe(1);
  });

  it("makes as many requests as it counts when every address is unused", async () => {
    const unused = {
      utxoAddresses: vi.fn<RecoveryNetworkApi["utxoAddresses"]>(async (_network, addresses) =>
        addresses.map((address) => ({ address, balance: "0", transactionCount: 0 })),
      ),
      evmAccounts: vi.fn<RecoveryNetworkApi["evmAccounts"]>(async (_coin, _network, addresses) => ({
        chainId: "1",
        blockNumber: "1",
        entries: addresses.map((address) => ({ address, balance: "0", nonce: "0" })),
      })),
      coreStatus: async () => ({ status: "ok" }),
      coreTip: async () => ({ resultSet: [{ height: 7 }] }),
      coreAddressInfo: vi.fn<RecoveryNetworkApi["coreAddressInfo"]>(async (_network, addresses) =>
        addresses.map((address) => ({ address, txCount: 0, balance: "0" })),
      ),
    };
    for (const [adapter, path, api] of [
      [bitcoin, "m/84'/0'/0'", unused.utxoAddresses],
      [ethereum, "m/44'/60'/0'", unused.evmAccounts],
      [dash, "m/44'/5'/0'", unused.coreAddressInfo],
    ] as const) {
      const xpub = account(path);
      await WatchOnlyFixtures.scan(adapter, xpub, context(unused), {
        ...WatchOnlyFixtures.config,
        minimumCount: 101,
      });
      expect(api.mock.calls.length, adapter.label).toBe(estimate(adapter, xpub, 101).lookups);
    }
  });

  it("refuses a coin that states no lookups instead of dropping it", () => {
    const { minimumWatchOnlyLookups: _, ...silent } = ethereum;
    expect(() => estimate(silent, publicKey, 1)).toThrow("No public-key lookup estimate");
  });

  it("is shown with the keys' format, and left out while they are not settled", () => {
    const described = (keys: string, minimum = "100001") =>
      describeWatchOnlyInput(
        FEATURES,
        new Map(adapters.map((adapter) => [adapter.id, adapter])),
        "ethereum",
        keys,
        { minimum, network: "mainnet", requests: "5" },
      );
    const large = described(account("m/44'/60'/0'/0"));
    expect(large.lookups?.lookups).toBe(1_001);
    expect(large.estimate).toMatch(/ · at least 1,001 provider lookups · about 3 min$/u);
    for (const unsettled of [described(""), described("not a key"), described(publicKey, "")])
      expect(unsettled.lookups).toBeUndefined();
  });
});
