// One harmless GET to every fixed provider endpoint that the built tools ask, reporting every answer
// that is a redirect (3xx) with its Location. The tools refuse every redirect
// (PROVIDER_REQUEST_POLICY in packages/network-boundary/src/bounded-fetch.ts), so an endpoint that
// redirects their requests fails in them and belongs at its final URL. The requests go as the tools
// send theirs, without cookies or a referrer, except that a redirect is read instead of refused.
// Only a 2xx answer shows that an endpoint answers the tools' request without a redirect: a refused
// or failed one (4xx, 5xx) shows nothing about that, so it counts as inconclusive, as an endpoint
// that cannot be reached does.
//
// A JSON-RPC endpoint is asked twice: the GET, and the read-only call that the tools POST to it
// first. The POST decides, since it is what the tools send; some operators send a browser's GET of
// an RPC address to a web page, which the tools never request.
//
// The endpoints come from the tools' own tables, and every origin that a build's CSP or fetch
// allowlist admits has a check here, or the run is refused. It asks one path per origin, so it
// finds a host or a scheme that moved, not a route that moved within its origin. The inputs are
// public: the first addresses of the public test phrase "abandon … about" that the tests and smoke
// checks use, or a status endpoint where the fixtures hold no address (Bitcoin testnet). Cardano's
// Demeter endpoint is left out: it answers only with a person's key. The stablecoins' history
// providers are asked for the first EVM account's or NEAR account's transfers of the token; two of
// them (BROWSER_ONLY_HOSTS) answer a client that is not a browser with a Cloudflare challenge
// (403) and serve browsers, so their 403 is reported as such and does not fail the run.
//
// Usage: node tooling/live-check-provider-redirects.mjs
// Exit status: 0 when every endpoint answers the tools' request with 2xx and no redirect; 1 when
// one redirects it, answers it outside 2xx, or cannot be reached.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { PROVIDER_REQUEST_POLICY } from "../packages/network-boundary/src/bounded-fetch.ts";
import DASH_ENDPOINTS from "../packages/dash-network/src/dash-endpoints.json" with { type: "json" };
import { ACCOUNT_COINS } from "./account-coins.mjs";
import { BUILD_PROFILES } from "./build-profiles.mjs";
import { CARDANO_PROVIDER } from "./cardano-provider.mjs";
import { EVM_NETWORKS } from "./evm-networks.mjs";
import { withNodeModule } from "./node-module.mjs";
import { TOKEN_NETWORK_ROWS } from "./stablecoins.mjs";
import { parseToolFeatureOptions, selectedProviderOrigins } from "./tool-feature-options.mjs";

// m/44'/0'/0'/0/0 and m/44'/60'/0'/0/0 of the public test phrase (multi-chain-service.test.ts,
// account-coin-readers.test.ts).
const BITCOIN_ADDRESS = "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA";
const EVM_ADDRESS = "0x9858EfFD232B4033E47d90003D41EC34EcaEda94";
// Each account coin's first address of the public test phrase (account-coin-readers*.test.ts), and
// for Hedera the account the network gives its first key.
const ACCOUNT_FIXTURES = Object.freeze({
  solana: "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk",
  xrp: "rHsMGQEkVNJmpGWs8XUBoTBiAAbwxZN5v3",
  stellar: "GB3JDWCQJCWMJ3IILWIGDTQJJC5567PGVEVXSCVPEQOTDN64VJBDQBYX",
  near: "5510e2b44cae6eb807e3e0e45d579dda058c274abcba15e5cb84636f5d1ee412",
  tron: "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH",
  cosmos: "cosmos19rl4cm2hmr8afy4kldpxz3fka4jguq0auqdal4",
  injective: "inj1npvwllfr9dqr8erajqqr6s0vxnk2ak55re90dz",
  hedera: "0.0.163372",
  ton: "UQAzWZa6nM5mJev91wGc7VCSfBoIsYRqKJpV78N8Add9-RKY",
});
// The first call of the EVM account service (evm-service.ts), in its batch.
const EVM_CHAIN_ID_CALL = Object.freeze([
  { jsonrpc: "2.0", id: "chainId", method: "eth_chainId", params: [] },
]);
const cosmosAccount = (row, address) => ({
  url: `${row.endpoint}/cosmos/auth/v1beta1/accounts/${address}`,
});
/**
 * The first request of each account coin api's provider module
 * (packages/public-data-providers/src/account-coins/), with the coin's fixture: a URL to GET, or
 * for a JSON-RPC api its endpoint and the read-only call the module POSTs there first.
 */
