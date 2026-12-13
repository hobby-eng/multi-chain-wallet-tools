import { Bip44CoinProfile } from "../bip44-coin-profile.js";

/**
 * Polygon PoS's profile: an EVM chain whose wallets (MetaMask, Trust Wallet) derive at Ethereum's
 * coin type 60, so its 0x address is Ethereum's. Its own coin is POL, which replaced MATIC as the
 * gas token on 2024-09-04 (polygon.technology, "MATIC to POL migration", read 2026-12-13); SLIP-44's
 * coin type 966 (MATIC) is not used by these wallets.
 */
export const POLYGON_PROFILES = Bip44CoinProfile.single({
  adapterId: "polygon",
  group: "Polygon",
  variantLabel: "BIP44 · coin type 60",
  coinType: 60,
  branches: "address-branch",
});
