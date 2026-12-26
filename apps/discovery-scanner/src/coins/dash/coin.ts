// The facts of Dash that its seed and its watch-only adapters share.
import type { RecoverySectionId } from "../../types.js";
import type { RecoveryCoinFacts } from "../registry.js";
import { dashAmountUnit, getDashHistory } from "./history.js";

/** The title and the description of each section of a Dash scan. */
export const DASH_SECTIONS: Readonly<
  Record<RecoverySectionId, readonly [title: string, description: string]>
> = {
  core: ["Dash Core · L1", "BIP44 receive and change address scan"],
  legacyCore: ["Dash Core · legacy mobile", "Historical DashSync legacy account scan"],
  coinjoin: ["Dash Mobile CoinJoin · DIP9", "Mobile/DashSync CoinJoin compatibility scan"],
  providerCollateral: [
    "Dash provider collateral/holdings",
    "Masternode provider collateral/holdings scan",
  ],
  platform: ["Dash Platform addresses", "DIP17 payment address scan"],
  identity: ["Dash Platform identities", "DIP13 identity discovery"],
  shielded: ["Dash Orchard · shielded pool", "Account-wide encrypted note recovery"],
};

export const DASH_COIN: RecoveryCoinFacts = {
  id: "dash",
  getHistory: getDashHistory,
  amountUnit: dashAmountUnit,
  label: "Dash",
  networks: ["mainnet", "testnet"],
  // The progress of each section carries its title, as the report does (AUD-042-UI003).
  sectionTitles: Object.fromEntries(
    Object.entries(DASH_SECTIONS).map(([section, [title]]) => [section, title]),
  ),
  customPath: {
    description:
      "The Dash components ticked in the scan coverage are scanned too. With Dash Core off, the custom path is the only Core path checked.",
    placeholder: "m/44'/5'/0'/0/{index}",
    defaultTemplate: (network) => `m/44'/${network === "mainnet" ? 5 : 1}'/0'/0/{index}`,
    formats: [{ id: "p2pkh", label: "Dash Core · P2PKH" }],
  },
};
