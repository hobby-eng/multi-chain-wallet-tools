// The stablecoins of the Deriver (USDT, USDC), read from the one token table that the page reads too
// (packages/coin-protocols/src/coins/stablecoins/stablecoins.json). A stablecoin is a coin of the
// Deriver's manifest whose entries stand on the variants of other coins, its networks' own coins
// (its hosts): a build composes a token's entries only on the networks whose host coin it holds, and
// inlines only those rows, so that it names no other token or network.
import TABLE from "../packages/coin-protocols/src/coins/stablecoins/stablecoins.json" with { type: "json" };
import HOST_ADDRESSES from "../apps/key-derivation/src/workers/stablecoin-self-test-addresses.json" with { type: "json" };
import EVM_NETWORK_TABLE from "../packages/public-data-providers/src/evm-networks.json" with { type: "json" };
import ACCOUNT_COIN_TABLE from "../packages/public-data-providers/src/account-coins.json" with { type: "json" };
import TOKEN_PROVIDER_TABLE from "../packages/public-data-providers/src/tokens/token-providers.json" with { type: "json" };
import { RECOVERY_EVM_ACCOUNT_BATCH } from "../packages/network-boundary/src/data-types.ts";
import { tokenNetworkRows } from "../packages/public-data-providers/src/tokens/token-rows.ts";
import { accountFormModule } from "./account-coins.mjs";

/** The stablecoins' manifest coin ids, in the table's order. */
export const STABLECOIN_IDS = Object.freeze(Object.keys(TABLE));

/** Whether `coin` is a stablecoin rather than a coin with keys of its own. */
export function isStablecoin(coin) {
  return Object.hasOwn(TABLE, coin);
}

/** A stablecoin's entry in the Coin menu, such as "USDT (Tether)". */
export function stablecoinLabel(token) {
  return TABLE[token].label;
}

/** The host coins of a stablecoin: the Deriver coins of its networks, each once, in table order. */
export function stablecoinHosts(token) {
  return [...new Set(TABLE[token].networks.map(({ host }) => host))];
}

/** The rows of the selected stablecoins, each with only the networks whose host coin is selected. */
export function selectedStablecoinRows(hasCoin) {
  return STABLECOIN_IDS.filter(hasCoin).map((id) => ({
    id,
    ...TABLE[id],
    networks: TABLE[id].networks.filter(({ host }) => hasCoin(host)),
  }));
}

/**
 * The known first addresses that the stablecoin self-test checks a build's entries against: those
 * of the selected host coins, and none when the build has no stablecoin.
 */
export function selectedStablecoinHostAddresses(hasCoin) {
  const hosts = new Set(
    selectedStablecoinRows(hasCoin).flatMap(({ networks }) => networks.map(({ host }) => host)),
  );
  return Object.fromEntries(Object.entries(HOST_ADDRESSES).filter(([coin]) => hosts.has(coin)));
}

// The stablecoins of the connected tools (the Activity Viewer and the Discovery Scanner): a build
// that selects a token and one of its networks reads the token's balances on that network from the
// network's own endpoint, and its history from the provider of the token provider table
// (packages/public-data-providers/src/tokens/token-providers.json). The rows come from the one
// builder the runtime uses too (token-rows.ts), and a build inlines only its selected rows and
// imports only their readers, so that it names no other token's or network's provider.

/** The networks of a stablecoin in the connected tools: their coin ids, each once, in table order. */
export function stablecoinNetworks(token) {
  return [...new Set(TABLE[token].networks.map(({ network }) => network))];
}

const TOKEN_TABLES = Object.freeze({
  tokens: TABLE,
  evm: EVM_NETWORK_TABLE,
  accounts: ACCOUNT_COIN_TABLE,
  providers: TOKEN_PROVIDER_TABLE,
  evmBatch: RECOVERY_EVM_ACCOUNT_BATCH,
});

/** Every token of the table on every network, as the connected tools read them. */
export const TOKEN_NETWORK_ROWS = Object.freeze(tokenNetworkRows(TOKEN_TABLES));

/** The token rows of a connected build: its selected tokens on its selected networks. */
export function selectedTokenRows(options) {
  return tokenNetworkRows(TOKEN_TABLES, options.hasCoin, options.hasCoin);
}

/** The module and symbol of a balance reader: tokens/balances/<api>.ts, "<API>_TOKEN_BALANCES". */
export function tokenBalanceModule(api) {
  return {
    symbol: `${api.toUpperCase().replaceAll("-", "_")}_TOKEN_BALANCES`,
    file: `packages/public-data-providers/src/tokens/balances/${api}.ts`,
  };
}

/** The module and symbol of a history reader: tokens/history/<api>.ts, "<API>_TOKEN_HISTORY". */
export function tokenHistoryModule(api) {
  return {
    symbol: `${api.toUpperCase().replaceAll("-", "_")}_TOKEN_HISTORY`,
    file: `packages/public-data-providers/src/tokens/history/${api}.ts`,
  };
}

/**
 * The module of a token network's typed address form, without a request: the EVM networks' own
 * (tokens/evm-form.ts), or the account coin's form of its api (account-forms/<api>.ts).
 */