const ACCOUNT_REQUESTS = Object.freeze({
  "solana-rpc": (row, address) => ({
    url: row.endpoint,
    call: [
      {
        jsonrpc: "2.0",
        id: "accounts",
        method: "getMultipleAccounts",
        params: [[address], { encoding: "base64", dataSlice: { offset: 0, length: 0 } }],
      },
    ],
  }),
  xrpl: (row, address) => ({
    url: row.endpoint,
    call: { method: "account_info", params: [{ account: address, ledger_index: "validated" }] },
  }),
  "near-rpc": (row, address) => ({
    url: row.endpoint,
    call: {
      jsonrpc: "2.0",
      id: "account",
      method: "query",
      params: { request_type: "view_account", finality: "final", account_id: address },
    },
  }),
  horizon: (row, address) => ({ url: `${row.endpoint}/accounts/${address}` }),
  trongrid: (row, address) => ({ url: `${row.endpoint}/v1/accounts/${address}` }),
  "cosmos-rest": cosmosAccount,
  "injective-rest": cosmosAccount,
  "hedera-mirror": (row, address) => ({
    url: `${row.endpoint}/api/v1/accounts/${address}?transactions=false`,
  }),
  toncenter: (row, address) => ({
    url: `${row.endpoint}/api/v3/walletInformation?address=${encodeURIComponent(address)}&use_v2=true`,
  }),
});
// The paths that the pinned Dash SDK (@dashevo/wasm-sdk, in its WebAssembly) asks the quorum hosts
// in trusted mode, the only mode the tools use. Its verified mode asks `/proofs` as well.
const DASH_QUORUM_PATHS = Object.freeze(["/masternodes", "/quorums", "/previous"]);
/**
 * The first request of each token history api whose origin is not an account coin's own
 * (packages/public-data-providers/src/tokens/history/), with a public fixture.
 */
const TOKEN_HISTORY_REQUESTS = Object.freeze({
  routescan: (row) =>
    `${row.history.endpoint}?module=account&action=tokentx&contractaddress=${row.id}&address=${EVM_ADDRESS.toLowerCase()}&page=1&offset=1&sort=asc`,
  blockscout: (row) =>
    `${row.history.endpoint}/addresses/${EVM_ADDRESS.toLowerCase()}/token-transfers?type=ERC-20&token=${row.id}`,
  nearblocks: (row) =>
    `${row.history.endpoint}/v3/accounts/${ACCOUNT_FIXTURES.near}/ft-txns?contract=${row.id}&limit=1`,
});
/** Hosts that challenge a client that is not a browser (Cloudflare) and serve browsers. */
export const BROWSER_ONLY_HOSTS = Object.freeze(["base.blockscout.com", "polygon.blockscout.com"]);
const TIMEOUT_MS = 20_000;
const PAUSE_MS = 300;

/** The endpoints of bitcoin-service.ts, which is TypeScript with module imports: bundled for Node. */
export function bitcoinEndpoints() {
  return withNodeModule(
    {
      contents:
        'export { BITCOIN_BLOCKCYPHER_ENDPOINTS, BITCOIN_ENDPOINTS, BITCOIN_MAINNET_BALANCE_ENDPOINT, BITCOIN_MAINNET_MULTIADDR_ENDPOINT } from "./packages/public-data-providers/src/bitcoin-service.ts";',
    },
    (module) => ({ ...module }),
  );
}

/**
 * Every origin that a canonical Activity Viewer or Discovery Scanner of either edition asks, but
 * Cardano's Demeter endpoint: it answers only with a person's key.
 */
export function admittedOrigins() {
  const origins = new Set();
  for (const profile of Object.values(BUILD_PROFILES))
    for (const tool of ["activity-viewer", "discovery-scanner"])
      for (const origin of selectedProviderOrigins(parseToolFeatureOptions(tool, profile, [])))
        if (origin !== CARDANO_PROVIDER.origin) origins.add(origin);
  return origins;
}

