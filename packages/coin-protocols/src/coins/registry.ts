// @help concept-curve-table
import { orderCoins } from "./coin-order.js";
import { MULTI_CHAIN_COIN_ADAPTERS } from "./multi-chain-registry-profile.js";
import { createCoinRegistry } from "./registry-base.js";
import { stablecoinAdapters } from "./stablecoins/entries.js";
import { STABLECOINS } from "./stablecoins/table.js";

export type {
  AddressBranches,
  BranchControl,
  CoinAdapter,
  CoinDerivationInput,
  CoinFamily,
  CoinFieldRoles,
  CoinJoinBranches,
  CoinJoinPathPreview,
  CoinJoinSupport,
  CoinLimits,
  CoinRegistry,
  ControlOption,
} from "./registry-base.js";

/** The order of the coin lists that this build's pages compose from other sources (coin-order.ts). */
export { compareCoinNames } from "./coin-order.js";

// The Coin menu's order (coin-order.ts): the families by name, each family's variants as registered.
// The stablecoins' entries stand on the variants of their networks' coins.
export const {
  COIN_ADAPTERS,
  COIN_FAMILIES,
  getAdapterFamilyId,
  getCoinAdapter,
  getCoinFamily,
  getDefaultCoinAdapter,
} = createCoinRegistry(
  [...MULTI_CHAIN_COIN_ADAPTERS, ...stablecoinAdapters(STABLECOINS, MULTI_CHAIN_COIN_ADAPTERS)],
  (labels) => orderCoins(labels, (label) => label),
);