export function tokenFormModule(form) {
  return form === "evm"
    ? {
        form,
        symbol: "EVM_TOKEN_FORM",
        file: "packages/public-data-providers/src/tokens/evm-form.ts",
      }
    : { form, ...accountFormModule(form) };
}

/**
 * The source of a token service of `rows` against the providers' modules (`module` resolves a
 * file): its imports and the expression that builds it, each row inlined, with the history readers
 * where `histories` asks for them, its paces taken from the build's shared OriginPaces `paces`.
 */
export function tokenServiceSource(rows, module, histories, paces) {
  const balances = new Map(
    rows.map(({ balance }) => [balance.api, tokenBalanceModule(balance.api)]),
  );
  const history = new Map(
    histories
      ? rows.flatMap(({ history: row }) =>
          row === undefined ? [] : [[row.api, tokenHistoryModule(row.api)]],
        )
      : [],
  );
  const readers = (map) =>
    `{ ${[...map].map(([api, { symbol }]) => `${JSON.stringify(api)}: ${symbol}`).join(", ")} }`;
  return {
    imports: [
      `import { TokenService } from ${module("packages/public-data-providers/src/tokens/token-service.ts")};`,
      ...[...balances.values(), ...history.values()].map(
        ({ symbol, file }) => `import { ${symbol} } from ${module(file)};`,
      ),
    ],
    service: `new TokenService(${JSON.stringify(rows)}, ${readers(balances)}, ${readers(history)}, ${paces})`,
  };
}

/** The origins a build's token reads reach that its networks' own reads do not: the history roots. */
export function tokenProviderOrigins(options) {
  return [
    ...new Set(
      selectedTokenRows(options).flatMap(({ history }) =>
        history === undefined ? [] : [new URL(history.endpoint).origin],
      ),
    ),
  ];
}

/**
 * The host of a row's history provider where it is a host of its own: a history read from the
 * network's own endpoint (Tron's, TON's, Hedera's, Stellar's, the XRP Ledger's) names no other.
 */
function historyHost(row) {
  if (row.history === undefined) return null;
  const host = new URL(row.history.endpoint).host;
  return host === new URL(row.balance.endpoint).host ? null : host;
}

/**
 * Refuses a built page (`text`) of the connected tool `tool` that names a token history host its
 * build did not select: each build inlines only its selected rows, so another row's host is a
 * leak. The Scanner reads no history, so it names none.
 */
export function assertSelectedTokenEndpoints(options, text, label, tool) {
  const selected = new Set(
    tool === "discovery-scanner" ? [] : selectedTokenRows(options).map(historyHost),
  );
  const leaked = [
    ...new Set(
      TOKEN_NETWORK_ROWS.map(historyHost).filter(
        (host) => host !== null && !selected.has(host) && text.includes(host),
      ),
    ),
  ];
  if (leaked.length > 0)
    throw new Error(
      `${label} names token providers its build did not select: ${leaked.join(", ")}`,
    );
}

/**
 * The graph markers of the token modules each connected tool shares, which a build without a
 * token must not hold.
 */
export const TOKEN_SHARED_MARKERS = Object.freeze({
  "discovery-scanner": Object.freeze([
    "/coins/token-holdings.ts",
    "/tokens/token-service.ts",
    "/tokens/token-facts.ts",
  ]),
  "activity-viewer": Object.freeze([
    "/activity-token.ts",
    "/tokens/token-service.ts",
    "/tokens/token-facts.ts",
  ]),
});

/**
 * The graph markers of the token readers a build did not select: each balance or history reader
 * that none of its rows uses. The Scanner reads balances only, so every history reader is absent.
 */
export function unselectedTokenMarkers(options, tool) {
  const rows = selectedTokenRows(options);
  const balances = new Set(rows.map(({ balance }) => balance.api));
  const histories = new Set(
    tool === "discovery-scanner" ? [] : rows.flatMap(({ history }) => history?.api ?? []),
  );
  return [...new Set(TOKEN_NETWORK_ROWS.map(({ balance }) => balance.api))]
    .filter((api) => !balances.has(api))
    .map((api) => `/tokens/balances/${api}.ts`)
    .concat(
      [...new Set(TOKEN_NETWORK_ROWS.flatMap(({ history }) => history?.api ?? []))]
        .filter((api) => !histories.has(api))
        .map((api) => `/tokens/history/${api}.ts`),
    );
}

/**
 * What a full Multi-Chain connected tool must hold and a Dash Community one must not: every token
 * identifier, and in the Viewer the history hosts and the attributions that Routescan and NearBlocks
 * ask for, in the Scanner the token operation.
 */
export function tokenArtifactMarkers(tool) {
  const identifiers = [...new Set(TOKEN_NETWORK_ROWS.map(({ id }) => id))];
  const viewer = tool === "activity-viewer";
  const forbidden = [
    ...identifiers,
    ...(viewer
      ? [
          ...new Set(TOKEN_NETWORK_ROWS.map(historyHost).filter((host) => host !== null)),
          "Powered by Routescan.io APIs",
          "Powered by NearBlocks.io APIs",
        ]
      : ["token.balances"]),
  ];
  return { required: forbidden, forbidden };
}
