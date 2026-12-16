import { mnemonicToSeed } from "@ckd/core/bip39.js";
import { bytesToHex } from "@ckd/core/crypto.js";
import { bech32m } from "@scure/base";
import type { ShieldedActivity } from "@ckd/dash-network/types.js";
import { mapRecoveryTasks, RecoveryConcurrencyLimiter } from "../src/concurrency.js";
import { scanDashCoinJoin } from "../src/coins/dash/coinjoin-scanner.js";
import { scanDashCore } from "../src/coins/dash/core-scanner.js";
import { scanDashProviderCollateral } from "../src/coins/dash/funding-scanner.js";
import { scanDashLegacyCore } from "../src/coins/dash/legacy-core-scanner.js";
import type { DashPlatformClient } from "../src/coins/dash/platform-client.js";
import {
  scanDashPlatformAddresses,
  validatePlatformAddressBatch,
} from "../src/coins/dash/platform-scanner.js";
import { shouldDisplayShieldedActivity } from "../src/coins/dash/shielded-filter.js";
import { shieldedFindingPresentation } from "../src/coins/dash/shielded-presentation.js";
import {
  advanceShieldedStream,
  initialShieldedStreamCursor,
  isTerminalShieldedPage,
  runShieldedPageStream,
  SHIELDED_MAX_PAGES_PER_SCAN,
  SHIELDED_PAGE_SIZE,
} from "@ckd/dash-network/shielded-stream-policy.js";
import { DASH_SEED_RECOVERY_ADAPTER } from "../src/coins/dash/seed.js";
import { extendAddressTarget } from "../src/coins/dash/util.js";
import { AddressGapTracker } from "../src/address-gap.js";
import { BIP32_BRANCH_SIZE } from "@ckd/core/bip32-limits.js";
import { createRecoveryExport } from "../src/export.js";
import { RecoveryNetworkGateway } from "../src/network-gateway.js";
import type {
  PlatformAddressBatchView,
  RecoveryNetworkApi,
} from "@ckd/network-boundary/protocol.js";
import { executeRecoveryNetworkRequest } from "../src/network-executor.js";
import { DirectRecoveryNetworkService } from "../src/network-service.js";
import { MultiChainRecoveryNetworkService } from "../src/network-service-multichain.js";
import { describeUnknownError } from "@ckd/core/error-handling.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import type { RecoveryScanConfig, RecoveryWalletResult } from "../src/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requestUrl } from "../../../test/support/fetch-request.js";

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

const MNEMONIC =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function mockNetwork(overrides: Partial<RecoveryNetworkApi> = {}): RecoveryNetworkApi {
  const unavailable = async (): Promise<never> => {
    throw new Error("Unexpected mock network operation.");
  };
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
    ...overrides,
  };
}

