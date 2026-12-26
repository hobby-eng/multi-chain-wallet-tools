// What a scan keeps when it stops between two batches, by Cancel or by a provider's failure: the
// rows, the balance and the count of what it had checked stay in the report and in each export,
// marked as a part, and no total rests on them (AUD-047-API001). Synthetic provider answers for the
// public test phrase "abandon … about" only.
import { coreReads, mockNetwork, restoreTimersAndGlobals } from "./recovery-scan-fixture.js";
import { afterEach, describe, expect, it } from "vitest";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import type { RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";
import { TEST_MNEMONIC } from "@ckd/test-support/helpers.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { BITCOIN_SEED_RECOVERY_ADAPTER } from "../src/coins/bitcoin/seed.js";
import { scanDashCore } from "../src/coins/dash/core-scanner.js";
import { DASH_SEED_RECOVERY_ADAPTER } from "../src/coins/dash/seed.js";
import { createRecoveryExport } from "../src/export.js";
import { RecoveryNetworkGateway } from "../src/network-gateway.js";
import type { RecoveryScanConfig, RecoverySection, RecoveryWalletResult } from "../src/types.js";
import { INCOMPLETE_TOTAL } from "../src/wallet-result.js";

afterEach(restoreTimersAndGlobals);

const CONFIG = {
  network: "mainnet",
  account: 0,
  scanCore: true,
  coreReceiveCount: 101,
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
  scanPlatformIdentities: false,
  scanShieldedPool: false,
  includeUsedZeroBalance: false,
} as RecoveryScanConfig;

const seed = () => ({
  id: "seed-1",
  label: "Public test phrase",
  mnemonic: TEST_MNEMONIC,
  passphrase: "",
});

type Stop = "cancel" | "failure";

/**
 * A network whose first Core address holds 1 DASH, asked 100 addresses at a time; batch `stopAt`
 * (from 1), or the history of the funded address for "history", ends as `how` says.
 */
function dashNetwork(stopAt: number | "history" | undefined, how: Stop) {
  const controller = new AbortController();
  const end = (): never => {
    if (how === "failure") throw new Error("Synthetic provider failure.");
    controller.abort();
    throw new DOMException("Recovery network operation cancelled.", "AbortError");
  };
  let batches = 0;
  let funded: string | undefined;
  const networkApi: RecoveryNetworkApi = mockNetwork({
    coreStatus: async () => ({ status: "ok" }),
    coreTip: async () => ({ resultSet: [{ height: 7 }] }),
    coreAddressInfo: async (_network, addresses) => {
      batches += 1;
      if (batches === stopAt) end();
      funded ??= addresses[0];
      return addresses.map((address) => ({
        address,
        txCount: address === funded ? 1 : 0,
        balance: address === funded ? "100000000" : "0",
      }));
    },
    coreAddressHistory: async (_network, address) => {
      if (stopAt === "history") end();
      return {
        address,
        txCount: 1,
        balance: "100000000",
        received: "100000000",
        sent: "0",
        firstSeenBlockTimestamp: null,
        lastSeenBlockTimestamp: null,
      };
    },
  });
  return { networkApi, signal: controller.signal, batches: () => batches };
}

async function scanDash(stopAt: number | "history" | undefined, how: Stop) {
  const { networkApi, signal, batches } = dashNetwork(stopAt, how);
  const result = await DASH_SEED_RECOVERY_ADAPTER.scan(seed(), CONFIG, {
    signal,
    networkApi,
    sessionSecretGuard: new SecretEgressGuard(),
    onProgress: () => {},
    onFinding: () => {},
  });
  return { result, core: section(result), batches: batches() };
}

function section(result: RecoveryWalletResult): RecoverySection {
  const found = result.sections.find(({ id }) => id === "core");
  if (found === undefined) throw new Error("The report has no Core section.");
  return found;
}

const total = (result: RecoveryWalletResult) =>
  result.overview.find(({ label }) => label === "Total located value")?.value;

describe("a Dash Core scan of 101 addresses that stops", () => {
  it.each(["cancel", "failure"] as const)(
    "keeps the 100 addresses of its first batch after a %s in the second",
    async (how) => {
      const { result, core } = await scanDash(2, how);
      expect(core).toMatchObject({
        state: how === "cancel" ? "partial" : "failed",
        balanceAvailable: false,
        scanned: 100,
        findings: [{ balanceAtomic: 100_000_000n }],
      });
      expect(core.metrics[0]).toEqual({
        label: "Status",
        value: how === "cancel" ? "Cancelled" : "Stopped",
        tone: "warning",
      });
      expect(core.metrics).toContainEqual({
        label: "Spendable balance",
        value: "1 DASH · observed so far",
        tone: "positive",
      });
      expect(core.warning).toMatch(
        how === "cancel" ? /^This query was cancelled\. Only/u : /^Synthetic provider failure\./u,
      );
      expect(total(result)).toBe(INCOMPLETE_TOTAL);
      // The exports carry the same row, count and state.
      expect(JSON.parse(createRecoveryExport([result], "json").text)).toMatchObject({
        results: [
          {
            sections: expect.arrayContaining([
              expect.objectContaining({
                id: "core",
                scanned: "100",
                balanceAvailable: false,
                findings: [expect.objectContaining({ balanceAtomic: "100000000" })],
              }),
            ]),
          },
        ],
      });
      expect(createRecoveryExport([result], "csv").text).toContain(core.findings[0]!.title);
    },
  );

  it("reports nothing checked when it stops before the first answer", async () => {
    const { core } = await scanDash(1, "cancel");
    expect(core).toMatchObject({ state: "partial", scanned: 0, findings: [] });
  });

  it("keeps the balance of an address whose history Cancel stopped", async () => {
    const { core } = await scanDash("history", "cancel");
    // The second batch was never asked: the history belonged to the first.
    expect(core).toMatchObject({
      state: "partial",
      scanned: 100,
      findings: [{ balanceAtomic: 100_000_000n }],
    });
    expect(core.findings[0]?.history).toBeUndefined();
  });

  it("stays complete, with its total, when nothing stops it", async () => {
    const { result, core, batches } = await scanDash(undefined, "cancel");
    expect(batches).toBe(2);
    expect(core).toMatchObject({ state: "complete", scanned: 101 });
    expect(total(result)).toBe("1 DASH");
  });

  it("names the branches it derives, and no other", async () => {
    const describe = async (settings: Partial<RecoveryScanConfig>) => {
      const { networkApi } = dashNetwork(undefined, "cancel");
      const bytes = mnemonicToSeed(TEST_MNEMONIC);
      try {
        const { description } = await scanDashCore(
          "seed-1",
          bytes,
          { ...CONFIG, coreReceiveCount: 1, coreChangeCount: 1, ...settings },
          coreReads(new RecoveryNetworkGateway(new SecretEgressGuard(), networkApi), "mainnet"),
          new AbortController().signal,
          () => {},
          () => {},
        );
        return description.slice(0, description.indexOf(". "));
      } finally {
        bytes.fill(0);
      }
    };
    const custom = {
      scanCustomPath: true,
      customPathTemplate: "m/44'/5'/7'/0/{index}",
      customPathFormat: "p2pkh",
      customPathCount: 1,
    };
    expect(await describe({})).toBe("Scans the BIP44 receive and change branches");
    expect(await describe({ coreChangeCount: 0 })).toBe("Scans the BIP44 receive branch");
    expect(await describe({ coreReceiveCount: 0 })).toBe("Scans the BIP44 change branch");
    expect(await describe({ scanCore: false, ...custom })).toBe(
      "Scans the selected custom P2PKH path",
    );
    expect(await describe(custom)).toBe(
      "Scans the BIP44 receive and change branches and the selected custom P2PKH path",
    );
  });
});

describe("a Bitcoin seed scan that stops", () => {
  it.each(["cancel", "failure"] as const)("keeps what it found before a %s", async (how) => {
    const controller = new AbortController();
    let asked = 0;
    let funded: string | undefined;
    const result = await BITCOIN_SEED_RECOVERY_ADAPTER.scan(
      seed(),
      { ...CONFIG, coreReceiveCount: 1 },
      {
        signal: controller.signal,
        networkApi: mockNetwork({
          utxoAddresses: async (_network, addresses) => {
            asked += 1;
            if (asked === 2) {
              if (how === "failure") throw new Error("Synthetic provider failure.");
              controller.abort();
              throw new DOMException("Cancelled", "AbortError");
            }
            funded ??= addresses[0];
            return addresses.map((address) => ({
              address,
              balance: address === funded ? "5000" : "0",
              transactionCount: address === funded ? 1 : 0,
            }));
          },
        }),
        onProgress: () => {},
        onFinding: () => {},
      },
    );
    expect(section(result)).toMatchObject({
      state: how === "cancel" ? "partial" : "failed",
      balanceAvailable: false,
      scanned: 1,
      findings: [{ title: funded, balanceAtomic: 5000n }],
    });
    expect(total(result)).toBe(INCOMPLETE_TOTAL);
  });

  it("still fails as a whole before its first answer", async () => {
    await expect(
      BITCOIN_SEED_RECOVERY_ADAPTER.scan(seed(), CONFIG, {
        signal: new AbortController().signal,
        networkApi: mockNetwork(),
        onProgress: () => {},
        onFinding: () => {},
      }),
    ).rejects.toThrow("Unexpected mock network operation.");
  });
});
