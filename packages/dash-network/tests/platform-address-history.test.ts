import { describe, expect, it, vi } from "vitest";
import { queryPlatformAddressHistory } from "../src/platform-address-history.js";
import { bech32m } from "@scure/base";

const PLATFORM_ADDRESS = "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs";

// Synthetic DIP18 P2PKH payload: type 0xb0 followed by a zero HASH160 (20 bytes).
const syntheticAddress = (prefix: string): string =>
  bech32m.encode(prefix, bech32m.toWords(Uint8Array.of(0xb0, ...new Uint8Array(20))));

function historyFixture(resource: unknown, statusNetwork = "evo1", infoNetwork?: unknown) {
  return vi.fn(async (input: string) => {
    const url = new URL(input);
    const body = url.pathname.endsWith("/status")
      ? {
          network: statusNetwork,
          indexer: { status: "synced" },
          api: { block: { height: 100, timestamp: "2026-09-01T00:00:00.000Z" } },
        }
      : url.pathname.endsWith("/info")
        ? {
            bech32mAddress: resource,
            ...(infoNetwork === undefined ? {} : { network: infoNetwork }),
            totalTxs: 1,
            incomingTxs: 1,
            outgoingTxs: 0,
            nonce: 0,
            balance: "9007199254740993",
            totalIncomingAmount: "9007199254740993",
            totalOutgoingAmount: null,
          }
        : {
            resultSet: [{ hash: "ab".repeat(32), incoming: true, status: "SUCCESS" }],
            pagination: { total: 1 },
          };
    return new Response(JSON.stringify(body));
  });
}

describe("only Platform Explorer's own not-found answer is an unused address (AUD-035-FUN003)", () => {
  /** A synchronized explorer whose info route answers with `info`. */
  function withInfo(info: () => Response) {
    const fixture = historyFixture(PLATFORM_ADDRESS);
    return vi.fn(async (input: string) =>
      new URL(input).pathname.endsWith("/info") ? info() : fixture(input),
    );
  }

  it.each(["balance", "totalIncomingAmount", "totalOutgoingAmount"])(
    "fails on a negative %s instead of reading it as exact credits (AUD-036-FUN002)",
    async (field) => {
      const info = {
        bech32mAddress: PLATFORM_ADDRESS,
        totalTxs: 1,
        incomingTxs: 1,
        outgoingTxs: 0,
        nonce: 0,
        balance: "800",
        totalIncomingAmount: "800",
        totalOutgoingAmount: null,
        [field]: "-1",
      };
      await expect(
        queryPlatformAddressHistory(
          PLATFORM_ADDRESS,
          "mainnet",
          20,
          undefined,
          withInfo(() => Response.json(info)),
        ),
      ).rejects.toThrow(/invalid/u);
    },
  );

  it("reads the explorer's 404 for an address it holds no row for as an unused address", async () => {
    const snapshot = await queryPlatformAddressHistory(
      PLATFORM_ADDRESS,
      "mainnet",
      20,
      undefined,
      withInfo(() => new Response(JSON.stringify({ message: "not found" }), { status: 404 })),
    );
    expect(snapshot.explorerBalanceCredits).toBe(0n);
    expect(snapshot.totalTransitions).toBe(0);
    expect(snapshot.transitions).toEqual([]);
  });

  it.each([
    [
      "the documented field beside a route's error (AUD-035-FUN003)",
      () =>
        new Response(
          JSON.stringify({ message: "not found", route: "GET:/missing", statusCode: 404 }),
          { status: 404 },
        ),
    ],
    [
      "a proxy's page",
      () => new Response("<html>404 proxy: route missing</html>", { status: 404 }),
    ],
    [
      "a renamed route",
      () =>
        new Response(
          JSON.stringify({
            message: `Route GET:/platformAddress/${PLATFORM_ADDRESS}/info not found`,
            error: "Not Found",
            statusCode: 404,
          }),
          { status: 404 },
        ),
    ],
    [
      "another JSON error",
      () => new Response(JSON.stringify({ error: "not found" }), { status: 404 }),
    ],
  ])("fails on %s instead of showing zero totals", async (_name, info) => {
    await expect(
      queryPlatformAddressHistory(PLATFORM_ADDRESS, "mainnet", 20, undefined, withInfo(info)),
    ).rejects.toThrow(/HTTP 404/u);
  });

  it("fails on JSON null with 200 instead of showing zero totals (AUD-035-FUN003)", async () => {
    await expect(
      queryPlatformAddressHistory(
        PLATFORM_ADDRESS,
        "mainnet",
        20,
        undefined,
        withInfo(() => Response.json(null)),
      ),
    ).rejects.toThrow();
  });
});

