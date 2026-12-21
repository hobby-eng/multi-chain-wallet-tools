import { describe, expect, it, vi } from "vitest";
import { queryPlatformIdentityHistory } from "../src/platform-identity-history.js";
import { PlatformIdentityHistoryFixture } from "@ckd/test-support/platform-identity-history-fixture.js";

const identityId = "HhNWsiTQfpJwnqenTFVUG8JqNwAeccWmAYW2vjEvNNXY";
const hash = "A".repeat(64);

function response(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("Platform Identity Explorer history", () => {
  it("merges owner transactions and all transfer legs by transaction hash", async () => {
    const fetcher = vi.fn(async (input: string) => {
      if (input.endsWith("/status")) {
        return response({
          network: "evo1",
          indexer: { status: "synced" },
          api: { block: { height: 100, timestamp: "2026-09-05T00:00:00.000Z" } },
        });
      }
      if (input.endsWith(`/identity/${identityId}`)) {
        return response({
          identifier: identityId,
          owner: identityId,
          revision: "2",
          balance: "9007199254740993",
          nonce: "7",
          timestamp: "2026-09-01T00:00:00.000Z",
          txHash: hash,
          fundingCoreTx: "B".repeat(64),
          isSystem: false,
          aliases: [
            {
              alias: "alice.dash",
              status: "ok",
              contested: false,
              timestamp: "2026-09-01T00:01:00.000Z",
              txHash: "C".repeat(64),
            },
          ],
          totalTxs: 1,
          totalTransfers: 2,
          totalDocuments: 1,
          totalDataContracts: 0,
          totalGasSpent: "40",
          averageGasSpent: "40",
          totalTopUps: 1,
          totalTopUpsAmount: "100",
          totalWithdrawals: 0,
          totalWithdrawalsAmount: "0",
          lastWithdrawalHash: null,
          lastWithdrawalTimestamp: null,
        });
      }
      if (input.includes("/transactions?")) {
        return response({
          resultSet: [
            {
              hash,
              type: "IDENTITY_CREDIT_TRANSFER",
              batchType: null,
              status: "SUCCESS",
              error: null,
              timestamp: "2026-09-02T00:00:00.000Z",
              blockHeight: 99,
              blockHash: "D".repeat(64),
              gasUsed: "40",
            },
          ],
          pagination: { page: 1, limit: 10, total: 1 },
        });
      }
      if (input.includes("/transfers?")) {
        return response({
          resultSet: [
            {
              txHash: hash,
              type: "IDENTITY_CREDIT_TRANSFER",
              amount: "70",
              sender: identityId,
              recipient: "7Abgap7TqGRJo1fNVbNEWkUzb9BcjPNL4mYjWrxh2gws",
              timestamp: "2026-09-02T00:00:00.000Z",
              blockHash: "D".repeat(64),
              gasUsed: "40",
            },
            {
              txHash: hash,
              type: "IDENTITY_CREDIT_TRANSFER",
              amount: "20",
              sender: "7Abgap7TqGRJo1fNVbNEWkUzb9BcjPNL4mYjWrxh2gws",
              recipient: identityId,
              timestamp: "2026-09-02T00:00:00.000Z",
              blockHash: "D".repeat(64),
              gasUsed: "40",
            },
          ],
          pagination: { page: 1, limit: 10, total: 2 },
        });
      }
      if (input.includes("/documents?")) {
        return response({
          resultSet: [
            {
              identifier: "Doc11111111111111111111111111111111111111111",
              dataContractIdentifier: "Contract11111111111111111111111111111111111",
              documentTypeName: "domain",
              revision: 1,
              txHash: "E".repeat(64),
              timestamp: "2026-09-03T00:00:00.000Z",
              deleted: false,
              system: false,
            },
          ],
          pagination: { page: 1, limit: 10, total: 1 },
        });
      }
      if (input.includes("/dataContracts?")) {
        return response({ resultSet: [], pagination: { page: 1, limit: 10, total: -1 } });
      }
      if (input.includes("/tokens?")) {
        return response({ resultSet: [], pagination: { page: 1, limit: 10, total: -1 } });
      }
      if (input.includes("/withdrawals?")) {
        return response({ resultSet: [], pagination: { page: null, limit: null, total: -1 } });
      }
      throw new Error(`Unexpected URL: ${input}`);
    });

    const snapshot = await queryPlatformIdentityHistory(
      identityId,
      "mainnet",
      10,
      undefined,
      fetcher,
    );

    expect(snapshot.explorerBalanceCredits).toBe(9_007_199_254_740_993n);
    expect(snapshot.aliases).toMatchObject([{ name: "alice.dash", status: "ok" }]);
    expect(snapshot.documents).toHaveLength(1);
    expect(snapshot.activity).toHaveLength(1);
    expect(snapshot.activity[0]).toMatchObject({
      transactionHash: hash,
      status: "SUCCESS",
      direction: "self",
      netAmountCredits: -50n,
    });
    expect(snapshot.activity[0]?.transfers).toHaveLength(2);
    expect(fetcher).toHaveBeenCalledTimes(8);
  });

  it("uses the Identity creation transition for registration and decodes its Core outpoint", async () => {
    const createHash = "1".repeat(64);
    const updateHash = "2".repeat(64);
    const fundingHash = "3".repeat(64);
    const fetcher = vi.fn(async (input: string) => {
      if (input.endsWith("/status")) {
        return response({
          network: "evo1",
          indexer: { status: "synced" },
          api: { block: { height: 100, timestamp: "2026-09-05T00:00:00.000Z" } },
        });
      }
      if (input.endsWith(`/identity/${identityId}`)) {
        return response({
          identifier: identityId,
          owner: identityId,
          revision: "2",
          balance: "1000",
          nonce: "1",
          timestamp: "2026-09-04T00:00:00.000Z",
          txHash: updateHash,
          fundingCoreTx: null,
          isSystem: false,
          aliases: [],
          totalTxs: 2,
          totalTransfers: 0,
          totalDocuments: 0,
          totalDataContracts: 0,
          totalGasSpent: "10",
          averageGasSpent: "5",
          totalTopUps: 0,
          totalTopUpsAmount: "0",
          totalWithdrawals: 0,
          totalWithdrawalsAmount: "0",
          lastWithdrawalHash: null,
          lastWithdrawalTimestamp: null,
        });
      }
      if (input.includes("/transactions?")) {
        const oldestFirst = input.includes("order=asc");
        return response({
          resultSet: oldestFirst
            ? [
                {
                  hash: createHash,
                  type: "IDENTITY_CREATE",
                  timestamp: "2025-10-27T16:08:30.236Z",
                  blockHeight: 10,
                  data: "public-create-transition",
                },
              ]
            : [
                {
                  hash: updateHash,
                  type: "IDENTITY_UPDATE",
                  timestamp: "2026-09-04T00:00:00.000Z",
                  blockHeight: 99,
                },
              ],
          pagination: { page: 1, limit: 1, total: 2 },
        });
      }
      if (input.includes("/withdrawals?")) {
        return response({ resultSet: [], pagination: { page: null, limit: null, total: 0 } });
      }
      if (
        input.includes("/transfers?") ||
        input.includes("/documents?") ||
        input.includes("/dataContracts?") ||
        input.includes("/tokens?")
      ) {
        return response({ resultSet: [], pagination: { page: 1, limit: 10, total: 0 } });
      }
      throw new Error(`Unexpected URL: ${input}`);
    });
    const fundingDecoder = vi.fn(() => ({
      coreTransactionHash: fundingHash,
      outputIndex: 2,
      lockType: "instant" as const,
    }));

    const snapshot = await queryPlatformIdentityHistory(
      identityId,
      "mainnet",
      1,
      undefined,
      fetcher,
      undefined,
      fundingDecoder,
    );

    expect(snapshot.registeredAtMs).toBe(Date.parse("2025-10-27T16:08:30.236Z"));
    expect(snapshot.registrationType).toBe("IDENTITY_CREATE");
    expect(snapshot.registrationTransactionHash).toBe(createHash);
    expect(snapshot.registrationFundingSource).toBe("core-asset-lock");
    expect(snapshot.fundingCoreTransactionHash).toBe(fundingHash);
    expect(snapshot.fundingCoreTransactionOutputIndex).toBe(2);
    expect(snapshot.fundingCoreTransactionError).toBeNull();
    expect(fundingDecoder).toHaveBeenCalledWith("public-create-transition");
  });

  describe("a 404 of the withdrawals route is a failure, not an empty list (AUD-035-FUN003)", () => {
    /** A synchronized explorer whose identity has no history and whose withdrawals answer `withdrawals`. */
    function explorer(withdrawals: () => Response) {
      return vi.fn(async (input: string) => {
        if (input.endsWith("/status"))
          return response({
            network: "evo1",
            indexer: { status: "synced" },
            api: { block: { height: 100, timestamp: "2026-09-05T00:00:00.000Z" } },
          });
        if (input.endsWith(`/identity/${identityId}`))
          return response({
            identifier: identityId,
            owner: identityId,
            revision: "0",
            balance: "0",
            nonce: "0",
            timestamp: null,
            txHash: null,
            fundingCoreTx: null,
            isSystem: false,
            aliases: [],
            totalTxs: 0,
            totalTransfers: 0,
            totalDocuments: 0,
            totalDataContracts: 0,
            totalGasSpent: "0",
            averageGasSpent: "0",
            totalTopUps: 0,
            totalTopUpsAmount: "0",
            totalWithdrawals: 0,
            totalWithdrawalsAmount: "0",
            lastWithdrawalHash: null,
            lastWithdrawalTimestamp: null,
          });
        if (input.includes("/withdrawals?")) return withdrawals();
        return response({ resultSet: [], pagination: { page: 1, limit: 10, total: 0 } });
      });
    }

    it("reads the explorer's empty page, whose total is -1, as no withdrawals", async () => {
      const snapshot = await queryPlatformIdentityHistory(
        identityId,
        "mainnet",
        1,
        undefined,
        explorer(() =>
          response({ resultSet: [], pagination: { page: null, limit: null, total: -1 } }),
        ),
      );
      expect(snapshot.identifier).toBe(identityId);
    });

    it.each([
      ["a proxy's page", () => new Response("404 proxy: route missing", { status: 404 })],
      [
        "a missing route",
        () =>
          new Response(
            JSON.stringify({
              message: "Route GET:/identity/x/withdrawals not found",
              statusCode: 404,
            }),
            { status: 404 },
          ),
      ],
    ])("fails on %s", async (_name, withdrawals) => {
      await expect(
        queryPlatformIdentityHistory(identityId, "mainnet", 1, undefined, explorer(withdrawals)),
      ).rejects.toThrow(/HTTP 404/u);
    });
  });
});

// Platform Explorer may write one transition hash in either letter case. The legs of one transfer
// and its transaction group into one event wherever their pages put them, and a movement repeated
// on a later page in the other case is refused instead of counted twice (AUD-042-FUN011).
describe("transition hashes in either letter case", () => {
  const OTHER = "7Abgap7TqGRJo1fNVbNEWkUzb9BcjPNL4mYjWrxh2gws";
  const TIME = "2026-09-02T00:00:00.000Z";
  const SHARED = "A".repeat(64);
  /** A synthetic transfer of `amount` credits, out of the Identity or into it. */
  const leg = (txHash: string, amount: string, outgoing: boolean, identifier: string) => ({
    txHash,
    type: "IDENTITY_CREDIT_TRANSFER",
    amount,
    sender: outgoing ? identifier : OTHER,
    recipient: outgoing ? OTHER : identifier,
    timestamp: TIME,
    blockHash: "D".repeat(64),
  });
  /** 99 transfers into the Identity, each with its own hash, ahead of the transfer under test. */
  const fillers = (identifier: string) =>
    Array.from({ length: 99 }, (_, index) =>
      leg(`B${index.toString(16).padStart(63, "0")}`, "1", false, identifier),
    );

  /** The history of an Identity whose transfers are `transfers`, read 100 to a page. */
  async function read(
    transfers: (identifier: string) => Record<string, unknown>[],
    transactionHash = SHARED,
  ) {
    const fixture = new PlatformIdentityHistoryFixture();
    const rows = transfers(fixture.identifier);
    Object.assign(fixture.info, { totalTxs: 1, totalTransfers: rows.length });
    fixture.collections.set("transactions", [
      {
        hash: transactionHash,
        type: "IDENTITY_CREDIT_TRANSFER",
        status: "SUCCESS",
        timestamp: TIME,
        blockHeight: 99,
        blockHash: "D".repeat(64),
        gasUsed: "40",
      },
    ]);
    fixture.collections.set("transfers", rows);
    const history = await queryPlatformIdentityHistory(
      fixture.identifier,
      "mainnet",
      200,
      undefined,
      fixture.fetch,
    );
    return history.activity.find(({ transactionHash: found }) => found === SHARED);
  }

  it("groups the legs of one transfer on two pages whose hashes differ in case", async () => {
    const event = await read((identifier) => [
      ...fillers(identifier),
      leg(SHARED, "70", true, identifier),
      leg(SHARED.toLowerCase(), "20", false, identifier),
    ]);
    expect(event).toMatchObject({ direction: "self", netAmountCredits: -50n, status: "SUCCESS" });
    expect(event?.transfers).toHaveLength(2);
  });

  it("groups a transaction written in lower case with its legs", async () => {
    const event = await read(
      (identifier) => [leg(SHARED, "70", true, identifier), leg(SHARED, "20", false, identifier)],
      SHARED.toLowerCase(),
    );
    expect(event).toMatchObject({ direction: "self", netAmountCredits: -50n, status: "SUCCESS" });
    expect(event?.transfers).toHaveLength(2);
  });

  it("keeps transfers with different hashes apart", async () => {
    const event = await read((identifier) => [
      leg(SHARED, "70", true, identifier),
      leg("C".repeat(64), "20", false, identifier),
    ]);
    expect(event).toMatchObject({ direction: "outgoing", netAmountCredits: -70n });
    expect(event?.transfers).toHaveLength(1);
  });

  it("refuses a movement repeated on the next page in the other case", async () => {
    await expect(
      read((identifier) => [
        leg(SHARED, "70", true, identifier),
        ...fillers(identifier),
        leg(SHARED.toLowerCase(), "70", true, identifier),
      ]),
    ).rejects.toThrow(/repeated a record/u);
  });
});