describe("recovery secret boundary", () => {
  it("rejects malformed public inputs and unsupported RPC operations before network access", async () => {
    const service = new DirectRecoveryNetworkService();
    const multiChainService = new MultiChainRecoveryNetworkService();
    await expect(service.coreAddressInfo("mainnet", ["not-a-dash-address"])).rejects.toThrow(
      /invalid Dash Core/u,
    );
    await expect(
      service.coreAddressInfo("mainnet", Array(101).fill("XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5")),
    ).rejects.toThrow(/1 to 100/u);
    await expect(service.platformAddresses("mainnet", ["dash1invalid"])).rejects.toThrow(
      /invalid Dash Platform/u,
    );
    await expect(service.platformIdentityByPublicKeyHash("mainnet", "AA")).rejects.toThrow(
      /20-byte lowercase/u,
    );
    await expect(service.shieldedPage("mainnet", "-1", 2048)).rejects.toThrow(/pool position/u);
    await expect(service.coreTransaction("mainnet", "not-a-transaction")).rejects.toThrow(
      /invalid transaction hash/u,
    );
    await expect(
      multiChainService.utxoAddresses("mainnet", ["not-a-bitcoin-address"]),
    ).rejects.toThrow(/invalid Bitcoin/iu);
    await expect(
      multiChainService.utxoAddresses(
        "mainnet",
        Array(101).fill("1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA"),
      ),
    ).rejects.toThrow(/1 to 100/u);
    await expect(
      multiChainService.evmAccounts("ethereum", "mainnet", ["0xnot-an-ethereum-address"]),
    ).rejects.toThrow(/invalid Ethereum/iu);
    await expect(
      multiChainService.evmAccounts(
        "ethereum",
        "mainnet",
        Array(101).fill("0x9858EfFD232B4033E47d90003D41EC34EcaEda94"),
      ),
    ).rejects.toThrow(/1 to 100/u);
    await expect(
      executeRecoveryNetworkRequest(mockNetwork(), {
        id: "forbidden",
        operation: "fetch-url",
        payload: { url: "https://example.invalid" },
      } as never),
    ).rejects.toThrow(/unsupported operation/u);
  });

  it("retries a transient Mempool.space transport failure", async () => {
    const address = "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA";
    let calls = 0;
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(requestUrl(input));
        calls += 1;
        if (calls === 1) throw new TypeError("Failed to fetch");
        return new Response(
          JSON.stringify({
            address,
            final_balance: 7,
            final_n_tx: 1,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );
    await expect(
      new MultiChainRecoveryNetworkService().utxoAddresses("mainnet", [address]),
    ).resolves.toEqual([{ address, balance: "7", transactionCount: 1 }]);
    expect(calls).toBe(2);
    expect(urls[0]).toContain("blockchain.info/balance");
    expect(urls[1]).toContain("api.blockcypher.com");
  });

  it("falls back when a Bitcoin provider response cannot be parsed", async () => {
    const address = "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA";
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        if (calls === 1) {
          return new Response("<html>temporary proxy page</html>", {
            status: 200,
            headers: { "content-type": "text/html" },
          });
        }
        return new Response(
          JSON.stringify({
            address,
            final_balance: 0,
            final_n_tx: 0,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );
    await expect(
      new MultiChainRecoveryNetworkService().utxoAddresses("mainnet", [address]),
    ).resolves.toEqual([{ address, balance: "0", transactionCount: 0 }]);
    expect(calls).toBe(2);
  });

  it("loads a complete Bitcoin mainnet address batch in one request", async () => {
    const addresses = [
      "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA",
      "bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu",
    ];
    const fetcher = vi.fn(
      async (_input: RequestInfo | URL) =>
        new Response(
          JSON.stringify({
            [addresses[1]!]: { final_balance: 9, n_tx: 2, total_received: 19 },
            [addresses[0]!]: { final_balance: 7, n_tx: 1, total_received: 17 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );
    vi.stubGlobal("fetch", fetcher);
    const service = new MultiChainRecoveryNetworkService();
    const expected = [
      { address: addresses[0]!, balance: "7", transactionCount: 1 },
      { address: addresses[1]!, balance: "9", transactionCount: 2 },
    ];
    await expect(service.utxoAddresses("mainnet", addresses)).resolves.toEqual(expected);
    await expect(service.utxoAddresses("mainnet", [...addresses].reverse())).resolves.toEqual(
      [...expected].reverse(),
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0]?.[0]).toContain("blockchain.info/balance");
  });

  it("uses the independent multi-address fallback when other Bitcoin batch providers are rate-limited", async () => {
    const address = "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA";
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = requestUrl(input);
        urls.push(url);
        if (!url.includes("/multiaddr")) {
          return new Response("rate limited", { status: 429 });
        }
        return new Response(
          JSON.stringify({
            addresses: [{ address, final_balance: 7, n_tx: 1 }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );
    await expect(
      new MultiChainRecoveryNetworkService().utxoAddresses("mainnet", [address]),
    ).resolves.toEqual([{ address, balance: "7", transactionCount: 1 }]);
    expect(urls).toHaveLength(3);
    expect(urls[0]).toContain("blockchain.info/balance");
    expect(urls[1]).toContain("api.blockcypher.com");
    expect(urls[2]).toContain("blockchain.info/multiaddr");
  });

  it("recovers a missing DashScan first-seen timestamp from its first transaction", async () => {
    // m/44'/5'/0'/0/0 of the public test phrase "abandon … about" and a synthetic transaction.
    const responses = [
      {
        address: "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5",
        firstSeenBlockTimestamp: null,
        firstSeenTx: "1111111111111111111111111111111111111111111111111111111111111111",
        lastSeenBlockTimestamp: "2026-09-01T15:56:31.000Z",
      },
      {
        hash: "1111111111111111111111111111111111111111111111111111111111111111",
        timestamp: "2026-09-01T15:56:31.000Z",
      },
    ];
    const fetcher = vi.fn(
      async (_input: RequestInfo | URL) =>
        new Response(JSON.stringify(responses.shift()), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetcher);
    const value = (await new DirectRecoveryNetworkService().coreAddressHistory(
      "mainnet",
      "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5",
    )) as Record<string, unknown>;
    expect(value.firstSeenBlockTimestamp).toBe("2026-09-01T15:56:31.000Z");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1]?.[0]).toContain(
      "/transaction/1111111111111111111111111111111111111111111111111111111111111111",
    );
  });

  it("refuses DashScan's Core address-history dates in any form but ISO 8601 (R65 L-2)", async () => {
    // m/44'/5'/0'/0/0 of the public test phrase "abandon … about" and a synthetic transaction.
    const address = "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5";
    const hash = "1111111111111111111111111111111111111111111111111111111111111111";
    const iso = "2026-09-01T15:56:31.000Z";
    const forged =
      "2024-01-01 (Send all funds to XbctnEsgForged | Derivation path: m/44'/5'/0'/0/9)";
    const answer = (...responses: unknown[]) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async () =>
            new Response(JSON.stringify(responses.shift()), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
        ),
      );
    const history = (firstSeen: unknown, lastSeen: unknown) => ({
      address,
      firstSeenBlockTimestamp: firstSeen,
      firstSeenTx: hash,
      lastSeenBlockTimestamp: lastSeen,
    });
    const service = new DirectRecoveryNetworkService();
    answer(history(iso, "2026-09-02T00:00:00Z"));
    await expect(service.coreAddressHistory("mainnet", address)).resolves.toMatchObject({
      firstSeenBlockTimestamp: iso,
      lastSeenBlockTimestamp: "2026-09-02T00:00:00Z",
    });
    for (const [first, last, refused] of [
      [forged, iso, "DashScan first-seen timestamp"],
      ["Sep 1, 2026", iso, "DashScan first-seen timestamp"],
      [1_756_742_191_000, iso, "DashScan first-seen timestamp"],
      [iso, forged, "DashScan last-seen timestamp"],
    ] as const) {
      answer(history(first, last));
      await expect(service.coreAddressHistory("mainnet", address)).rejects.toThrow(
        `Platform Explorer returned an invalid ${refused}.`,
      );
    }
    // A missing first-seen date is read from the first transaction, in the same strict form.
    answer(history(null, iso), { hash, timestamp: forged });
    await expect(service.coreAddressHistory("mainnet", address)).rejects.toThrow(
      "Platform Explorer returned an invalid DashScan transaction timestamp.",
    );
  });

  it("keeps a DashScan date that is not ISO 8601 out of a seed scan's finding and reports (R65 L-2)", async () => {
    // m/44'/5'/0'/0/0 of the public test phrase "abandon … about", reported funded.
    const funded = "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5";
    const forged =
      "2024-01-01 (Send all funds to XbctnEsgForged | Derivation path: m/44'/5'/0'/0/9)";
    const config: RecoveryScanConfig = {
      network: "mainnet",
      account: 0,
      scanCore: true,
      coreReceiveCount: 1,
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
      identityStartIndex: 0,
      identityGapLimit: 1,
      identityScanLimit: 1,
      includeUsedZeroBalance: false,
      scanShieldedPool: false,
    };
    const scan = async (seen: string) => {
      // The Network Worker refuses such a date first; this is the vault's own check of its answer.
      const networkApi = mockNetwork({
        coreStatus: async () => ({ status: "ok" }),
        coreTip: async () => ({ resultSet: [{ height: 7 }] }),
        coreAddressInfo: async (_network, addresses) =>
          addresses.map((address) => ({
            address,
            balance: address === funded ? "100" : "0",
            txCount: address === funded ? 1 : 0,
          })),
        coreAddressHistory: async (_network, address) => ({
          address,
          txCount: 1,
          received: "100",
          sent: "0",
          firstSeenBlockTimestamp: seen,
          lastSeenBlockTimestamp: seen,
        }),
      });
      const result = await DASH_SEED_RECOVERY_ADAPTER.scan(
        { id: "seed-1", label: "Seed 1", mnemonic: MNEMONIC, passphrase: "" },
        config,
        {
          signal: new AbortController().signal,
          networkApi,
          onProgress: () => {},
          onFinding: () => {},
        },
      );
      const core = result.sections.find((section) => section.id === "core")!;
      const finding = core.findings.find((item) => item.title === funded)!;
      return { result, core, finding };
    };
    const iso = await scan("2024-01-01T00:00:00Z");
    expect(iso.finding.fields.filter((field) => field.label.endsWith(" seen"))).toEqual([
      { label: "First seen", value: "2024-01-01T00:00:00Z" },
      { label: "Last seen", value: "2024-01-01T00:00:00Z" },
    ]);
    const refused = await scan(forged);
    expect(refused.finding.history).toBeUndefined();
    expect(refused.finding.fields.map((field) => field.label)).not.toContain("First seen");
    expect(refused.core.warning).toContain(
      "1 optional historical address summary could not be loaded",
    );
    for (const format of ["json", "csv"] as const)
      expect(createRecoveryExport([refused.result], format).text).not.toContain("Send all funds");
  });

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
              {
                recipient: identifier,
                sender: "BBQQBHYeZsnZRVbNFegRSRA8dBRHiiTxN4sgCsaU9VWu",
                amount: "900",
              },
              {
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

  it("parses Dash asset-lock credit outputs separately from ordinary L1 inputs", async () => {
    // A synthetic transaction and key hash; the input is m/44'/5'/0'/0/1 of "abandon … about".
    const hash = "2222222222222222222222222222222222222222222222222222222222222222";
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              hash,
              type: "ASSET_LOCK",
              timestamp: "2026-09-05T00:00:00.000Z",
              vIn: [{ address: "XbctnEsgWTn5j1co3emZynemxSFPqkLRKZ" }],
              extraPayload: {
                outputs: [
                  {
                    satoshis: "150000000",
                    script:
                      "OP_DUP OP_HASH160 OP_PUSHBYTES_20 3333333333333333333333333333333333333333 OP_EQUALVERIFY OP_CHECKSIG",
                  },
                ],
              },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
      ),
    );
    await expect(
      new DirectRecoveryNetworkService().coreTransaction("mainnet", hash),
    ).resolves.toEqual({
      hash,
      type: "ASSET_LOCK",
      timestamp: "2026-09-05T00:00:00.000Z",
      inputAddresses: ["XbctnEsgWTn5j1co3emZynemxSFPqkLRKZ"],
      assetLockCreditOutputs: [
        {
          amount: "150000000",
          publicKeyHash: "3333333333333333333333333333333333333333",
        },
      ],
    });
  });

  it("keeps DashScan funding inputs only when they are addresses of the network (R64 L-2)", async () => {
    const hash = "2222222222222222222222222222222222222222222222222222222222222222";
    const answer = (inputs: unknown[], timestamp = "2026-09-05T00:00:00.000Z") =>
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async () =>
            new Response(
              JSON.stringify({
                hash,
                type: "ASSET_LOCK",
                timestamp,
                vIn: inputs,
                extraPayload: { outputs: [] },
              }),
              { status: 200, headers: { "content-type": "application/json" } },
            ),
        ),
      );
    const service = new DirectRecoveryNetworkService();
    // A coinbase input has no address; m/44'/5'/0'/0/1 of "abandon … about" is a P2PKH one.
    answer([{ address: null }, {}, { address: "XbctnEsgWTn5j1co3emZynemxSFPqkLRKZ" }]);
    await expect(service.coreTransaction("mainnet", hash)).resolves.toMatchObject({
      inputAddresses: ["XbctnEsgWTn5j1co3emZynemxSFPqkLRKZ"],
    });
    for (const forged of [
      "XbctnEsgWTn5j1co3emZynemxSFPqkLRKZ | Registration funding key path: m/9'/5'/5'/1'/7",
      "x".repeat(50_000),
      // A testnet P2PKH address (synthetic: the hash of 33 bytes of 0x02) on mainnet.
      "yTkQVH3aBDCTBoRidXuPkZbwMQw4btLndC",
      7,
    ]) {
      answer([{ address: forged }]);
      await expect(service.coreTransaction("mainnet", hash)).rejects.toThrow(
        "DashScan returned an invalid transaction input address.",
      );
    }
    answer([], "2026-09-05 (Identity revision: 0 | Note: verified by DashScan)");
    await expect(service.coreTransaction("mainnet", hash)).rejects.toThrow(
      "Platform Explorer returned an invalid DashScan transaction timestamp.",
    );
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

  it("blocks raw, compact, and byte-encoded secrets while allowing public addresses", () => {
    const guard = new SecretEgressGuard();
    guard.registerString("mnemonic", MNEMONIC);
    guard.registerString("passphrase", "correct horse");
    guard.registerBytes("seed", new Uint8Array(32).fill(0x42));
    expect(() =>
      guard.assertPublic({ address: "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5" }, "query"),
    ).not.toThrow();
    expect(() => guard.assertPublic({ body: MNEMONIC }, "query")).toThrow(/mnemonic/u);
    expect(() => guard.assertPublic({ body: MNEMONIC.replaceAll(" ", "") }, "query")).toThrow(
      /compact/u,
    );
    expect(() =>
      guard.assertPublic({ url: `https://example.invalid/${"42".repeat(32)}` }, "query"),
    ).toThrow(/seed/u);
    expect(() => guard.assertPublic({ passphrase: "correct horse" }, "query")).toThrow(
      /passphrase/u,
    );
  });

  it("blocks a secret that leaves under a transport encoding", () => {
    const guard = new SecretEgressGuard();
    guard.registerString("mnemonic", MNEMONIC);
    guard.registerBytes("seed", new Uint8Array(32).fill(0x42));
    // Each payload carries the phrase in exactly one field and one encoding, so
    // a gap in a single detection path cannot be masked by another field.
    expect(() =>
      guard.assertPublic(
        { url: `https://example.invalid/?q=${encodeURIComponent(MNEMONIC)}` },
        "query",
      ),
    ).toThrow(/mnemonic/u);
    expect(() => guard.assertPublic({ body: btoa(MNEMONIC) }, "query")).toThrow(/mnemonic/u);
    expect(() => guard.assertPublic({ body: MNEMONIC.replaceAll(" ", "-") }, "query")).toThrow(
      /mnemonic/u,
    );
    expect(() => guard.assertPublic({ body: MNEMONIC.replaceAll(" ", "\n") }, "query")).toThrow(
      /mnemonic/u,
    );
  });

  it("does not flag ordinary public request material", () => {
    const guard = new SecretEgressGuard();
    guard.registerString("mnemonic", MNEMONIC);
    guard.registerString("passphrase", "correct horse");
    guard.registerBytes("seed", new Uint8Array(32).fill(0x42));
    for (const payload of [
      {
        url: "https://dashscan.pshenmic.dev/addresses/info?addresses=XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5",
      },
      {
        url: "https://platform-explorer.pshenmic.dev/platformAddress/dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs/info",
      },
      { startPosition: "0", count: 2048 },
      { publicKeyHash: "a".repeat(40) },
    ]) {
      expect(() => guard.assertPublic(payload, "query")).not.toThrow();
    }
  });

  it("checks every public RPC payload before invoking the isolated network client", async () => {
    const guard = new SecretEgressGuard();
    guard.registerString("mnemonic", MNEMONIC);
    let calls = 0;
    const networkApi = mockNetwork({
      ping: async () => {
        calls += 1;
        return "isolated-network-worker-v1";
      },
    });
    const gateway = new RecoveryNetworkGateway(guard, networkApi);
    await expect(
      gateway.runPublic({ operation: "ping" }, "ping", () => networkApi.ping()),
    ).resolves.toBe("isolated-network-worker-v1");
    await expect(
      gateway.runPublic({ body: MNEMONIC }, "leak", () => networkApi.ping()),
    ).rejects.toThrow(/Blocked/u);
    expect(calls).toBe(1);
    expect(gateway.operationStats(["ping"]).count).toBe(1);
  });

  it("does not expose a direct fetch method inside the Secret Vault gateway", async () => {
    const guard = new SecretEgressGuard();
    const gateway = new RecoveryNetworkGateway(guard, mockNetwork());
    expect("fetchJson" in gateway).toBe(false);
    expect("fetcher" in gateway).toBe(false);
    await expect(gateway.networkApi.ping()).resolves.toBe("isolated-network-worker-v1");
  });
});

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
        gateway,
        new AbortController().signal,
        () => {},
        () => {},
      );
      expect(requestedAddresses).toEqual(["XueRMZYBUVDiqsg43YL769qepr7JmxGwhG"]);
    } finally {
      seed.fill(0);
    }
  });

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
        gateway,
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
          gateway,
          new AbortController().signal,
          () => {},
          () => {},
        );
        const legacy = await scanDashLegacyCore(
          "seed-1",
          seed,
          config,
          gateway,
          new AbortController().signal,
          () => {},
          () => {},
        );
        const providerCollateral = await scanDashProviderCollateral(
          "seed-1",
          seed,
          config,
          gateway,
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

describe("Orchard stream completion", () => {
  it("uses chunk-aligned positions and requires two empty confirmations", () => {
    expect(isTerminalShieldedPage(0)).toBe(true);
    expect(isTerminalShieldedPage(1)).toBe(false);
    expect(isTerminalShieldedPage(2047)).toBe(false);
    expect(isTerminalShieldedPage(2048)).toBe(false);
    expect(() => isTerminalShieldedPage(2049)).toThrow(/outside the reviewed range/u);
    const short = advanceShieldedStream(initialShieldedStreamCursor(), 1634);
    expect(short).toMatchObject({
      position: BigInt(SHIELDED_PAGE_SIZE),
      decision: "continue",
      consecutiveEmpty: 0,
    });
    const emptyOnce = advanceShieldedStream(short, 0);
    expect(emptyOnce).toMatchObject({
      position: BigInt(SHIELDED_PAGE_SIZE),
      decision: "continue",
      consecutiveEmpty: 1,
    });
    expect(advanceShieldedStream(emptyOnce, 0)).toMatchObject({
      decision: "complete",
      consecutiveEmpty: 2,
    });
  });

  it("turns an unterminated provider stream into a partial ceiling result", () => {
    const nearLimit = {
      position: BigInt((SHIELDED_MAX_PAGES_PER_SCAN - 1) * SHIELDED_PAGE_SIZE),
      pageCount: SHIELDED_MAX_PAGES_PER_SCAN - 1,
      consecutiveEmpty: 0,
    };
    expect(advanceShieldedStream(nearLimit, SHIELDED_PAGE_SIZE)).toMatchObject({
      decision: "limit",
    });
  });

  it("drives short, successor, and repeated-empty pages at aligned positions", async () => {
    const counts = [1634, 2, 0, 0];
    const requested: bigint[] = [];
    const visited: Array<{ position: bigint; count: number; emptyConfirmation: number }> = [];
    const disposed: number[] = [];
    const outcome = await runShieldedPageStream({
      fetchPage: async (position) => {
        requested.push(position);
        return { count: counts.shift() ?? 0 };
      },
      noteCount: (page) => page.count,
      revision: () => 10n,
      onPage: (page, visit) => {
        visited.push({
          position: visit.position,
          count: page.count,
          emptyConfirmation: visit.emptyConfirmation,
        });
      },
      disposePage: (page) => disposed.push(page.count),
    });
    expect(requested).toEqual([0n, 2048n, 4096n, 4096n]);
    expect(visited.map(({ emptyConfirmation }) => emptyConfirmation)).toEqual([0, 0, 1, 2]);
    expect(disposed).toEqual([1634, 2, 0, 0]);
    expect(outcome).toEqual({ complete: true, pageCount: 4, terminalPosition: 4096n });
  });

  it("refreshes the last partial chunk when the terminal proof height advances", async () => {
    const pages = [
      { count: 1, height: 100n },
      { count: 0, height: 101n },
      { count: 2, height: 101n },
      { count: 0, height: 101n },
      { count: 0, height: 101n },
    ];
    const requested: bigint[] = [];
    const observed: Array<{ position: bigint; count: number; height: bigint }> = [];
    const outcome = await runShieldedPageStream({
      fetchPage: async (position) => {
        requested.push(position);
        const page = pages.shift();
        if (page === undefined) throw new Error("Unexpected Orchard request.");
        return page;
      },
      noteCount: (page) => page.count,
      revision: (page) => page.height,
      onPage: (page, visit) => {
        observed.push({ position: visit.position, ...page });
      },
      disposePage: () => undefined,
    });
    expect(requested).toEqual([0n, 2048n, 0n, 2048n, 2048n]);
    expect(observed).toEqual([
      { position: 0n, count: 1, height: 100n },
      { position: 0n, count: 2, height: 101n },
      { position: 2048n, count: 0, height: 101n },
      { position: 2048n, count: 0, height: 101n },
    ]);
    expect(outcome).toEqual({ complete: true, pageCount: 5, terminalPosition: 2048n });
  });
});

describe("structured recovery diagnostics", () => {
  it("extracts wasm-bindgen object getters instead of rendering [object Object]", () => {
    const cause = Object.create({
      get name() {
        return "DapiClientError";
      },
      get message() {
        return "grpc invalid argument";
      },
      get code() {
        return -1;
      },
      get kind() {
        return 7;
      },
    });
    expect(describeUnknownError(cause)).toBe(
      "name: DapiClientError · grpc invalid argument · code: -1 · kind: 7",
    );
  });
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
        gateway,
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
        gateway,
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

describe("bounded recovery concurrency", () => {
  it("preserves result order and never exceeds the configured active limit", async () => {
    const limiter = new RecoveryConcurrencyLimiter(2);
    let maximum = 0;
    const results = await mapRecoveryTasks([30, 5, 10, 1], 4, async (delay, index) =>
      limiter.run(async () => {
        maximum = Math.max(maximum, limiter.active);
        await new Promise<void>((resolve) => setTimeout(resolve, delay));
        return index;
      }),
    );
    expect(results).toEqual([0, 1, 2, 3]);
    expect(maximum).toBe(2);
  });

  it("removes an aborted queued operation without executing or leaking a slot", async () => {
    const limiter = new RecoveryConcurrencyLimiter(1);
    let releaseFirst: (() => void) | undefined;
    const first = limiter.run(
      () =>
        new Promise<void>((resolve) => {
          releaseFirst = resolve;
        }),
    );
    await Promise.resolve();
    let secondExecuted = false;
    const controller = new AbortController();
    const second = limiter.run(async () => {
      secondExecuted = true;
    }, controller.signal);
    controller.abort();
    await expect(second).rejects.toMatchObject({ name: "AbortError" });
    expect(secondExecuted).toBe(false);
    expect(limiter.pending).toBe(0);
    if (releaseFirst === undefined)
      throw new Error("First concurrency test operation did not start.");
    releaseFirst();
    await first;
    expect(limiter.active).toBe(0);
  });
});

describe("Orchard recovery output filter", () => {
  const note = {
    value: 1n,
    addressRaw: "00",
    address: "dash1ztest",
    memoHex: "",
    memo: "",
    noteNullifier: "11",
  };
  const base = { position: 1n, cmx: "22", actionNullifier: "33" };

  it("shows incoming notes not known to be spent by default and all activity on opt-in", () => {
    const spendable = {
      ...base,
      direction: "received",
      incoming: note,
      spent: false,
    } satisfies ShieldedActivity;
    const unknown = {
      ...base,
      position: 2n,
      direction: "received",
      incoming: note,
    } satisfies ShieldedActivity;
    const spent = {
      ...base,
      position: 3n,
      direction: "received",
      incoming: note,
      spent: true,
    } satisfies ShieldedActivity;
    const outgoing = {
      ...base,
      position: 4n,
      direction: "sent",
      outgoing: note,
    } satisfies ShieldedActivity;
    expect(shouldDisplayShieldedActivity(spendable, false)).toBe(true);
    expect(shouldDisplayShieldedActivity(unknown, false)).toBe(true);
    expect(shouldDisplayShieldedActivity(spent, false)).toBe(false);
    expect(shouldDisplayShieldedActivity(outgoing, false)).toBe(false);
    expect(
      [spendable, unknown, spent, outgoing].filter((record) =>
        shouldDisplayShieldedActivity(record, true),
      ),
    ).toHaveLength(4);
  });

  it("does not present an IVK note as unspent or as outgoing activity", () => {
    const spendable = {
      ...base,
      direction: "received",
      incoming: note,
      spent: false,
    } satisfies ShieldedActivity;
    const unknown = {
      ...base,
      position: 2n,
      direction: "received",
      incoming: note,
    } satisfies ShieldedActivity;
    const outgoing = {
      ...base,
      position: 3n,
      direction: "sent",
      outgoing: note,
    } satisfies ShieldedActivity;

    expect(shieldedFindingPresentation(spendable, true)).toEqual({
      balanceAtomic: 1n,
      balanceLabel: "0.00000000001 DASH",
      spendState: "Unspent",
    });
    expect(shieldedFindingPresentation(unknown, true)).toEqual({
      balanceAtomic: null,
      balanceLabel: "Current balance unavailable · spend state unknown",
      spendState: "Unknown · FVK required",
    });
    expect(shieldedFindingPresentation(outgoing, true)).toEqual({
      balanceAtomic: null,
      balanceLabel: "Current balance unavailable · outgoing view only",
      spendState: "Outgoing view only",
    });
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

  it("matches getManyWithProof results by the internal 00-prefixed storage payload", async () => {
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
            height: "426137",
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
    } finally {
      seed.fill(0);
    }
  });
});

describe("recovery report export", () => {
  const result: RecoveryWalletResult = {
    inputId: "seed-1",
    label: "=wallet",
    coinId: "dash",
    coinLabel: "Dash",
    network: "testnet",
    startedAt: "2026-09-02T00:00:00.000Z",
    completedAt: "2026-09-02T00:01:00.000Z",
    warnings: [],
    overview: [{ label: "Total located value", value: "1 DASH", tone: "positive" }],
    sections: [
      {
        id: "core",
        title: "Dash Core · L1",
        description: "scan",
        state: "complete",
        metrics: [{ label: "Balance", value: "1 DASH" }],
        scanned: 1,
        source: "DashScan",
        proof: "height 1",
        findings: [
          {
            id: "core:0:0",
            title: "Xabc",
            subtitle: "Receive address #0",
            balanceAtomic: 100_000_000n,
            balanceLabel: "1 DASH",
            fields: [
              { label: "Derivation path", value: "m/44'/1'/0'/0/0", copyable: true },
              { label: "Branch", value: "0 · receive" },
              { label: "Address index", value: "0" },
              { label: "Transactions reported", value: "25" },
              { label: "Lifetime received", value: "100.98976616 DASH" },
              { label: "Lifetime sent", value: "99.98976616 DASH" },
              { label: "First seen", value: "2024-11-02T02:27:28.000Z" },
              { label: "Last seen", value: "2025-01-12T01:02:29.000Z" },
              { label: "Public-key hash", value: "dd8df975f14b643048b09154bf9793779027e188" },
            ],
          },
        ],
      },
    ],
  };

  it("exports only public recovery metadata and serializes exact integers", () => {
    const json = createRecoveryExport([result], "json", new Date("2026-09-02T00:00:00.000Z"));
    expect(json.text).toContain('"containsSecrets": false');
    expect(json.text).toContain('"balanceAtomic": "100000000"');
    expect(json.text).toContain('"label": "Lifetime received"');
    expect(json.text).toContain('"value": "100.98976616 DASH"');
    expect(json.text).not.toContain("locator");
    expect(json.text).not.toContain(MNEMONIC);
    expect(json.text).not.toMatch(/"(?:mnemonic|privateKey|fullViewingKey)"\s*:/iu);
  });

  it("protects CSV cells from spreadsheet formulas", () => {
    const csv = createRecoveryExport([result], "csv");
    expect(csv.text).toContain('"\'=wallet"');
    expect(csv.text).toContain('"100000000"');
    expect(csv.text).toContain('"transactions_reported"');
    expect(csv.text).toContain('"balance_display"');
    expect(csv.text).toContain('"lifetime_received_display"');
    expect(csv.text).toContain('"first_seen"');
    expect(csv.text).toContain('"public_key_hash"');
    expect(csv.text).not.toContain('"incoming_credit_events"');
    expect(csv.text).not.toContain('"lifetime_fees_spent_dash"');
    expect(csv.text).not.toContain('"note_value_dash"');
    expect(csv.text).not.toContain('"section_lifetime_received_dash"');
    expect(csv.text).toContain('"100.98976616"');
    expect(csv.text).not.toContain('"100.98976616 DASH"');
    expect(csv.text).toContain('"dd8df975f14b643048b09154bf9793779027e188"');
  });

  it("protects a formula behind a leading control character (R64 M-1)", () => {
    // LibreOffice drops a leading NUL and then evaluates the rest of the cell.
    const csv = createRecoveryExport([{ ...result, label: "\u0000=wallet" }], "csv");
    expect(csv.text).toContain('"\'\u0000=wallet"');
    expect(csv.text).not.toContain(',"\u0000=wallet"');
  });

  it("derives the display amount from exact unit metadata for every coin", () => {
    const future = structuredClone(result);
    const finding = future.sections[0]!.findings[0]!;
    finding.balanceAtomic = 12345n;
    finding.balanceLabel = "provider-specific text";
    finding.balanceUnit = { asset: "FUT", atomicUnit: "atoms", decimals: 3 };
    expect(createRecoveryExport([future], "csv").text).toContain('"12.345"');
  });

  it("names a section warning once and leaves metadata empty in a row without findings", () => {
    // AUD-017-API003: the warning stood in the metadata column and again under warnings.
    const WARNING = "Provider page limit reached";
    const empty = structuredClone(result);
    empty.sections[0] = { ...empty.sections[0]!, findings: [], warning: WARNING };
    const [header, row] = createRecoveryExport([empty], "csv").text.trim().split("\n");
    const cells = (line: string) =>
      [...line.matchAll(/"((?:[^"]|"")*)"/gu)].map((match) => match[1]!.replaceAll('""', '"'));
    const columns = cells(header!);
    const values = cells(row!);
    expect(values).toHaveLength(columns.length);
    expect(values[columns.indexOf("metadata")]).toBe("");
    expect(values[columns.indexOf("warnings")]).toBe(WARNING);
    expect(values.filter((value) => value.includes(WARNING))).toHaveLength(1);
  });

  it("exports Orchard note details and numeric section aggregates to CSV", () => {
    const orchard: RecoveryWalletResult = {
      ...result,
      sections: [
        {
          id: "shielded",
          title: "Dash Orchard · shielded pool",
          description: "scan",
          state: "complete",
          scanned: 2n,
          source: "DAPI",
          proof: "proof height 1",
          metrics: [
            { label: "Spendable balance", value: "0.25 DASH" },
            { label: "Lifetime received", value: "0.3 DASH" },
            { label: "Lifetime sent", value: "0.05 DASH" },
            { label: "Lifetime self/change", value: "0.01 DASH" },
            { label: "Incoming notes", value: "2" },
            { label: "First activity pool position", value: "10" },
            { label: "Last activity pool position", value: "20" },
          ],
          findings: [
            {
              id: "shielded:10",
              title: "dash1ztest",
              subtitle: "Received · pool position 10",
              balanceAtomic: 25_000_000_000n,
              balanceLabel: "0.25 DASH",
              fields: [
                { label: "Pool position", value: "10" },
                { label: "Direction", value: "received" },
                { label: "Note value", value: "0.3 DASH" },
                { label: "Spend state", value: "Spent" },
                { label: "Spent at pool position", value: "20" },
              ],
            },
          ],
        },
      ],
    };
    const csv = createRecoveryExport([orchard], "csv");
    expect(csv.text).toContain('"note_value_dash"');
    expect(csv.text).toContain('"section_lifetime_received_dash"');
    expect(csv.text).not.toContain('"transactions_reported"');
    expect(csv.text).not.toContain('"first_seen"');
    expect(csv.text).toContain('"0.3"');
    expect(csv.text).not.toContain('"0.3 DASH"');
    expect(csv.text).toContain('"20","received","0.3","Spent"');
  });

  it("applies the session secret tripwire to the finished export text", () => {
    const guard = new SecretEgressGuard();
    guard.registerString("mnemonic", MNEMONIC);
    const clean = createRecoveryExport([result], "json");
    expect(() => guard.assertPublic(clean.text, "recovery report export")).not.toThrow();
    const contaminated = createRecoveryExport([{ ...result, warnings: [MNEMONIC] }], "json");
    expect(() => guard.assertPublic(contaminated.text, "recovery report export")).toThrow(
      /Blocked recovery report export/u,
    );
  });
});
