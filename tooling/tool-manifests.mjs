import { ACCOUNT_COIN_IDS } from "./account-coins.mjs";
import { EVM_NETWORK_IDS } from "./evm-networks.mjs";
import { PSBT_INSPECTOR_COIN_IDS } from "./psbt-inspector-coins.mjs";
import { SINGLE_KEY_COIN_IDS } from "./single-key-coins.mjs";
import { STABLECOIN_IDS } from "./stablecoins.mjs";

const manifest = (coins, features) =>
  Object.freeze({ coins: Object.freeze(coins), features: Object.freeze(features) });

/**
 * Canonical command-line composition vocabulary. Builders, matrix planning and
 * option validation import these arrays instead of maintaining parallel lists.
 * Runtime graph assertions remain beside each application because they describe
 * implementation files rather than user-selectable capabilities.
 */
export const TOOL_MANIFESTS = Object.freeze({
  // The stablecoins (tooling/stablecoins.mjs) come last: their entries stand on the other coins.
  "key-derivation": manifest(
    ["bitcoin", "dash", "ethereum", ...SINGLE_KEY_COIN_IDS, ...STABLECOIN_IDS],
    [
      "derive",
      "bip85",
      "silent-payments",
      "bip38-encrypt",
      "message-signing",
      "wallet-matcher",
      "multisig",
      "seedqr",
      "mnemocode",
      "mnemocode-cards",
      "mhfe",
      "slip39",
      "codex32",
      "sskr",
      "gordian-envelope",
    ],
  ),
  // The connected tools also read the EVM networks of the EVM network table
  // (tooling/evm-networks.mjs), the account coins of the account coin table
  // (tooling/account-coins.mjs), and the stablecoins on those of their networks a build selects
  // (tooling/stablecoins.mjs).
  "activity-viewer": manifest(
    [
      "bitcoin",
      "cardano",
      "dash",
      "ethereum",
      ...EVM_NETWORK_IDS,
      ...ACCOUNT_COIN_IDS,
      ...STABLECOIN_IDS,
    ],
    [],
  ),
  "discovery-scanner": manifest(
    [
      "bitcoin",
      "cardano",
      "dash",
      "ethereum",
      ...EVM_NETWORK_IDS,
      ...ACCOUNT_COIN_IDS,
      ...STABLECOIN_IDS,
    ],
    ["seed-discovery", "watch-only-discovery", "custom-paths"],
  ),
  // The Inspector's coins come from its coin table (tooling/psbt-inspector-coins.mjs).
  "psbt-inspector": manifest(
    [...PSBT_INSPECTOR_COIN_IDS],
    [
      "psbt-decoder",
      "script-decoder",
      "descriptor-decoder",
      "policy-builder",
      "multisig-wallet",
      "message-verification",
      "bip38-decrypt",
    ],
  ),
});
