// The stablecoins of the Deriver (USDT, USDC), read from the one token table that the page reads too
// (packages/coin-protocols/src/coins/stablecoins/stablecoins.json). A stablecoin is a coin of the
// Deriver's manifest whose entries stand on the variants of other coins, its networks' own coins
// (its hosts): a build composes a token's entries only on the networks whose host coin it holds, and
// inlines only those rows, so that it names no other token or network.
import TABLE from "../packages/coin-protocols/src/coins/stablecoins/stablecoins.json" with { type: "json" };
import HOST_ADDRESSES from "../apps/key-derivation/src/workers/stablecoin-self-test-addresses.json" with { type: "json" };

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
