// The stablecoins in a composed Discovery Scanner (tooling/discovery-composition.mjs): each selected
// network's token scan in the vault, the token.balances operation in the Network Worker with the
// balance readers of the selected rows, and the modules a build without them refuses. The Scanner
// reads token balances only, so its rows carry no history provider.
import { resolve } from "node:path";
import {
  selectedTokenRows,
  TOKEN_SHARED_MARKERS,
  tokenServiceSource,
  unselectedTokenMarkers,
} from "./stablecoins.mjs";

/** The token scans of a network: its tokens' module, which each network's adapter is given. */
export const TOKEN_SCAN = Object.freeze([
  "tokenScan",
  "apps/discovery-scanner/src/coins/token-holdings.ts",
]);

/** The token rows of a Scanner build, each without its history provider. */
function scannerTokenRows(options) {
  return selectedTokenRows(options).map(({ history: _history, ...row }) => row);
}

/**
 * The source of the token scan of the network `coin` in a build of `options`, its rows inlined, or
 * null where the build reads no token on it.
 */
export function tokenScanOf(options, coin) {
  const rows = scannerTokenRows(options).filter(({ network }) => network === coin);
  return rows.length === 0 ? null : `${TOKEN_SCAN[0]}(${JSON.stringify(rows)})`;
}

/** The Network Worker's token service, or null where the build reads no token. */
export function tokenNetworkService(root, options) {
  const rows = scannerTokenRows(options);
  if (rows.length === 0) return null;
  const { imports, service } = tokenServiceSource(
    rows,
    (file) => JSON.stringify(resolve(root, file)),
    false,
    "paces",
  );
  return {
    imports,
    setup: [`const tokens = ${service};`],
    methods: [
      "tokenBalances(token, coin, network, addresses, signal) { return tokens.balances(token, coin, network, addresses, signal); }",
      "validateTokenBalances(value) { tokens.validatePayload(value); }",
    ],
  };
}

/**
 * The validator and dispatch of token.balances, or null where the build reads no token: the token
 * service of the selected rows refuses what it would refuse, before any request.
 */
export function tokenNetworkRuntime(options) {
  if (scannerTokenRows(options).length === 0) return null;
  return {
    validators: [`'token.balances': (value) => service.validateTokenBalances(value)`],
    cases: [
      `case 'token.balances': return service.tokenBalances(request.payload.token, request.payload.coin, request.payload.network, request.payload.addresses, signal);`,
    ],
  };
}

/**
 * Refuses `normalized` inputs that lack a selected token's balance reader or the modules the
 * tokens share, or hold an unselected reader or any history reader.
 */
export function assertDiscoveryTokenModules(options, normalized, requireInput) {
  const tokens = selectedTokenRows(options);
  const shared = TOKEN_SHARED_MARKERS["discovery-scanner"];
  for (const { balance } of tokens) requireInput("tokens", `/tokens/balances/${balance.api}.ts`);
  if (tokens.length > 0) for (const marker of shared) requireInput("tokens", marker);
  const absent = [
    ...unselectedTokenMarkers(options, "discovery-scanner"),
    ...(tokens.length > 0 ? [] : shared),
  ];
  const leaked = normalized.filter((input) => absent.some((marker) => input.includes(marker)));
  if (leaked.length)
    throw new Error(
      `Discovery Scanner excluded tokens or their readers, but their modules remain:\n${leaked.join("\n")}`,
    );
}