/** The Bitcoin checks, with the endpoints of `bitcoin` (bitcoinEndpoints()). */
function bitcoinChecks(bitcoin) {
  return [
    ...bitcoin.BITCOIN_ENDPOINTS.mainnet.map(({ label, url }) => ({
      label: `${label} mainnet`,
      url: `${url}/address/${BITCOIN_ADDRESS}`,
    })),
    // No Bitcoin testnet address is among the fixtures: the API's status of its chain tip.
    ...bitcoin.BITCOIN_ENDPOINTS.testnet.map(({ label, url }) => ({
      label: `${label} testnet`,
      url: `${url}/blocks/tip/height`,
    })),
    {
      label: "Blockchain.info balance",
      url: `${bitcoin.BITCOIN_MAINNET_BALANCE_ENDPOINT}?active=${BITCOIN_ADDRESS}`,
    },
    {
      label: "Blockchain.info multiaddr",
      url: `${bitcoin.BITCOIN_MAINNET_MULTIADDR_ENDPOINT}?active=${BITCOIN_ADDRESS}&n=0`,
    },
    {
      label: "BlockCypher mainnet",
      url: `${bitcoin.BITCOIN_BLOCKCYPHER_ENDPOINTS.mainnet}/${BITCOIN_ADDRESS}/balance`,
    },
    // The status of BlockCypher's testnet chain, for the same reason.
    {
      label: "BlockCypher testnet",
      url: bitcoin.BITCOIN_BLOCKCYPHER_ENDPOINTS.testnet.replace(/\/addrs$/u, ""),
    },
  ];
}

/**
 * One check per fixed provider endpoint, `{ label, url, call? }`, with the Bitcoin endpoints of
 * `bitcoin` (bitcoinEndpoints()); `call` is the JSON-RPC body that the tools POST to `url`.
 * Refuses a set that misses an admitted origin or names another one.
 */
export function providerChecks(bitcoin, admitted = admittedOrigins()) {
  const checks = bitcoinChecks(bitcoin);
  for (const row of EVM_NETWORKS)
    for (const [network, chain] of Object.entries(row.networks)) {
      checks.push({
        label: `${row.label} ${network} JSON-RPC`,
        url: chain.rpc,
        call: EVM_CHAIN_ID_CALL,
      });
      if (chain.history !== undefined)
        checks.push({
          label: `${row.label} ${network} Blockscout`,
          url: `${chain.history}/addresses/${EVM_ADDRESS.toLowerCase()}`,
        });
    }
  for (const row of ACCOUNT_COINS) {
    const request = ACCOUNT_REQUESTS[row.api];
    const address = ACCOUNT_FIXTURES[row.id];
    if (request === undefined || address === undefined)
      throw new Error(`No live check is written for ${row.id} (api ${row.api}).`);
    checks.push({ label: `${row.label} (${row.api})`, ...request(row, address) });
  }
  // Each token history provider on an origin of its own, once per origin; the others are the
  // account coins' own endpoints, checked above.
  const tokenOrigins = new Set();
  for (const row of TOKEN_NETWORK_ROWS) {
    const request = row.history === undefined ? undefined : TOKEN_HISTORY_REQUESTS[row.history.api];
    if (request === undefined) continue;
    const url = request(row);
    if (tokenOrigins.has(new URL(url).origin)) continue;
    tokenOrigins.add(new URL(url).origin);
    checks.push({
      label: `${row.symbol} on ${row.name} history (${row.history.api})`,
      url,
      ...(BROWSER_ONLY_HOSTS.includes(new URL(url).host) ? { browserOnly: true } : {}),
    });
  }
  for (const [name, label] of [
    ["dashScan", "DashScan"],
    ["platformExplorer", "Platform Explorer"],
  ])
    for (const [network, origin] of Object.entries(DASH_ENDPOINTS[name]))
      checks.push({ label: `${label} ${network}`, url: `${origin}/status` });
  for (const [network, origin] of Object.entries(DASH_ENDPOINTS.quorums))
    for (const path of DASH_QUORUM_PATHS)
      checks.push({ label: `Dash quorums ${network} ${path}`, url: `${origin}${path}` });
  const checked = new Set(checks.map(({ url }) => new URL(url).origin));
  const unchecked = [...admitted].filter((origin) => !checked.has(origin));
  const unknown = [...checked].filter((origin) => !admitted.has(origin));
  if (unchecked.length > 0 || unknown.length > 0)
    throw new Error(
      `The live checks do not match the admitted provider origins: unchecked ${unchecked.join(", ") || "none"}; not admitted ${unknown.join(", ") || "none"}.`,
    );
  return checks;
}

