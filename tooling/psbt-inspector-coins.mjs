// The PSBT Inspector's coins as its page names and offers them, in menu order (Bitcoin first, then
// by name): each coin's menu label, its message verifier's note, the menus that offer it, whether
// its descriptors are read and it has regtest, and its policy output forms. Each coin's facts are
// apps/psbt-inspector/src/coins/<id>.ts; psbt-inspector-coins.test.mjs keeps this table in step
// with them.

/** One Inspector coin of the page's menus. */
const coin = (id, name, option, facts) => Object.freeze({ id, name, option, ...facts });

export const PSBT_INSPECTOR_COINS = Object.freeze([
  coin("bitcoin", "Bitcoin", "Bitcoin", {
    verifyNote:
      "<strong>Bitcoin:</strong> BIP-322 legacy, simple, full, and proof-of-funds formats are checked by the pinned btcutil verifier; unprefixed simple signatures are accepted too.",
    wallet: true,
    descriptors: true,
    bip38: true,
    regtest: true,
    wrappers: ["p2wsh", "p2sh", "p2tr", "p2tr-musig2"],
  }),
  coin("bitcoin-cash", "Bitcoin Cash", "Bitcoin Cash", {
    verifyNote:
      "<strong>Bitcoin Cash:</strong> compact P2PKH signatures in Bitcoin's signed-message domain, as Bitcoin Cash Node and Electron Cash write them, prove the CashAddr and its legacy form.",
    wallet: true,
    descriptors: true,
    bip38: true,
    regtest: true,
    wrappers: ["p2sh"],
  }),
  coin("dash", "Dash", "Dash Core", {
    verifyNote:
      "<strong>Dash:</strong> Dash Core compact P2PKH signatures are checked with the Dash signed-message domain.",
    wallet: true,
    descriptors: true,
    bip38: true,
    regtest: false,
    wrappers: ["p2sh"],
  }),
  // Dogecoin Core has no descriptor wallet: its P2SH multisig is built in the policy builder.
  coin("dogecoin", "Dogecoin", "Dogecoin", {
    verifyNote:
      "<strong>Dogecoin:</strong> Dogecoin Core compact P2PKH signatures are checked with the Dogecoin signed-message domain.",
    wallet: false,
    descriptors: false,
    bip38: true,
    regtest: false,
    wrappers: ["p2sh"],
  }),
  coin("litecoin", "Litecoin", "Litecoin", {
    verifyNote:
      "<strong>Litecoin:</strong> Litecoin Core compact signatures of L… addresses, and BIP137 signatures of its SegWit addresses, are checked with the Litecoin signed-message domain.",
    wallet: true,
    descriptors: true,
    bip38: true,
    regtest: true,
    wrappers: ["p2wsh", "p2sh"],
  }),
]);

/** The ids of the Inspector's coins, in menu order. */
export const PSBT_INSPECTOR_COIN_IDS = Object.freeze(PSBT_INSPECTOR_COINS.map(({ id }) => id));

/**
 * The Inspector coins of a build: those of `coins` (a Set of ids), Bitcoin only in an edition with
 * the advanced PSBT tools.
 */
export function psbtInspectorCoins(profile, coins) {
  return PSBT_INSPECTOR_COINS.filter(
    ({ id }) => coins.has(id) && (id !== "bitcoin" || profile.capabilities.advancedPsbt),
  );
}

/** The chain menu of `menu` ("all", "wallet" or "bip38") over the build's Inspector `coins`. */
export function psbtChainOptions(coins, menu = "all") {
  return coins
    .filter((entry) => menu === "all" || entry[menu])
    .map(({ id, option }) => `<option value="${id}">${option}</option>`)
    .join("");
}

/** The features that serve some coins only, by the flag of the coins they serve. */
const FEATURE_FLAGS = Object.freeze({
  "bip38-decrypt": "bip38",
  "descriptor-decoder": "descriptors",
  "multisig-wallet": "wallet",
});

/** The ids of the coins an Inspector feature serves: every coin, or those of its flag. */
export function psbtFeatureCoins(feature) {
  const flag = FEATURE_FLAGS[feature];
  return PSBT_INSPECTOR_COINS.filter((entry) => flag === undefined || entry[flag]).map(
    ({ id }) => id,
  );
}

/**
 * Whether one of the Inspector `features` serves the coin `id`: a build, panel or text of those
 * features offers no coin they do not serve, as it has no operation there (AUD-041-BLD001).
 */
export function psbtServes(features, id) {
  return features.some((feature) => psbtFeatureCoins(feature).includes(id));
}

/** The entries of a build's Inspector `coins` that one of its `features` serves, in menu order. */
export function psbtServedCoins(coins, features) {
  return coins.filter(({ id }) => psbtServes(features, id));
}
