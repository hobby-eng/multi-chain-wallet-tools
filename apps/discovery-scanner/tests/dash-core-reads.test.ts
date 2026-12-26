// One reading of each Dash Core address per wallet, whichever of its sections comes to it first
// (AUD-047-FUN001). The first address of the legacy mobile chain m/0'/0 is also a custom path's
// here. Synthetic provider answers for the public test phrase "abandon … about" only.
import { mockNetwork, restoreTimersAndGlobals } from "./recovery-scan-fixture.js";
import { afterEach, describe, expect, it } from "vitest";
import { requirePublic, rootFromSeed } from "@ckd/core/bip32.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { encodeP2pkh, hash160 } from "@ckd/core/crypto.js";
import { getDashNetwork } from "@ckd/core/networks.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import { TEST_MNEMONIC } from "@ckd/test-support/helpers.js";
import { DashCoreReads } from "../src/coins/dash/core-reads.js";
import { DASH_SEED_RECOVERY_ADAPTER } from "../src/coins/dash/seed.js";
import { groupSummary } from "../src/discovery-renderers.js";
import { RecoveryNetworkGateway } from "../src/network-gateway.js";
import type { RecoveryScanConfig } from "../src/types.js";

afterEach(restoreTimersAndGlobals);

const CONFIG = {
  network: "mainnet",
  account: 0,
  scanCore: true,
  coreReceiveCount: 1,
  coreChangeCount: 0,
  scanLegacyCore: true,
  legacyCoreCount: 1,
  scanCoinJoin: false,
  coinJoinExternalCount: 0,
  coinJoinInternalCount: 0,
  scanIdentityFunding: false,
  identityFundingCount: 0,
  scanProviderCollateral: false,
  providerCollateralCount: 0,
  scanPlatformAddresses: false,
  platformAddressCount: 0,
  scanPlatformIdentities: false,
  scanShieldedPool: false,
  scanCustomPath: true,
  customPathTemplate: "m/0'/0/{index}",
  customPathFormat: "p2pkh",
  customPathCount: 1,
} as RecoveryScanConfig;

/** The address of m/0'/0/0, which both path families reach. */
const SHARED = (() => {
  const network = getDashNetwork("mainnet");
  const node = rootFromSeed(mnemonicToSeed(TEST_MNEMONIC), network.versions).derive("m/0'/0/0");
  return encodeP2pkh(hash160(requirePublic(node, "m/0'/0/0")), network.p2pkh);
})();

/** A scan whose provider gives the shared address 1 DASH at first, then `later` if asked again. */
async function scan(includeUsedZeroBalance: boolean, later: string) {
  const asked: string[] = [];
  const result = await DASH_SEED_RECOVERY_ADAPTER.scan(
    { id: "seed-1", label: "Public test phrase", mnemonic: TEST_MNEMONIC, passphrase: "" },
    { ...CONFIG, includeUsedZeroBalance },
    {
      signal: new AbortController().signal,
      sessionSecretGuard: new SecretEgressGuard(),
      networkApi: mockNetwork({
        coreStatus: async () => ({ status: "ok" }),
        coreTip: async () => ({ resultSet: [{ height: 7 }] }),
        coreAddressInfo: async (_network, addresses) => {
          return addresses.map((address) => {
            const balance =
              address !== SHARED ? "0" : asked.includes(address) ? later : "100000000";
            asked.push(address);
            return { address, txCount: address === SHARED ? 2 : 0, balance };
          });
        },
        coreAddressHistory: async (_network, address) => ({
          address,
          txCount: 2,
          balance: "100000000",
          received: "100000000",
          sent: "0",
          firstSeenBlockTimestamp: null,
          lastSeenBlockTimestamp: null,
        }),
      }),
      onProgress: () => {},
      onFinding: () => {},
    },
  );
  return { result, asked };
}

describe("a Dash address that two path families reach", () => {
  it.each([
    [false, "0"],
    [true, "0"],
    [false, "100000000"],
    [true, "100000000"],
  ])(
    "is asked once and counted once, used addresses shown: %s, a later answer of %s",
    async (includeUsed, later) => {
      const { result, asked } = await scan(includeUsed, later);
      expect(asked.filter((address) => address === SHARED)).toHaveLength(1);
      expect(new Set(asked).size).toBe(asked.length);
      const overview = Object.fromEntries(
        result.overview.map(({ label, value }) => [label, value]),
      );
      expect(overview).toMatchObject({ "Total located value": "1 DASH", "Funded resources": "1" });
      // Both families list it with its own path; the tab counts one funded address.
      const listed = result.sections.filter(({ findings }) => findings.length > 0);
      expect(listed.map(({ id }) => id).sort()).toEqual(["core", "legacyCore"]);
      expect(groupSummary(listed)).toEqual({ label: "1 funded · 2 listed", tone: "complete" });
    },
  );

  it("asks for itself when the section it waited for failed", async () => {
    let calls = 0;
    const reads = new DashCoreReads(
      new RecoveryNetworkGateway(
        new SecretEgressGuard(),
        mockNetwork({
          coreAddressInfo: async (_network, addresses) => {
            calls += 1;
            if (calls === 1) throw new Error("Synthetic provider failure.");
            return addresses.map((address) => ({ address, txCount: 0, balance: "0" }));
          },
        }),
      ),
      "mainnet",
      new AbortController().signal,
    );
    const address = "XwBmL8ryJfRwhMKkS57cMcmVXkZ4gBCSCS";
    const [first, second] = await Promise.allSettled([
      reads.states([address], "core.address-info"),
      reads.states([address], "legacyCore.address-info"),
    ]);
    expect(first.status).toBe("rejected");
    expect(second).toMatchObject({ status: "fulfilled", value: [{ balance: 0n }] });
    expect(calls).toBe(2);
  });
});