describe("Dash Platform Explorer address history", () => {
  it("requires a synchronized index and parses exact-credit totals and transitions", async () => {
    const fetcher = vi.fn(async (url: string) => {
      let body: unknown;
      if (url.endsWith("/status")) {
        body = {
          network: "evo1",
          indexer: { status: "synced", syncProgress: 100 },
          api: { block: { height: 426_096, timestamp: "2026-09-01T20:03:54.205Z" } },
        };
      } else if (url.endsWith("/info")) {
        body = {
          base58Address: "Xexample",
          bech32mAddress: PLATFORM_ADDRESS,
          totalTxs: 1,
          incomingTxs: 1,
          outgoingTxs: 0,
          nonce: 0,
          balance: "800",
          totalIncomingAmount: "1000",
          totalOutgoingAmount: null,
        };
      } else if (url.includes(`/platformAddress/${PLATFORM_ADDRESS}/transitions?`)) {
        body = {
          resultSet: [
            {
              hash: "AB".repeat(32),
              blockHash: "CD".repeat(32),
              blockHeight: 426_000,
              type: "ADDRESS_FUNDING_FROM_ASSET_LOCK",
              batchType: null,
              timestamp: "2026-09-01T19:03:54.205Z",
              gasUsed: 15_000,
              status: "SUCCESS",
              error: null,
              incoming: true,
            },
          ],
          pagination: { page: 1, limit: 1, total: 1 },
        };
      } else {
        // Any other route is unknown to the provider, as the former /transactions route is now.
        return new Response("{}", { status: 404 });
      }
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });

    const snapshot = await queryPlatformAddressHistory(
      PLATFORM_ADDRESS,
      "mainnet",
      20,
      undefined,
      fetcher,
    );
    expect(snapshot.provider).toBe("Dash Platform Explorer");
    expect(snapshot.indexStatus).toBe("synced");
    expect(snapshot.indexedHeight).toBe(426_096);
    expect(snapshot.totalIncomingCredits).toBe(1_000n);
    expect(snapshot.totalOutgoingCredits).toBe(0n);
    expect(snapshot.explorerBalanceCredits).toBe(800n);
    expect(snapshot.requests).toBe(3);
    expect(snapshot.transitions).toHaveLength(1);
    expect(snapshot.transitions[0]).toMatchObject({
      incoming: true,
      type: "ADDRESS_FUNDING_FROM_ASSET_LOCK",
      status: "SUCCESS",
      gasUsed: 15_000n,
    });
  });

  it("fails closed when Platform Explorer reports a lagging index", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            network: "evo1",
            indexer: { status: "syncing" },
            api: { block: { height: 1, timestamp: "2026-09-01T00:00:00.000Z" } },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );
    await expect(
      queryPlatformAddressHistory(PLATFORM_ADDRESS, "mainnet", 20, undefined, fetcher),
    ).rejects.toThrow(/not synchronized/u);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    undefined,
    null,
    123,
    "",
    "invalid-address",
    PLATFORM_ADDRESS.replace("dash", "daSh"),
    syntheticAddress("dash"),
    syntheticAddress("tdash"),
  ])(
    "rejects missing, malformed, or unrelated resource %s before reading history",
    async (resource) => {
      const fetcher = historyFixture(resource);
      await expect(
        queryPlatformAddressHistory(PLATFORM_ADDRESS, "mainnet", 20, undefined, fetcher),
      ).rejects.toThrow();
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(fetcher.mock.calls.every(([url]) => !url.includes("/transitions?"))).toBe(true);
    },
  );

  it.each([PLATFORM_ADDRESS, PLATFORM_ADDRESS.toUpperCase(), ` ${PLATFORM_ADDRESS} `])(
    "admits equivalent normalized resource %s and retains exact indexed amounts",
    async (resource) => {
      const fetcher = historyFixture(resource);
      const snapshot = await queryPlatformAddressHistory(
        PLATFORM_ADDRESS.toUpperCase(),
        "mainnet",
        20,
        undefined,
        fetcher,
      );
      expect(snapshot.address).toBe(PLATFORM_ADDRESS);
      expect(snapshot.explorerBalanceCredits).toBe(9_007_199_254_740_993n);
      expect(snapshot.transitions).toHaveLength(1);
      expect(fetcher).toHaveBeenCalledTimes(3);
      expect(fetcher.mock.calls[1]?.[0]).toContain(`/platformAddress/${PLATFORM_ADDRESS}/info`);
    },
  );

  it("rejects a wrong status network before accepting resource info", async () => {
    const fetcher = historyFixture(PLATFORM_ADDRESS, "dash-testnet-51");
    await expect(
      queryPlatformAddressHistory(PLATFORM_ADDRESS, "mainnet", 20, undefined, fetcher),
    ).rejects.toThrow(/wrong network/u);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects an explicitly contradictory info network", async () => {
    const fetcher = historyFixture(PLATFORM_ADDRESS, "evo1", "testnet");
    await expect(
      queryPlatformAddressHistory(PLATFORM_ADDRESS, "mainnet", 20, undefined, fetcher),
    ).rejects.toThrow(/wrong network/u);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("admits testnet resources only under a matching synchronized network", async () => {
    const address = syntheticAddress("tdash");
    const fetcher = historyFixture(address.toUpperCase(), "dash-testnet-51");
    const snapshot = await queryPlatformAddressHistory(address, "testnet", 20, undefined, fetcher);
    expect(snapshot.address).toBe(address);
    expect(snapshot.explorerBalanceCredits).toBe(9_007_199_254_740_993n);
  });
});

