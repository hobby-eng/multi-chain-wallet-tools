import { DASH_COINJOIN_PATHS, DASH_COINJOIN_PROTOCOL } from "@ckd/coins/dash/profiles.js";
import type { RecoveryNetwork } from "../../types.js";
import { familyScan } from "./transparent-family-scanner.js";

const { external, internal } = DASH_COINJOIN_PROTOCOL.branches;

/** The DIP9 CoinJoin chain `branch` of `account` on `network`: the Deriver's own layout. */
function coinJoinChain(network: RecoveryNetwork, account: number, branch: number): string {
  return DASH_COINJOIN_PATHS.branchPath({ network, account, branch });
}

/**
 * The DIP9 CoinJoin chains of `account` on `network` as the scan derives them, for the preview
 * beside their settings (AUD-042-UI002). Throws for an account outside the BIP32 index range.
 */
export function coinJoinPreview(network: RecoveryNetwork, account: number): string {
  return `external ${coinJoinChain(network, account, external)}/i · internal ${coinJoinChain(network, account, internal)}/i`;
}

export const scanDashCoinJoin = familyScan((config) => {
  return {
    id: "coinjoin",
    title: "Dash Mobile CoinJoin · DIP9",
    familyLabel: "Dash Mobile CoinJoin · DIP9",
    description:
      "Scans the released mobile/DashSync DIP9 CoinJoin compatibility chains. Dash Core desktop CoinJoin outputs remain covered by the always-on BIP44 receive/change scan.",
    proofLabel: "DIP9 mobile compatibility P2PKH scan",
    branches: [
      {
        key: "external",
        label: "External mobile/DashSync",
        count: config.coinJoinExternalCount,
        pathPrefix: () => coinJoinChain(config.network, config.account, external),
      },
      {
        key: "internal",
        label: "Internal defensive compatibility",
        count: config.coinJoinInternalCount,
        pathPrefix: () => coinJoinChain(config.network, config.account, internal),
      },
    ].filter(({ count }) => count > 0),
  };
});
