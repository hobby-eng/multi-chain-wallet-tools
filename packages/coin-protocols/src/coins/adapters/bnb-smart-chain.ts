import { hexAddressesEqual } from "../registry-base.js";
import { bip44CoinAdapter } from "./bip44-coin.js";
import { BNB_SMART_CHAIN_PROFILES } from "../bnb-smart-chain/profiles.js";

/** BNB Smart Chain's page adapter; addresses compare without regard to EIP-55 case. */
export const BNB_SMART_CHAIN_COIN_ADAPTERS = BNB_SMART_CHAIN_PROFILES.map((profile) =>
  bip44CoinAdapter(profile, hexAddressesEqual),
);
