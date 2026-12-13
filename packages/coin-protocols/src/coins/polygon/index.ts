import { bip44CoinDerivation } from "../bip44-coin.js";
import { evmCoinKeys } from "../keccak-account.js";
import { POLYGON_PROFILES } from "./profiles.js";

/** Polygon PoS's keys: Ethereum's 0x address, chain ID 137. */
export const POLYGON_KEYS = evmCoinKeys("Polygon PoS mainnet (chain ID 137)", [
  "Polygon PoS is an EVM chain: wallets derive it at Ethereum's coin type 60, so this 0x address is also your Ethereum address. Its own coin, which pays the fees, is POL (formerly MATIC).",
]);

/** The derivation of the Polygon adapter id; undefined for another coin's. */
export function polygonDerivation(id: string) {
  return bip44CoinDerivation(POLYGON_PROFILES, () => POLYGON_KEYS, id);
}