/**
 * What one answer says: a 2xx answer, a redirect with its Location, or an inconclusive status (a
 * refused or failed request, which does not show how the endpoint answers the tools).
 */
export function outcomeOf(response) {
  const { status } = response;
  if (status >= 200 && status < 300) return { kind: "answer", status };
  if (status >= 300 && status < 400)
    return { kind: "redirect", status, location: response.headers.get("location") };
  return { kind: "inconclusive", status };
}

/** Why a request got no answer: the error, with the cause's code (DNS, TLS, reset) when it has one. */
export function failureOf(cause) {
  if (!(cause instanceof Error)) return String(cause);
  const code = cause.cause?.code;
  return code === undefined ? cause.message : `${cause.message} (${code})`;
}

/** Sends one request for `url` as the tools send theirs, except that a redirect is read. */
async function send(url, init = {}) {
  try {
    const response = await fetch(url, {
      ...init,
      ...PROVIDER_REQUEST_POLICY,
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.body?.cancel();
    return outcomeOf(response);
  } catch (cause) {
    return { kind: "unreachable", error: failureOf(cause) };
  }
}

function describe(outcome) {
  if (outcome.kind === "redirect")
    return `REDIRECT ${outcome.status} to ${outcome.location ?? "(no Location)"}`;
  if (outcome.kind === "inconclusive") return `${outcome.status}, INCONCLUSIVE: refused or failed`;
  return outcome.kind === "answer"
    ? `${outcome.status}, no redirect`
    : `UNREACHABLE: ${outcome.error}`;
}

/** The GET of `check`, and for a JSON-RPC endpoint the tools' POST, which decides. */
async function probe(check) {
  const get = await send(check.url);
  if (check.call === undefined) return { verdict: get, lines: [`GET: ${describe(get)}`] };
  await delay(PAUSE_MS);
  const post = await send(check.url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(check.call),
  });
  const method = [check.call].flat()[0].method;
  return {
    verdict: post,
    getOnly: get.kind === "redirect" && post.kind === "answer",
    lines: [`GET: ${describe(get)}`, `POST ${method} (the tools' request): ${describe(post)}`],
  };
}

async function main() {
  const checks = providerChecks(await bitcoinEndpoints());
  console.log(
    `Provider redirect check, ${new Date().toISOString()}: ${checks.length} endpoints, one GET each and the tools' POST to each JSON-RPC endpoint.`,
  );
  const counts = {
    answer: 0,
    redirect: 0,
    inconclusive: 0,
    unreachable: 0,
    getOnly: 0,
    challenged: 0,
  };
  for (const [index, check] of checks.entries()) {
    if (index > 0) await delay(PAUSE_MS);
    const { verdict, getOnly, lines } = await probe(check);
    // A browser-only host's challenge says nothing about a browser's request: not a failure.
    const challenged =
      check.browserOnly === true && verdict.kind === "inconclusive" && verdict.status === 403;
    counts[challenged ? "challenged" : verdict.kind] += 1;
    if (challenged)
      lines.push("Cloudflare challenge of a client that is not a browser: check from a browser");
    if (getOnly) counts.getOnly += 1;
    console.log(
      [check.label, `  URL ${check.url}`, ...lines.map((line) => `  ${line}`)].join("\n"),
    );
  }
  console.log(
    `Summary (the tools' requests): ${counts.answer} answered without a redirect, ${counts.redirect} redirected, ${counts.inconclusive} refused or failed (inconclusive), ${counts.unreachable} unreachable, ${counts.challenged} challenged as not a browser; ${counts.getOnly} JSON-RPC endpoints redirect a GET only.`,
  );
  if (counts.redirect + counts.inconclusive + counts.unreachable > 0) process.exitCode = 1;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await main();
