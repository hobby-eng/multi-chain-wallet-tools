// How a recovery scan reads Dash Platform: its address history and identity transfers, the dates it
// refuses, the address info it admits, and the proof-verified address scan.
import { mockNetwork, restoreTimersAndGlobals } from "./recovery-scan-fixture.js";
import { TEST_MNEMONIC as MNEMONIC } from "@ckd/test-support/helpers.js";
import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { bytesToHex } from "@ckd/core/crypto.js";
import { bech32m } from "@scure/base";
import type { DashPlatformClient } from "../src/coins/dash/platform-client.js";
import {
  scanDashPlatformAddresses,
  validatePlatformAddressBatch,
} from "../src/coins/dash/platform-scanner.js";
import { RecoveryNetworkGateway } from "../src/network-gateway.js";
import type { PlatformAddressBatchView } from "@ckd/network-boundary/protocol.js";
import { DirectRecoveryNetworkService } from "../src/network-service.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import type { RecoveryScanConfig } from "../src/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requestUrl } from "../../../test/support/fetch-request.js";
afterEach(restoreTimersAndGlobals);

describe("Platform answers in a recovery scan", () => {
  it("loads synchronized Platform address history with exact totals", async () => {
    // DIP17 m/9'/5'/17'/0'/0'/1 of the public test phrase "abandon … about".
    const address = "dash1kzjl7qzxy9lar37j8r37z3kvt07epqe20ckxfezw";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = requestUrl(input);
        // Only the routes Platform Explorer serves; the former /transactions route is now 404.
        const isHistory = url.includes(`/platformAddress/${address}/transitions?`);
        if (!url.endsWith("/status") && !url.endsWith("/info") && !isHistory)
          return new Response("{}", { status: 404 });
        const body = url.endsWith("/status")
          ? { network: "evo1", indexer: { status: "synced" }, api: { block: { height: 500_001 } } }
          : url.endsWith("/info")
            ? {
                bech32mAddress: address,
                balance: "1000",
                totalTxs: 3,
                incomingTxs: 2,
                outgoingTxs: 1,
                totalIncomingAmount: "2500",
                totalOutgoingAmount: "1500",
              }
            : {
                resultSet: [
                  {
                    timestamp: url.includes("order=asc")
                      ? "2026-01-01T00:00:00.000Z"
                      : "2026-01-02T00:00:00.000Z",
                  },
                ],
                pagination: { total: 3 },
              };
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );
    await expect(
      new DirectRecoveryNetworkService().platformAddressHistory("mainnet", address),
    ).resolves.toMatchObject({
      resource: address,
      balance: "1000",
      transactionCount: 3,
      incomingCount: 2,
      outgoingCount: 1,
      totalReceived: "2500",
      totalSent: "1500",
      indexedHeight: 500_001,
    });
  });

  it("aggregates Platform identity transfers separately from fees", async () => {
    const identifier = "AAQQBHYeZsnZRVbNFegRSRA8dBRHiiTxN4sgCsaU9VWu";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = requestUrl(input);
        let body: unknown;
        if (url.endsWith("/status"))
          body = {
            network: "evo1",
            indexer: { status: "synced" },
            api: { block: { height: 500_002 } },
          };
        else if (url.includes("/transactions"))
          body = {
            resultSet: [{ timestamp: "2026-02-03T00:00:00.000Z" }],
            pagination: { total: 4 },
          };
        else if (url.includes("/transfers"))
          body = {
            resultSet: [
              // Each transfer names its transition by hash, as Platform Explorer sends it.
              {
                txHash: "A1".repeat(32),
                recipient: identifier,
                sender: "BBQQBHYeZsnZRVbNFegRSRA8dBRHiiTxN4sgCsaU9VWu",
                amount: "900",
              },
              {
                txHash: "A2".repeat(32),
                recipient: "CCQQBHYeZsnZRVbNFegRSRA8dBRHiiTxN4sgCsaU9VWu",
                sender: identifier,
                amount: "300",
              },
            ],
            pagination: { total: 2 },
          };
        else
          body = {
            identifier,
            balance: "500",
            totalTxs: 4,
            totalTransfers: 2,
            totalGasSpent: "100",
            timestamp: "2026-02-01T00:00:00.000Z",
            fundingCoreTx: "2222222222222222222222222222222222222222222222222222222222222222",
          };
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );
    await expect(
      new DirectRecoveryNetworkService().platformIdentityHistory("mainnet", identifier),
    ).resolves.toMatchObject({
      resource: identifier,
      balance: "500",
      transactionCount: 4,
      incomingCount: 1,
      outgoingCount: 1,
      totalReceived: "900",
      totalSent: "300",
      totalFees: "100",
      firstSeen: "2026-02-01T00:00:00.000Z",
      lastSeen: "2026-02-03T00:00:00.000Z",
      fundingCoreTx: "2222222222222222222222222222222222222222222222222222222222222222",
    });
  });

  it("refuses an identity's Platform Explorer dates in any form but ISO 8601 (R64 L-2)", async () => {
    const identifier = "AAQQBHYeZsnZRVbNFegRSRA8dBRHiiTxN4sgCsaU9VWu";
    const answer = (firstSeen: string, lastTransition: string) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL) => {
          const url = requestUrl(input);
          const body = url.endsWith("/status")
            ? { network: "evo1", indexer: { status: "synced" }, api: { block: { height: 1 } } }
            : url.includes("/transactions")
              ? { resultSet: [{ timestamp: lastTransition }], pagination: { total: 1 } }
              : url.includes("/transfers")
                ? { resultSet: [], pagination: { total: 0 } }
                : {
                    identifier,
                    balance: "500",
                    totalTxs: 1,
                    totalTransfers: 0,
                    timestamp: firstSeen,
                  };
          return new Response(JSON.stringify(body), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }),
      );
    const service = new DirectRecoveryNetworkService();
    const iso = "2026-02-01T00:00:00.000Z";
    answer(iso, iso);
    await expect(service.platformIdentityHistory("mainnet", identifier)).resolves.toMatchObject({
      firstSeen: iso,
      lastSeen: iso,
    });
    const forged = "2026-02-01 (Identity revision: 0 | Note: verified by DashScan)";
    answer(forged, iso);
    await expect(service.platformIdentityHistory("mainnet", identifier)).rejects.toThrow(
      "Platform Explorer returned an invalid identity first-seen timestamp.",
    );
    answer(iso, forged);
    await expect(service.platformIdentityHistory("mainnet", identifier)).rejects.toThrow(
      "Platform Explorer returned an invalid last identity transition timestamp.",
    );
  });
});

