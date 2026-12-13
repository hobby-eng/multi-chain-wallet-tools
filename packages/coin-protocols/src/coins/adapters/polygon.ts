import { hexAddressesEqual } from "../registry-base.js";
import { bip44CoinAdapter } from "./bip44-coin.js";
import { POLYGON_PROFILES } from "../polygon/profiles.js";

/** Polygon's page adapter; addresses compare without regard to EIP-55 case. */
export const POLYGON_COIN_ADAPTERS = POLYGON_PROFILES.map((profile) =>
  bip44CoinAdapter(profile, hexAddressesEqual),
);
