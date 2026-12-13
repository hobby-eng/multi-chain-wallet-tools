import { Bip44CoinProfile } from "../bip44-coin-profile.js";

/**
 * BNB Smart Chain's profile: an EVM chain whose wallets (MetaMask, Trust Wallet, Binance Web3
 * Wallet) derive at Ethereum's coin type 60, so its 0x address is Ethereum's. BNB Chain's wallet
 * guide: "You can use any Ethereum wallet with BSC" (bnb-chain/bnb-chain.github.io
 * docs/bnb-smart-chain/developers/wallet-configuration.md, read 2026-12-13). SLIP-44's coin type
 * 9006 for BSC is not used by these wallets.
 */
export const BNB_SMART_CHAIN_PROFILES = Bip44CoinProfile.single({
  adapterId: "bnb-smart-chain",
  group: "BNB Smart Chain",
  variantLabel: "BIP44 · coin type 60",
  coinType: 60,
  branches: "address-branch",
});
