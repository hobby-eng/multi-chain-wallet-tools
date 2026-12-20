import { describe, expect, it, vi } from "vitest";
import { queryCoreAddress } from "../../../../../packages/dash-network/src/public-address.ts";
import { queryPlatformAddressHistory } from "../../../../../packages/dash-network/src/platform-address-history.ts";
import { readDashScanTip } from "../../../../../packages/dash-network/src/dashscan-index.ts";
import { platformExplorerTip } from "../../../../../packages/dash-network/src/platform-explorer.ts";
import { DashPlatformIdentitySource } from "../../../../../packages/dash-network/src/platform-identity-source.ts";
import { runDashCoreActivity } from "../../../../../apps/activity-viewer/src/dash-core-activity.ts";
import { runDashTransactionActivity } from "../../../../../apps/activity-viewer/src/dash-transaction-activity.ts";
import { queryCoreBatchItem } from "../../../../../apps/activity-viewer/src/batch-public-query.ts";
import { DashScanCoreFixture } from "../../../../../test/support/dashscan-core-fixture.js";

const CORE = DashScanCoreFixture.address;
const PLATFORM = "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs";
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
const view = () => ({
  historyLimitInput: { value: "20" },
  setStatus: vi.fn(),
  setDiagnosticDetail: vi.fn(),
  addRemoteDuration: vi.fn(),
  setRequestCount: vi.fn(),
  recordRequests: vi.fn(),
  renderCore: vi.fn(),
  renderTransaction: vi.fn(),
  setDiagnosticSource: vi.fn(),
  setDiagnosticProof: vi.fn(),
  setDiagnosticRemoteTime: vi.fn(),
  finishDiagnostics: vi.fn(),
});

describe("AUD-037 Viewer production probes", () => {
  it("rejects a Core 404 whose recognised error conflicts with route metadata", async () => {
    const fixture = new DashScanCoreFixture();
    const fetcher = async (input) =>
      new URL(input).pathname.startsWith("/address/")
        ? json(
            {
              error: "Address not found",
              message: "Route GET:/missing not found",
              statusCode: 404,
            },
            404,
          )
        : fixture.fetch(input);
    await expect(queryCoreAddress(CORE, "mainnet", 20, undefined, fetcher)).rejects.toThrow();
  });

  it("rejects a Platform 404 whose recognised message conflicts with route metadata", async () => {
    const fetcher = async (input) => {
      const path = new URL(input).pathname;
      if (path.endsWith("/status")) {
        return json({
          network: "evo1",
          indexer: { status: "synced" },
          api: { block: { height: 100, timestamp: "2026-09-01T00:00:00.000Z" } },
        });
      }
      if (path.endsWith("/info")) {
        return json(
          {
            message: "not found",
            error: "Not Found",
            statusCode: 404,
            route: "GET:/missing",
          },
          404,
        );
      }
      throw new Error(`Unexpected ${path}`);
    };
    await expect(
      queryPlatformAddressHistory(PLATFORM, "mainnet", 20, undefined, fetcher),
    ).rejects.toThrow();
  });

  it("rejects free-form text around a DashScan tip timestamp", async () => {
    const fetcher = async () =>
      json({ resultSet: [{ height: 1, timestamp: "2024-01-01 (any words | Label: value)" }] });
    await expect(readDashScanTip(fetcher, "mainnet", undefined)).rejects.toThrow();
  });

  it("rejects free-form text around a Platform Explorer tip timestamp", async () => {
    const fetcher = async () =>
      json({
        network: "evo1",
        indexer: { status: "synced" },
        api: { block: { height: 1, timestamp: "2024-01-01 (any words | Label: value)" } },
      });
    await expect(platformExplorerTip(fetcher, "mainnet", undefined)).rejects.toThrow();
  });

  it("rejects negative proof-state balance, revision and nonce", async () => {
    const identifier = "4rJ4h7hK6M5a1vJ7xL9y2D6Q7wF5k3mN8pQ";
    const metadata = () => ({
      height: 8n,
      coreChainLockedHeight: 50,
      protocolVersion: 13,
      timeMs: 2n,
      free: vi.fn(),
    });
    const proof = (data) => ({ data, metadata: metadata(), free: vi.fn() });
    const identity = {
      get id() {
        return { toBase58: () => identifier, toHex: () => "01".repeat(32), free: vi.fn() };
      },
      balance: -1n,
      revision: -2n,
      publicKeys: [],
      free: vi.fn(),
    };
    const sdk = {
      connect: vi.fn(async () => undefined),
      identities: {
        fetchWithProof: vi.fn(async () => proof(identity)),
        nonceWithProof: vi.fn(async () => proof(-1n)),
      },
      dpns: {
        resolveName: vi.fn(async () => identifier),
        usernamesWithProof: vi.fn(async () => proof([])),
      },
    };
    const source = new DashPlatformIdentitySource("mainnet", () => sdk);
    await source.connect();
    await expect(
      source.query({ kind: "identity-id", identityId: identifier, label: "synthetic" }),
    ).rejects.toThrow();
  });

  it("does not publish late single-Core diagnostics after cancellation", async () => {
    const output = view();
    await runDashCoreActivity(
      {
        view: output,
        assertPublicLookupInput: () => {},
        cancelled: () => true,
        queryCoreAddress: async () => ({
          network: "mainnet",
          requests: 2,
          endpoint: "https://dashscan.invalid",
          indexStatus: "ok",
          indexedHeight: 1,
          indexedTimeMs: 1,
          transactionCount: 0,
          transactions: [],
        }),
      },
      "mainnet",
      CORE,
      new AbortController().signal,
    );
    expect(output.addRemoteDuration).not.toHaveBeenCalled();
    expect(output.setRequestCount).not.toHaveBeenCalled();
  });

  it("does not publish late transaction diagnostics after cancellation", async () => {
    const output = view();
    await runDashTransactionActivity(
      {
        view: output,
        cancelled: () => true,
        queryCoreTransaction: async () => ({
          lookup: "transaction",
          network: "mainnet",
          requests: 2,
          endpoint: "https://dashscan.invalid",
          indexedHeight: 1,
          indexedTimeMs: 1,
          transaction: null,
          masternode: null,
          masternodeError: null,
        }),
      },
      "mainnet",
      `tx:${"ab".repeat(32)}`,
      new AbortController().signal,
    );
    expect(output.addRemoteDuration).not.toHaveBeenCalled();
    expect(output.setRequestCount).not.toHaveBeenCalled();
  });

  it("does not publish late batch telemetry or completion after cancellation", async () => {
    const output = view();
    const onFinished = vi.fn();
    let cancelled = false;
    await queryCoreBatchItem(CORE, {
      dependencies: {
        queryCoreAddress: async () => {
          cancelled = true;
          return { network: "mainnet", requests: 2 };
        },
      },
      view: output,
      network: "mainnet",
      limit: 20,
      signal: undefined,
      isCancellationRequested: () => cancelled,
      onFinished,
    });
    expect(output.recordRequests).not.toHaveBeenCalled();
    expect(output.addRemoteDuration).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();
  });
});
