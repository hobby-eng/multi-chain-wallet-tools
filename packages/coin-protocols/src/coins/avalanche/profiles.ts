// Avalanche's three chains as the Deriver's tabs. Sources, read 2026-12-13:
// - SLIP-44 registers coin type 9000 for AVAX (satoshilabs/slips slip-0044.md).
// - Core and the Avalanche Wallet derive the C-Chain, an EVM chain, at Ethereum's
//   m/44'/60'/a'/0/i, and the X-Chain and P-Chain, which share their keys, at m/44'/9000'/a'/c/i
//   (ava-labs/core-vm-modules packages/avalanche-module and evm-module build-derivation-path.ts;
//   ava-labs/avalanche-wallet src/js/wallets/MnemonicWallet.ts AVA_ACCOUNT_PATH, with change
//   addresses on branch 1); the Ledger Avalanche app accepts only these two roots
//   (LedgerHQ/app-avalanche docs/APDUSPEC.md).
// - An X-Chain or P-Chain address is the chain's alias, "-", and bech32 (BIP-173) of
//   RIPEMD-160(SHA-256(compressed public key)) under the network's prefix, "avax" on mainnet and
//   "fuji" on the Fuji testnet (ava-labs/avalanchejs src/utils/address.ts, src/crypto/secp256k1.ts,
//   src/constants/networkIDs.ts; build.avax.network "Cryptographic Primitives").
import { Bip44CoinProfile } from "../bip44-coin-profile.js";

/** The variants of the Coin menu's Avalanche entry; the C-Chain, whose 0x address is Ethereum's, opens first. */
const CHAINS = [
  {
    chain: "c",
    variantLabel: "C-Chain · coin type 60",
    coinType: 60,
    branches: "address-branch",
  },
  {
    chain: "x",
    variantLabel: "X-Chain · coin type 9000",
    coinType: 9000,
    branches: "receive-change",
  },
  {
    chain: "p",
    variantLabel: "P-Chain · coin type 9000",
    coinType: 9000,
    branches: "receive-change",
  },
] as const;

/**
 * Avalanche's profiles: the C-Chain at Ethereum's coin type 60, the X-Chain and P-Chain at coin
 * type 9000 with Receive and Change tabs.
 * @help coin-avalanche-c-chain
 * @help coin-avalanche-x-chain
 * @help coin-avalanche-p-chain
 */
export const AVALANCHE_PROFILES: readonly Bip44CoinProfile[] = Object.freeze(
  CHAINS.map(
    ({ chain, ...facts }) =>
      new Bip44CoinProfile({
        ...facts,
        adapterId: `avalanche-${chain}-chain`,
        group: "Avalanche",
        outputType: "",
        purpose: 44,
        defaultVariant: chain === "c",
      }),
  ),
);

/**
 * The alias that names the chain of an X-Chain or P-Chain address, by adapter id; the C-Chain's
 * address is the 0x address and has none.
 */
export const AVALANCHE_CHAIN_ALIASES: Readonly<Record<string, "X" | "P">> = Object.freeze({
  "avalanche-x-chain": "X",
  "avalanche-p-chain": "P",
});

/** The bech32 prefixes of X-Chain and P-Chain addresses on mainnet and on the Fuji testnet. */
export const AVALANCHE_HRP = Object.freeze({ mainnet: "avax", fuji: "fuji" });

/**
 * An X-Chain or P-Chain address split into its alias ("X" or "P", in either case; undefined
 * without one) and its bech32 part. Another alias, such as "C-", stays in the bech32 part, which
 * then decodes as no Avalanche address.
 */
export function splitChainAlias(address: string): {
  readonly alias: "X" | "P" | undefined;
  readonly bech32: string;
} {
  const alias = /^([XP])-/iu.exec(address)?.[1]?.toUpperCase();
  return alias === "X" || alias === "P"
    ? { alias, bech32: address.slice(2) }
    : { alias: undefined, bech32: address };
}