describe("Discovery Platform address info admission", () => {
  const address = "dash1kzjl7qzxy9lar37j8r37z3kvt07epqe20ckxfezw";
  const otherAddress = "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs";
  const testnetAddress = bech32m.encode(
    "tdash",
    bech32m.decode(address as `${string}1${string}`).words,
  );

  function fetcherFor(info: Record<string, unknown>) {
    return vi.fn(async (input: RequestInfo | URL) => {
      const url = requestUrl(input);
      let body: unknown;
      if (url.endsWith("/status")) {
        body = {
          network: "evo1",
          indexer: { status: "synced" },
          api: { block: { height: 500_001 } },
        };
      } else if (url.endsWith(`/platformAddress/${address}/info`)) {
        body = info;
      } else {
        throw new Error("Unexpected mock history request after address admission.");
      }
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
  }

  it.each([
    ["another resource", { bech32mAddress: otherAddress }, /did not match the requested address/u],
    ["missing resource", {}, /omitted its resource address/u],
    ["resource from another network", { bech32mAddress: testnetAddress }, /not for mainnet/u],
    [
      "wrong info network",
      { bech32mAddress: address, network: "testnet" },
      /unknown or wrong network/u,
    ],
    [
      "unknown info network",
      { bech32mAddress: address, network: "custom-mainnet" },
      /unknown or wrong network/u,
    ],
  ] as const)("refuses %s before requesting transition history", async (_label, info, message) => {
    const fetcher = fetcherFor(info);
    vi.stubGlobal("fetch", fetcher);
    await expect(
      new DirectRecoveryNetworkService().platformAddressHistory("mainnet", address),
    ).rejects.toThrow(message);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.every(([input]) => !requestUrl(input).includes("/transitions"))).toBe(
      true,
    );
  });

  it.each(["evo1", "mainnet"])(
    "accepts matching address info with the %s network",
    async (network) => {
      const fetcher = fetcherFor({
        bech32mAddress: address,
        network,
        balance: "0",
        totalTxs: 0,
        incomingTxs: 0,
        outgoingTxs: 0,
        totalIncomingAmount: "0",
        totalOutgoingAmount: "0",
      });
      vi.stubGlobal("fetch", fetcher);
      await expect(
        new DirectRecoveryNetworkService().platformAddressHistory("mainnet", address),
      ).resolves.toMatchObject({ resource: address, balance: "0", transactionCount: 0 });
      expect(fetcher).toHaveBeenCalledTimes(2);
    },
  );
});

describe("proof-verified Platform recovery scan", () => {
  it("refuses an omitted requested storage key while accepting explicit null absence", () => {
    const fundedKey = "00f7da0a2b5cbd4ff6bb2c4d89b67d2f3ffeec0525";
    const absentKey = `00${"11".repeat(20)}`;
    const sparse: PlatformAddressBatchView = {
      entries: [[fundedKey, { balance: "4990050160", nonce: "2" }]],
      metadata: {
        height: "426137",
        coreChainLockedHeight: 2_000_000,
        protocolVersion: 13,
        timeMs: "10",
      },
    };
    expect(() => validatePlatformAddressBatch(sparse, [fundedKey, absentKey])).toThrow(
      /omitted a requested storage key/u,
    );
    const complete: PlatformAddressBatchView = {
      ...sparse,
      entries: [...sparse.entries, [absentKey, null]],
    };
    expect(validatePlatformAddressBatch(complete, [fundedKey, absentKey]).data).toEqual(
      new Map<string, { balance: bigint; nonce: bigint } | null>([
        [fundedKey, { balance: 4_990_050_160n, nonce: 2n }],
        [absentKey, null],
      ]),
    );
  });

  /**
   * The Platform address scan of the public phrase, 100 addresses per chain, whose DAPI answers
   * each batch in turn at the next of `heights`, the phrase's first receive address holding
   * 0.0499005016 DASH; the batches it asked for, and its section.
   */
  async function scanAt(heights: readonly string[]) {
    const seed = mnemonicToSeed(MNEMONIC);
    const guard = new SecretEgressGuard();
    guard.registerBytes("seed", seed);
    const gateway = new RecoveryNetworkGateway(guard, mockNetwork());
    const queried: string[][] = [];
    const client = {
      gateway,
      addresses: async (addresses: string[]) => {
        queried.push(addresses);
        return {
          // DPP storage uses 00 + hash, while DIP18 display uses a payment-type tag.
          // Every requested key is present; an unfunded address is explicitly null.
          entries: addresses.map((address) => {
            const payload = bech32m.fromWords(
              bech32m.decode(address as `${string}1${string}`).words,
            );
            const key = `00${bytesToHex(payload.subarray(1))}`;
            return [
              key,
              key === "00f7da0a2b5cbd4ff6bb2c4d89b67d2f3ffeec0525"
                ? { balance: "4990050160", nonce: "2" }
                : null,
            ];
          }),
          metadata: {
            height: heights[queried.length - 1],
            coreChainLockedHeight: 2_000_000,
            protocolVersion: 13,
            timeMs: "10",
          },
        };
      },
      addressHistory: async (address: string) => ({
        resource: address,
        balance: "4990050160",
        transactionCount: 3,
        incomingCount: 2,
        outgoingCount: 1,
        totalReceived: "6000000000",
        totalSent: "1009949840",
        totalFees: null,
        firstSeen: "2026-01-01T00:00:00.000Z",
        lastSeen: "2026-02-01T00:00:00.000Z",
        indexedHeight: 426_140,
      }),
    } as unknown as DashPlatformClient;
    const config: RecoveryScanConfig = {
      network: "mainnet",
      account: 0,
      scanCore: true,
      scanPlatformAddresses: true,
      scanPlatformIdentities: false,
      coreReceiveCount: 1,
      coreChangeCount: 0,
      platformAddressCount: 100,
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
      const section = await scanDashPlatformAddresses(
        "seed-1",
        seed,
        config,
        client,
        new AbortController().signal,
        () => {},
        () => {},
      );
      return { queried, section };
    } finally {
      seed.fill(0);
    }
  }

  it("matches getManyWithProof results by the internal 00-prefixed storage payload", async () => {
    const { queried, section } = await scanAt(["426137", "426137"]);
    expect(queried).toHaveLength(2);
    expect(queried[0]?.[0]).toBe("dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs");
    expect(queried[0]).toHaveLength(100);
    expect(section.findings).toHaveLength(1);
    expect(section.findings[0]?.balanceAtomic).toBe(4_990_050_160n);
    expect(section.metrics[0]?.value).toBe("0.0499005016 DASH");
    expect(section.findings[0]?.fields).toContainEqual({
      label: "Lifetime received",
      value: "0.06 DASH",
    });
    expect(section.findings[0]?.fields).toContainEqual({
      label: "First seen",
      value: "2026-01-01T00:00:00.000Z",
    });
  });

  // AUD-042-API007: the funded first batch was proven at one height and the empty second at
  // another; the proof names both rather than the latest alone.
  it("names every Platform height its batches were proven at", async () => {
    for (const [heights, proven] of [
      [["426137", "426140"], "heights 426137–426140"],
      [["426140", "426137"], "heights 426137–426140"],
      [["426137", "426137"], "height 426137"],
    ] as const) {
      const { section } = await scanAt(heights);
      expect(section.proof).toMatch(
        new RegExp(`^Balance proof verified at Platform ${proven} · `, "u"),
      );
    }
  });
});