// Platform Explorer documents `incoming` as a boolean. A row without one has no known direction,
// so the reader refuses it instead of showing it as outgoing (AUD-042-FUN010).
describe("the direction of a Platform address transition", () => {
  /** A synchronized explorer whose one transition has `direction`; its summary counts one incoming. */
  function withDirection(direction: Record<string, unknown>) {
    const fixture = historyFixture(PLATFORM_ADDRESS);
    return vi.fn(async (input: string) =>
      new URL(input).pathname.endsWith("/transitions")
        ? Response.json({
            resultSet: [{ hash: "ab".repeat(32), status: "SUCCESS", ...direction }],
            pagination: { total: 1 },
          })
        : fixture(input),
    );
  }

  it.each([true, false])("reads incoming: %s as the transition's direction", async (incoming) => {
    const snapshot = await queryPlatformAddressHistory(
      PLATFORM_ADDRESS,
      "mainnet",
      20,
      undefined,
      withDirection({ incoming }),
    );
    expect(snapshot.transitions.map((transition) => transition.incoming)).toEqual([incoming]);
  });

  it.each([
    ["absent", {}],
    ["null", { incoming: null }],
    ['the text "true"', { incoming: "true" }],
  ])("refuses a transition whose direction is %s", async (_case, direction) => {
    await expect(
      queryPlatformAddressHistory(
        PLATFORM_ADDRESS,
        "mainnet",
        20,
        undefined,
        withDirection(direction),
      ),
    ).rejects.toThrow("Platform Explorer returned an invalid transition direction.");
  });
});
