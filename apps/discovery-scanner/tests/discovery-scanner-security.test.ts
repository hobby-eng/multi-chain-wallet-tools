import { mockNetwork, restoreTimersAndGlobals } from "./recovery-scan-fixture.js";
import { TEST_MNEMONIC as MNEMONIC } from "@ckd/test-support/helpers.js";
import { mapRecoveryTasks, RecoveryConcurrencyLimiter } from "../src/concurrency.js";
import { createRecoveryExport } from "../src/export.js";
import { RecoveryNetworkGateway, type PublicRequest } from "../src/network-gateway.js";
import { executeRecoveryNetworkRequest } from "../src/network-executor.js";
import { DirectRecoveryNetworkService } from "../src/network-service.js";
import { MultiChainRecoveryNetworkService } from "../src/network-service-multichain.js";
import { describeUnknownError } from "@ckd/core/error-handling.js";
import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import type { RecoveryWalletResult } from "../src/types.js";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
afterEach(restoreTimersAndGlobals);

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

  it("lets a passphrase equal the page's own words, and no other field (AUD-047-FUN002)", async () => {
    for (const passphrase of ["mainnet", "testnet", "ethereum", "usdc"]) {
      const guard = new SecretEgressGuard();
      guard.registerString("BIP39 passphrase", passphrase);
      const gateway = new RecoveryNetworkGateway(guard, mockNetwork());
      const run = (request: PublicRequest) =>
        gateway.runPublic(request, "fixture", async () => "asked", new AbortController().signal);
      const words = { network: "mainnet", coin: "ethereum", token: "usdc" };
      await expect(
        run({ ...words, addresses: ["XwBmL8ryJfRwhMKkS57cMcmVXkZ4gBCSCS"] }),
      ).resolves.toBe("asked");
      await expect(run({ ...words, addresses: [passphrase] })).rejects.toThrow();
      await expect(run({ ...words, note: { deep: passphrase } })).rejects.toThrow();
      // The network is one of two words, never free text that would pass unseen.
      await expect(run({ network: "elsewhere" })).rejects.toThrow();
    }
  });

  it("does not expose a direct fetch method inside the Secret Vault gateway", async () => {
    const guard = new SecretEgressGuard();
    const gateway = new RecoveryNetworkGateway(guard, mockNetwork());
    expect("fetchJson" in gateway).toBe(false);
    expect("fetcher" in gateway).toBe(false);
    await expect(gateway.networkApi.ping()).resolves.toBe("isolated-network-worker-v1");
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

  it("has every balance column that the guide names (AUD-047-DOC002)", () => {
    const guide = readFileSync(
      new URL("../../../docs/guides/DISCOVERY_SCANNER.md", import.meta.url),
      "utf8",
    );
    const documented = new Set(
      [...guide.matchAll(/`(balance_[a-z_]+)`/gu)].map(([, column]) => column),
    );
    const [header = ""] = createRecoveryExport([result], "csv").text.split("\r\n");
    const columns = header
      .replaceAll('"', "")
      .replace(/^\uFEFF/u, "")
      .split(",");
    expect([...documented]).toEqual(
      expect.arrayContaining(["balance_atomic", "balance_display", "balance_decimals"]),
    );
    for (const column of documented) expect(columns).toContain(column);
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
