import { bech32 } from "@scure/base";
import { bytesToHex, hash160 } from "@ckd/core/crypto.js";
import { BIP32_MAINNET_VERSIONS } from "@ckd/core/networks.js";
import { field } from "@ckd/core/types.js";
import { bip44CoinDerivation, type Bip44CoinKeys } from "../bip44-coin.js";
import type { Bip44CoinProfile } from "../bip44-coin-profile.js";
import { evmCoinKeys } from "../keccak-account.js";
import { AVALANCHE_CHAIN_ALIASES, AVALANCHE_HRP, AVALANCHE_PROFILES } from "./profiles.js";

/** The C-Chain's keys: Ethereum's 0x address, which Core and MetaMask show for it. */
const C_CHAIN_KEYS = evmCoinKeys("Avalanche C-Chain mainnet (chain ID 43114)", [
  "The Avalanche C-Chain is an EVM chain: Core and MetaMask derive it at Ethereum's coin type 60, so this 0x address is also your Ethereum address. The Fuji testnet C-Chain (chain ID 43113) uses the same address.",
]);

/** The note of the X-Chain and P-Chain tabs. */
const XP_NOTICE =
  "The X-Chain and P-Chain share these keys at coin type 9000; an address differs between them only in its X- or P- prefix. Current Core derives account a at m/44'/9000'/a'/0/i. Earlier Core versions and the old Avalanche Wallet used account 0: Core's account i is index i there, and the wallet kept change addresses on branch 1. Advanced mode shows the Fuji testnet form.";

/** The bech32 address of a key's RIPEMD-160(SHA-256) hash under `hrp`, with the chain's alias. */
function chainAddress(alias: string, hrp: string, accountBytes: Uint8Array): string {
  return `${alias}-${bech32.encode(hrp, bech32.toWords(accountBytes))}`;
}

/**
 * The keys of an X-Chain or P-Chain tab: its alias and the mainnet "avax" address, with the Fuji
 * testnet form and the account bytes in Advanced mode.
 * @help format-avalanche
 */
function chainKeys(alias: "X" | "P"): Bip44CoinKeys {
  return {
    networkLabel: `Avalanche ${alias}-Chain mainnet`,
    versions: BIP32_MAINNET_VERSIONS,
    notices: [XP_NOTICE],
    address: (publicKey) => {
      const accountBytes = hash160(publicKey);
      return {
        address: chainAddress(alias, AVALANCHE_HRP.mainnet, accountBytes),
        details: [
          field(
            "fujiAddress",
            "Fuji testnet address",
            chainAddress(alias, AVALANCHE_HRP.fuji, accountBytes),
          ),
          field("accountBytes", "Address bytes (hex)", bytesToHex(accountBytes)),
        ],
      };
    },
  };
}

/** The keys of one of Avalanche's tabs. */
export function avalancheKeys(profile: Bip44CoinProfile): Bip44CoinKeys {
  const alias = AVALANCHE_CHAIN_ALIASES[profile.adapterId];
  return alias === undefined ? C_CHAIN_KEYS : chainKeys(alias);
}

/** The derivation of an Avalanche adapter id; undefined for another coin's. */
export function avalancheDerivation(id: string) {
  return bip44CoinDerivation(AVALANCHE_PROFILES, avalancheKeys, id);
}
