import { test } from "vitest";
import { queryCoreAddress } from "../../../packages/dash-network/src/public-address.js";
import { queryPlatformAddressHistory } from "../../../packages/dash-network/src/platform-address-history.js";

const timestamp = "2026-09-01T00:00:00.000Z";
const hash = (n) => n.toString(16).padStart(64, "0");

test("Dash count when a pending transaction fills the display limit", async () => {
  const address = "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5";
  const records = Array.from({ length: 150 }, (_, i) => ({
    hash: hash(i),
    timestamp,
    type: "CLASSIC",
    blockHeight: 100,
    blockHash: hash(888),
    confirmations: 1,
    vIn: [],
    vOut: [],
  }));
  const fetcher = async (input) => {
    const { pathname, searchParams } = new URL(input);
    if (pathname.endsWith("/status")) return Response.json({ status: "ok" });
    if (pathname.endsWith("/blocks"))
      return Response.json({ resultSet: [{ height: 100, timestamp }] });
    if (pathname.endsWith("/transactions")) {
      const page = Number(searchParams.get("page"));
      const limit = Number(searchParams.get("limit"));
      const resultSet = records.slice((page - 1) * limit, page * limit);
      if (page === 1)
        resultSet.unshift({
          ...records[0],
          hash: hash(999),
          timestamp: null,
          blockHash: null,
          blockHeight: null,
          confirmations: 0,
        });
      return Response.json({ resultSet, pagination: { total: 150 } });
    }
    return Response.json({ address, txCount: 150, balance: "0", received: "0", sent: "0" });
  };
  for (const limit of [150, 200]) {
    const result = await queryCoreAddress(address, "mainnet", limit, undefined, fetcher);
    const ids = result.transactions.map((tx) => tx.txid);
    console.log(
      "limit, count, loaded, includes pending, includes last confirmed",
      limit,
      result.transactionCount,
      ids.length,
      ids.includes(hash(999)),
      ids.includes(hash(149)),
    );
  }
});

test("Dash Platform direction absent despite one incoming transition", async () => {
  const address = "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs";
  for (const direction of [{ incoming: true }, {}]) {
    const fetcher = async (input) => {
      const { pathname } = new URL(input);
      if (pathname.endsWith("/status"))
        return Response.json({
          network: "evo1",
          indexer: { status: "synced" },
          api: { block: { height: 100, timestamp } },
        });
      if (pathname.endsWith("/info"))
        return Response.json({
          bech32mAddress: address,
          totalTxs: 1,
          incomingTxs: 1,
          outgoingTxs: 0,
          nonce: 0,
          balance: "20",
          totalIncomingAmount: "20",
          totalOutgoingAmount: "0",
        });
      return Response.json({
        resultSet: [{ hash: hash(1), status: "SUCCESS", ...direction }],
        pagination: { total: 1 },
      });
    };
    const result = await queryPlatformAddressHistory(address, "mainnet", 20, undefined, fetcher);
    console.log(
      "direction present, incoming flag",
      "incoming" in direction,
      result.transitions[0].incoming,
    );
  }
});
