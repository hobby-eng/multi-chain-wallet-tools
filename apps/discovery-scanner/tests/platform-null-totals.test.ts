import { afterEach, describe, expect, it, vi } from "vitest";
import { queryPlatformAddressHistory } from "@ckd/dash-network/platform-address-history.js";
import { DirectRecoveryNetworkService } from "../src/network-service.js";

// Platform Explorer leaves a lifetime total null where nothing was counted. A null total beside a
// non-zero count is an inconsistent answer, refused by the Scanner and the Viewer alike, and never
// shown as zero.
const ADDRESS = "dash1kzjl7qzxy9lar37j8r37z3kvt07epqe20ckxfezw";
const IDENTIFIER = "1".repeat(32);

function transition(hash: string, height: number, incoming: boolean) {
  return {
    hash: hash.repeat(32),
    blockHash: "CD".repeat(32),
    blockHeight: height,
    type: incoming ? "ADDRESS_FUNDING_FROM_ASSET_LOCK" : "ADDRESS_CREDIT_WITHDRAWAL",
    batchType: null,
    timestamp: "2026-01-01T00:00:00.000Z",
    gasUsed: 1,
    status: "SUCCESS",
    error: null,
    incoming,
  };
}

function addressAnswer(incoming: number, outgoing: number) {
  const items = [
    ...Array.from({ length: incoming }, (_, index) => transition(`A${index}`, index + 1, true)),
    ...Array.from({ length: outgoing }, (_, index) => transition(`B${index}`, index + 9, false)),
  ];
  const info = {
    bech32mAddress: ADDRESS,
    balance: "1000",
    nonce: 0,
    totalTxs: items.length,
    incomingTxs: incoming,
    outgoingTxs: outgoing,
    totalIncomingAmount: null,
    totalOutgoingAmount: null,
  };
  return async (input: string) => {
    const url = String(input);
    if (url.endsWith("/status"))
      return Response.json({
        network: "evo1",
        indexer: { status: "synced" },
        api: { block: { height: 500_001, timestamp: "2026-01-03T00:00:00.000Z" } },
      });
    if (url.endsWith("/info")) return Response.json(info);
    const limit = /limit=1(&|$)/u.test(url) ? 1 : 10;
    return Response.json({
      resultSet: items.slice(0, limit),
      pagination: { page: 1, limit, total: items.length },
    });
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("null lifetime totals from Platform Explorer", () => {
  it("are zero when no transition was counted", async () => {
    const answer = addressAnswer(0, 0);
    vi.stubGlobal("fetch", answer);
    const scanner = await new DirectRecoveryNetworkService().platformAddressHistory(
      "mainnet",
      ADDRESS,
    );
    expect([scanner.totalReceived, scanner.totalSent]).toEqual(["0", "0"]);
    const viewer = await queryPlatformAddressHistory(ADDRESS, "mainnet", 10, undefined, answer);
    expect([viewer.totalIncomingCredits, viewer.totalOutgoingCredits]).toEqual([0n, 0n]);
  });

  it("are refused beside a count of transitions", async () => {
    const answer = addressAnswer(2, 1);
    vi.stubGlobal("fetch", answer);
    await expect(
      new DirectRecoveryNetworkService().platformAddressHistory("mainnet", ADDRESS),
    ).rejects.toThrow("Platform Explorer returned an invalid total incoming amount.");
    await expect(
      queryPlatformAddressHistory(ADDRESS, "mainnet", 10, undefined, answer),
    ).rejects.toThrow("returned an invalid total incoming amount.");
  });

  it("leave an identity's fees unknown when the explorer gives none", async () => {
    vi.stubGlobal("fetch", async (input: string) =>
      String(input).endsWith("/status")
        ? Response.json({
            network: "mainnet",
            indexer: { status: "synced" },
            api: { block: { height: 10 } },
          })
        : Response.json({
            identifier: IDENTIFIER,
            totalTransfers: 0,
            totalTxs: 0,
            balance: "5",
            timestamp: "2026-01-01T00:00:00.000Z",
          }),
    );
    const view = await new DirectRecoveryNetworkService().platformIdentityHistory(
      "mainnet",
      IDENTIFIER,
    );
    expect(view.totalFees).toBeNull();
  });
});
