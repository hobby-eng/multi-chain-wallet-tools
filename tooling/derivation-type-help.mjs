// The "?" of the Deriver's derivation tabs, with one line per coin of the build.
import { orderCoins } from "../packages/coin-protocols/src/coins/coin-order.ts";
import { optionHelp } from "./help-markup.mjs";
import { STABLECOIN_IDS, stablecoinLabel } from "./stablecoins.mjs";

/**
 * One line per coin on its derivation tabs, by the coin's name in the Coin menu: the facts a person
 * needs to pick a tab when the "More" link cannot be opened, such as on an offline computer.
 * docs/HELP.md explains each type at length.
 */
const DERIVATION_TYPE_LINES = {
  bitcoin: {
    name: "Bitcoin",
    text: "Legacy BIP44, Nested SegWit BIP49, Native SegWit BIP84 and Taproot BIP86, whose addresses begin with 1, 3, bc1q and bc1p.",
  },
  ethereum: {
    name: "Ethereum",
    text: "EOA · BIP44 at coin type 60; the same 0x address is yours on every EVM network.",
  },
  litecoin: {
    name: "Litecoin",
    text: "Legacy, Nested SegWit and Native SegWit at coin type 2, whose addresses begin with L, M and ltc1q.",
  },
  dogecoin: { name: "Dogecoin", text: "BIP44 at coin type 3, with D… addresses." },
  "bitcoin-cash": {
    name: "Bitcoin Cash",
    text: "BIP44 at coin type 145, or at Bitcoin's coin type 0, which wallets made around the 2017 fork kept.",
  },
  zcash: {
    name: "Zcash",
    text: "Transparent BIP44 gives t1… addresses; Shielded ZIP-32 gives Orchard and Sapling addresses (u1…, zs1…).",
  },
  xrp: {
    name: "XRP",
    text: "BIP44 at coin type 144, with r… accounts; Ledger Live counts accounts with the Account field.",
  },
  tron: { name: "Tron", text: "BIP44 at coin type 195, with T… accounts." },
  "ethereum-classic": {
    name: "Ethereum Classic",
    text: "BIP44 at coin type 61; a wallet that keeps it at Ethereum's coin type 60 shows the Ethereum addresses.",
  },
  cosmos: { name: "Cosmos", text: "BIP44 at coin type 118, with cosmos1… accounts." },
  injective: {
    name: "Injective",
    text: "BIP44 at Ethereum's coin type 60, with inj1… accounts.",
  },
  solana: {
    name: "Solana",
    text: "Phantom and Solflare derive account i at m/44'/501'/i'/0', Ledger at m/44'/501'/i'.",
  },
  stellar: { name: "Stellar", text: "SEP-0005 accounts at m/44'/148'/i'." },
  near: {
    name: "NEAR",
    text: "Keys at m/44'/397'/i', and the NEAR Ledger app's at m/44'/397'/0'/0'/i'; the address is the key's implicit account.",
  },
  hedera: {
    name: "Hedera",
    text: "The Hedera SDK's Ed25519 and ECDSA keys; the network numbers the account (0.0.N) when it is created.",
  },
  cardano: {
    name: "Cardano",
    text: "Icarus for Yoroi, Lace, Daedalus, Trust Wallet and Trezor; Ledger for Ledger devices and BitBox02, always with other addresses; Icarus-Trezor for 24 words on older Trezor firmware.",
  },
  ton: {
    name: "TON",
    text: "Telegram wallet reads a TON phrase; Trust Wallet and Ledger derive TON keys from a BIP39 phrase.",
  },
  // The stablecoins have their networks' coins' tabs.
  ...Object.fromEntries(
    STABLECOIN_IDS.map((token) => [
      token,
      {
        name: stablecoinLabel(token),
        text: "Pick the Network first; the tabs are then that network's own coin's, whose address receives the token.",
      },
    ]),
  ),
  dash: {
    name: "Dash",
    text: "Core BIP44 for Dash Core and the Dash mobile wallets; the other tabs give multisig cosigner keys and Platform, identity, DashPay, masternode and shielded keys.",
  },
};

/** The "?" of the derivation tabs, with the line of each coin of this build in the Coin menu's order. */
export function derivationTypeHelp(coins) {
  return optionHelp("deriver-derivation-type", "What the derivation types are", "Derivation type", [
    "Each tab is one way wallets derive keys and addresses from the same phrase. Choose the one your wallet uses; the path below shows it.",
    ...orderCoins(
      Object.entries(DERIVATION_TYPE_LINES).filter(([coin]) => coins.has(coin)),
      ([, { name }]) => name,
    ).map(([, { name, text }]) => `<strong>${name}:</strong> ${text}`),
  ]);
}
