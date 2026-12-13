// Live check of the stablecoin reads (USDT, USDC) on every network of the token table, run by a
// maintainer on a network-connected machine, never in CI: `pnpm test:tokens:live`. For each token
// on each network it reads, through the readers the tools ship (allTokensService), the balance of
// one public address and, where the network has a history provider, its transfer history: the
// token contract, mint, issuer or treasury itself, or a well-known public address (vitalik.eth on
// the EVM networks, an exchange's Solana wallet). It sends Origin: null with every request, as a
// page opened from a file and the Scanner's Network Worker send it, and checks that each answer
// allows that origin (access-control-allow-origin), without which a page cannot read it. No amount
// is asserted, since anyone can send to these addresses; a history that reaches its page limit is
// reported as partial, not as a failure. Base's and Polygon's Blockscout answer clients that are
// not browsers with a Cloudflare challenge (HTTP 403) and serve browsers: their histories are
// reported as skipped here, to be checked from a browser (the Viewer's own lookups). It prints one
// line per read and exits 1 when a read fails or an answer does not allow the origin, 0
// otherwise. Optional arguments name the networks to check (such as `pnpm test:tokens:live base`).
import { withNodeModule } from "../../../tooling/node-module.mjs";

/** The public address each network's reads look up, in the form its lookups take. */
const PUBLIC_ADDRESSES = Object.freeze({
  // vitalik.eth, a well-known public address.
  ethereum: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  arbitrum: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  optimism: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  base: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  polygon: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  avalanche: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  "bnb-chain": "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  // USDT's TRC-20 contract, which receives the token too.
  tron: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
  // A public exchange wallet that holds USDC in its associated token account.
  solana: "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9",
  // USDC's NEAR contract account, an implicit account.
  near: "17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1",
  // USDT's jetton master, which owns a jetton wallet of its own.
  ton: "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs",
  // USDC's treasury account on Hedera.
  hedera: "0.0.439909",
  // USDC's issuer on Stellar.
  stellar: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
  // Bitstamp's well-known XRP Ledger wallet: an issuer's own lines with itself are not a holding.
  xrp: "rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B",
  // USDC's MultiVM contract on Injective, as the inj1… account of its 20 bytes.
  injective: "0xa00C59fF5a080D2b954d0c75e46E22a0c371235a",
});

const ORIGIN = "null";
/** Hosts that challenge clients that are not browsers, whose 403 is a skip here. */
const BROWSER_ONLY_HOSTS = Object.freeze(["base.blockscout.com", "polygon.blockscout.com"]);

/** fetch with Origin: null, refusing an answer that does not allow that origin. */
function originFetch(problems) {
  const send = globalThis.fetch;
  return async (input, init = {}) => {
    const headers = new Headers(init.headers);
    headers.set("origin", ORIGIN);
    const response = await send(input, { ...init, headers });
    if (response.status === 403 && BROWSER_ONLY_HOSTS.includes(new URL(String(input)).host))
      return response;
    const allowed = response.headers.get("access-control-allow-origin");
    if (allowed !== "*" && allowed !== ORIGIN)
      problems.push(`${new URL(String(input)).host} allows origin ${allowed ?? "none"}`);
    return response;
  };
}

await withNodeModule(
  {
    contents:
      "export { allTokensService, TOKEN_NETWORKS } from './packages/public-data-providers/src/tokens/token-networks.ts';",
  },
  async ({ allTokensService, TOKEN_NETWORKS }) => {
    const chosen = new Set(process.argv.slice(2));
    const problems = [];
    globalThis.fetch = originFetch(problems);
    const service = allTokensService();
    let failed = 0;
    for (const facts of TOKEN_NETWORKS) {
      if (chosen.size > 0 && !chosen.has(facts.network)) continue;
      const what = `${facts.symbol} on ${facts.name}`.padEnd(28);
      const typed = PUBLIC_ADDRESSES[facts.network];
      const address = service.lookup(facts, typed);
      try {
        if (address === null) throw new Error("the public address is not one of the network");
        const started = performance.now();
        const view = await service.balances(facts.token, facts.network, "mainnet", [address]);
        const [entry] = view.entries;
        let line = `${what} balance ${entry.balance} (10^-${view.decimals}), used ${entry.used}`;
        if (service.readsHistory(facts)) {
          const history = await service.history(facts.token, facts.network, "mainnet", address);
          line += ` · history ${history.status}, ${history.transactionCount ?? "?"} transactions, ${history.source}`;
        } else line += " · no history provider";
        console.log(`${line} · ${Math.round(performance.now() - started)} ms`);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        const host = facts.history === undefined ? "" : new URL(facts.history.endpoint).host;
        if (BROWSER_ONLY_HOSTS.includes(host) && message.includes("HTTP status 403")) {
          console.log(`${what} SKIPPED: ${host} challenges clients that are not browsers`);
          continue;
        }
        failed += 1;
        console.log(`${what} FAILED: ${message}`);
      }
    }
    for (const problem of new Set(problems)) console.log(`CORS: ${problem}`);
    if (failed > 0 || problems.length > 0) process.exitCode = 1;
  },
);
