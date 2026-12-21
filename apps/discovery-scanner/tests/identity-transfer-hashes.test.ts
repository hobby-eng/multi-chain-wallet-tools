// The Scanner's Identity history adds up every transfer that Platform Explorer pages through. A
// movement repeated on the next page with its hash in the other letter case is the same movement,
// so the read is refused instead of counting it twice (AUD-042-FUN011). Synthetic Explorer answers
// over a stubbed fetch; no network.
import { afterEach, expect, it, vi } from "vitest";
import { DirectRecoveryNetworkService } from "../src/network-service.js";

// Canonical Base58 of 32 zero bytes, and another synthetic Identity that sends to it.
const IDENTIFIER = "1".repeat(32);
const OTHER = "7Abgap7TqGRJo1fNVbNEWkUzb9BcjPNL4mYjWrxh2gws";

afterEach(() => vi.unstubAllGlobals());

/** A transfer of 1 credit into the Identity under the hash `txHash`. */
function incoming(txHash: string): Record<string, unknown> {
  return {
    txHash,
    type: "IDENTITY_CREDIT_TRANSFER",
    amount: "1",
    sender: OTHER,
    recipient: IDENTIFIER,
    timestamp: "2026-09-02T00:00:00.000Z",
    blockHash: "D".repeat(64),
  };
}

/** An Explorer whose transfer pages, 100 to a page, hold `transfers`. */
function explorer(transfers: Record<string, unknown>[]): void {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/status"))
      return Response.json({
        network: "mainnet",
        indexer: { status: "synced" },
        api: { block: { height: 10 } },
      });
    if (url.includes("/transfers?")) {
      const page = Number(new URL(url).searchParams.get("page"));
      return Response.json({
        resultSet: transfers.slice((page - 1) * 100, page * 100),
        pagination: { total: transfers.length },
      });
    }
    return Response.json({
      identifier: IDENTIFIER,
      totalTransfers: transfers.length,
      totalTxs: 0,
      balance: String(transfers.length),
      totalGasSpent: "0",
      timestamp: null,
    });
  });
}

const hash = (index: number): string => `A${index.toString(16).padStart(63, "0")}`;
const firstPage = Array.from({ length: 100 }, (_, index) => incoming(hash(index)));

it("refuses a transfer repeated on the next page with its hash in lower case", async () => {
  explorer([...firstPage, incoming(hash(0).toLowerCase())]);
  await expect(
    new DirectRecoveryNetworkService().platformIdentityHistory("mainnet", IDENTIFIER),
  ).rejects.toThrow(/repeated a record/u);
});

it("adds up a distinct transfer on the next page once", async () => {
  explorer([...firstPage, incoming(hash(100))]);
  expect(
    await new DirectRecoveryNetworkService().platformIdentityHistory("mainnet", IDENTIFIER),
  ).toMatchObject({ incomingCount: 101, totalReceived: "101" });
});
