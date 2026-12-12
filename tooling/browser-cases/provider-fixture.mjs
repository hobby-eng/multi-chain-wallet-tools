// The canned answers of the public providers that the standalone pages ask during the browser run:
// empty Bitcoin, EVM, Blockscout and Dash explorer accounts, so no run reaches a real provider.
import { EVM_NETWORKS } from "../evm-networks.mjs";

const timestamp = "2026-09-01T00:00:00.000Z";

const EVM_CHAIN_IDS = new Map(
  EVM_NETWORKS.flatMap(({ networks }) =>
    Object.values(networks).map(({ rpc, chainId }) => [
      new URL(rpc).hostname,
      `0x${chainId.toString(16)}`,
    ]),
  ),
);

/** The canned public-provider answer to a request the built pages make. */
export function providerFixture(request) {
  const url = new URL(request.url());
  if (url.hostname === "blockchain.info" && url.pathname === "/balance") {
    return Object.fromEntries(
      url.searchParams
        .get("active")
        .split("|")
        .map((address) => [address, { final_balance: 0, n_tx: 0 }]),
    );
  }
  if (["blockstream.info", "mempool.space"].includes(url.hostname)) {
    if (url.pathname.includes("/txs/chain")) return [];
    const address = url.pathname.split("/address/")[1];
    if (address)
      return {
        address,
        chain_stats: { tx_count: 0, funded_txo_sum: 0, spent_txo_sum: 0 },
        mempool_stats: { tx_count: 0 },
      };
  }
  const evmChainId = EVM_CHAIN_IDS.get(url.hostname);
  if (evmChainId !== undefined) {
    // Every EVM network's endpoint proves its own chain id, then reads zero at block 0x10.
    const query = request.postDataJSON();
    const reply = (item) => ({
      jsonrpc: "2.0",
      id: item.id,
      result:
        item.method === "eth_chainId"
          ? evmChainId
          : item.method === "eth_blockNumber"
            ? "0x10"
            : "0x0",
    });
    return Array.isArray(query) ? query.map(reply) : reply(query);
  }
  if (url.hostname.endsWith("blockscout.com")) return { items: [], next_page_params: null };
  if (url.hostname.includes("dashscan")) {
    if (url.pathname === "/addresses/info")
      return url.searchParams
        .get("addresses")
        .split(",")
        .map((address) => ({ address, balance: "0", txCount: 0 }));
    if (url.pathname.endsWith("/status")) return { status: "ok" };
    if (url.pathname.endsWith("/blocks")) return { resultSet: [{ height: 100, timestamp }] };
    if (url.pathname.endsWith("/transactions")) {
      const page = Number(url.searchParams.get("page")),
        limit = Number(url.searchParams.get("limit"));
      const rows = Array.from({ length: 150 }, (_, i) => ({
        hash: i.toString(16).padStart(64, "0"),
        timestamp,
        type: "CLASSIC",
        vIn: [],
        vOut: [],
      }));
      return {
        resultSet: rows.slice((page - 1) * limit, page * limit),
        pagination: { total: 150 },
      };
    }
    if (url.pathname.includes("/address/"))
      return {
        address: url.pathname.split("/address/")[1],
        balance: "0",
        received: "0",
        sent: "0",
        txCount: 150,
      };
  }
  throw new Error(`Unmapped request: ${url.origin}${url.pathname}`);
}
