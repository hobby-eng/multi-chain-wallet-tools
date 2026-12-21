// How a recovery scan reads the Bitcoin providers' and DashScan's answers: retries, fallbacks,
// batches, and dates and funding inputs it refuses or keeps.
import { mockNetwork, restoreTimersAndGlobals } from "./recovery-scan-fixture.js";
import { TEST_MNEMONIC as MNEMONIC } from "@ckd/test-support/helpers.js";
import { DASH_SEED_RECOVERY_ADAPTER } from "../src/coins/dash/seed.js";
import { createRecoveryExport } from "../src/export.js";
import { DirectRecoveryNetworkService } from "../src/network-service.js";
import { MultiChainRecoveryNetworkService } from "../src/network-service-multichain.js";
import type { RecoveryScanConfig } from "../src/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requestUrl } from "../../../test/support/fetch-request.js";
afterEach(restoreTimersAndGlobals);

describe("Bitcoin and DashScan answers in a recovery scan", () => {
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
});
