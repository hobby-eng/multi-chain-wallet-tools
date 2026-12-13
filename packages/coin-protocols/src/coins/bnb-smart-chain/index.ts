import { bip44CoinDerivation } from "../bip44-coin.js";
import { evmCoinKeys } from "../keccak-account.js";
import { BNB_SMART_CHAIN_PROFILES } from "./profiles.js";

/** BNB Smart Chain's keys: Ethereum's 0x address, chain ID 56. */
export const BNB_SMART_CHAIN_KEYS = evmCoinKeys("BNB Smart Chain mainnet (chain ID 56)", [
  "BNB Smart Chain is an EVM chain: wallets derive it at Ethereum's coin type 60, so this 0x address is also your Ethereum address. The old BNB Beacon Chain's bnb1… addresses are not derived.",
]);

/** The derivation of the BNB Smart Chain adapter id; undefined for another coin's. */
export function bnbSmartChainDerivation(id: string) {
  return bip44CoinDerivation(BNB_SMART_CHAIN_PROFILES, () => BNB_SMART_CHAIN_KEYS, id);
}
