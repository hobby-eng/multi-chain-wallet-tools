import { describe, expect, it } from "vitest";
import { queryCoreAddress } from "../../../../../packages/dash-network/src/public-address.ts";
import { queryPlatformAddressHistory } from "../../../../../packages/dash-network/src/platform-address-history.ts";

const CORE = "XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5";
const PLATFORM = "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs";
const json = (body) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
const missingRoute = () =>
  new Response("proxy: route missing", {
    status: 404,
    headers: { "content-type": "text/html" },
  });

describe("Provider failures stay unknown", () => {
  it("does not turn an arbitrary DashScan 404 into an exact zero balance", async () => {
    const fetcher = async (input) => {
      const path = new URL(input).pathname;
      if (path === "/status") return json({ status: "ok" });
      if (path === "/blocks") {
        return json({
          resultSet: [{ height: 2_531_735, timestamp: "2026-09-01T19:54:32.000Z" }],
        });
      }
      if (path === `/address/${CORE}`) return missingRoute();
      throw new Error(`Unexpected request ${path}`);
    };
    await expect(queryCoreAddress(CORE, "mainnet", 20, undefined, fetcher)).rejects.toThrow();
  });

  it("does not turn an arbitrary Platform Explorer 404 into empty exact history", async () => {
    const fetcher = async (input) => {
      const path = new URL(input).pathname;
      if (path === "/status") {
        return json({
          network: "evo1",
          indexer: { status: "synced", syncProgress: 100 },
          api: { block: { height: 426_096, timestamp: "2026-09-01T20:03:54.205Z" } },
        });
      }
      if (path === `/platformAddress/${PLATFORM}/info`) return missingRoute();
      throw new Error(`Unexpected request ${path}`);
    };
    await expect(
      queryPlatformAddressHistory(PLATFORM, "mainnet", 20, undefined, fetcher),
    ).rejects.toThrow();
  });
});
