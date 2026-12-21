import { isAccountCoin } from "./account-coins.mjs";
import { isEvmCoin } from "./evm-networks.mjs";

/**
 * Whether the Discovery Scanner scans `coin` from seed phrases only: an account coin, or Cardano,
 * whose scan reads its stake keys. Neither has a public-key scan.
 */
export function scannedFromSeedOnly(coin) {
  return isAccountCoin(coin) || coin === "cardano";
}

/**
 * Whether the Discovery Scanner's seed scan of `coin` takes custom paths: Bitcoin's, Dash's and every
 * EVM network's adapter has them (their `customPath`), the account coins' and Cardano's none.
 */
export function offersCustomPaths(coin) {
  return coin === "bitcoin" || coin === "dash" || isEvmCoin(coin);
}

/**
 * What a feature needs, by tool: the features it builds on, and where it serves some coins only,
 * those coins with their names. The profile's defaults leave out a feature whose needs a build
 * lacks; a named one is refused (AUD-042-BLD003).
 */
const FEATURE_NEEDS = Object.freeze({
  "key-derivation": {
    // MnemoCode makes the cards and the SSKR panel's shares.
    "mnemocode-cards": { features: ["mnemocode"] },
    sskr: { features: ["mnemocode"] },
  },
  "discovery-scanner": {
    // Custom paths are templates of a seed scan, of a coin whose scan takes them.
    "custom-paths": {
      features: ["seed-discovery"],
      coins: { serves: offersCustomPaths, names: "Bitcoin, Dash or an EVM network" },
    },
  },
});

/** The coins of `coins` that the Scanner scans: all but the stablecoins, read within their networks. */
function scanTargets(coins) {
  return coins.filter((coin) => !isStablecoin(coin));
}

/**
 * Whether `toolId` is a connected tool (the Activity Viewer, the Discovery Scanner), which reads a
 * stablecoin on the endpoints of its networks; the Deriver's stablecoins stand on their hosts'
 * entries instead.
 */
function readsTokensOnNetworks(toolId) {
  return toolId === "activity-viewer" || toolId === "discovery-scanner";
}
import { messageSigningCoinsOf } from "./message-signing-coins.mjs";
import {
  isStablecoin,
  STABLECOIN_IDS,
  stablecoinHosts,
  stablecoinNetworks,
} from "./stablecoins.mjs";
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";
import { psbtFeatureCoins, psbtServes } from "./psbt-inspector-coins.mjs";
import { bip38CoinNames, bip38ResultIds } from "./bip38-encrypt-coins.mjs";

class InvalidBuildSelection extends Error {}

/** Whether any of `coins` signs messages (tooling/message-signing-coins.mjs). */
function signsMessages(coins) {
  return messageSigningCoinsOf((coin) => coins.includes(coin)).length > 0;
}

/** Owns profile, coin and feature legality for parsers and matrix planning. */
export class ToolBuildPolicy {
  #toolId;
  #profile;
  #definition;

  constructor(toolId, profile) {
    this.#definition = TOOL_MANIFESTS[toolId];
    if (this.#definition === undefined)
      throw new Error(`No selective-build definition exists for ${toolId}.`);
    this.#toolId = toolId;
    this.#profile = profile;
  }

  get definition() {
    return this.#definition;
  }

  normalize(names, option) {
    const coins = option === "--coins" || option === "--exclude-coins";
    const allowed = coins ? this.#definition.coins : this.#definition.features;
    const aliases =
      !coins && this.#toolId === "key-derivation"
        ? { matcher: "wallet-matcher", silent: "silent-payments" }
        : {};
    return names.map((name) => {
      const normalized = Object.hasOwn(aliases, name) ? aliases[name] : name;
      if (!allowed.includes(normalized))
        throw new InvalidBuildSelection(
          `Unknown ${option} value "${name}". Expected: ${allowed.join(", ")}.`,
        );
      return normalized;
    });
  }

  profileCoins() {
    return this.#profile.id === "dash-community" ? ["dash"] : this.#definition.coins;
  }

  coins(included = [], excluded = []) {
    included = this.normalize(included, "--coins");
    excluded = this.normalize(excluded, "--exclude-coins");
    const selected = new Set(included.length > 0 ? included : this.profileCoins());
    for (const coin of excluded) selected.delete(coin);
    this.#admitCoins([...selected]);
    return this.#definition.coins.filter((coin) => selected.has(coin));
  }

  #admitCoins(coins) {
    this.normalize(coins, "--coins");
    if (coins.length === 0)
      throw new InvalidBuildSelection(`Select at least one coin for ${this.#toolId}.`);
    if (this.#profile.id === "dash-community" && coins.some((coin) => coin !== "dash"))
      throw new InvalidBuildSelection(
        "Dash Community builds may include only Dash. Use --profile multi-chain for the general design.",
      );
  }

  defaultFeatures(coins) {
    return this.#definition.features.filter((feature) => {
      // Public-key scans need a coin that has them; an account coin and Cardano have none.
      if (this.#toolId === "discovery-scanner" && feature === "watch-only-discovery")
        return !scanTargets(coins).every(scannedFromSeedOnly);
      // An Inspector feature that serves some coins only comes with one of them.
      if (this.#toolId === "psbt-inspector")
        return psbtFeatureCoins(feature).some((coin) => coins.includes(coin));
      if (this.#toolId !== "key-derivation") return true;
      if (feature === "silent-payments")
        return this.#profile.capabilities.bitcoinSilentPayments && coins.includes("bitcoin");
      if (feature === "message-signing") return signsMessages(coins);
      if (feature === "bip38-encrypt")
        return bip38ResultIds((coin) => coins.includes(coin)).length > 0;
      if (feature === "multisig") return coins.includes("bitcoin") || coins.includes("dash");
      return true;
    });
  }

  /**
   * The coins of `coins` that `features` can scan: a Discovery Scanner without seed-discovery
   * leaves out the account coins and Cardano, which it scans from seed phrases only, a connected
   * tool a stablecoin none of whose networks is left, and the Inspector a coin that none of its
   * features serves.
   */
  scannableCoins(coins, features) {
    const scanned =
      this.#toolId !== "discovery-scanner" || features.includes("seed-discovery")
        ? coins
        : coins.filter((coin) => !scannedFromSeedOnly(coin));
    if (this.#toolId === "key-derivation") return scanned;
    // A build without features keeps its coins, so that admission names the missing feature.
    if (this.#toolId === "psbt-inspector" && features.length > 0)
      return scanned.filter((coin) => psbtServes(features, coin));
    // A connected tool reads a stablecoin on its networks: one without them is left out too.
    return scanned.filter(
      (coin) =>
        !isStablecoin(coin) ||
        stablecoinNetworks(coin).some((network) => scanned.includes(network)),
    );
  }

  /**
   * Each stablecoin of `coins` with each of its networks among them, the smallest builds that read
   * a token: in a connected tool only, the Deriver's stablecoins needing a host coin instead.
   */
  stablecoinPairs(coins) {
    if (!readsTokensOnNetworks(this.#toolId)) return [];
    return STABLECOIN_IDS.filter((token) => coins.includes(token)).flatMap((token) =>
      stablecoinNetworks(token)
        .filter((network) => coins.includes(network))
        .map((network) => [network, token]),
    );
  }

  /**
   * The coins and features of a build's options: coins left to the profile's defaults drop those
   * the features cannot scan, while named coins are kept, so that a request the features cannot
   * serve is refused rather than shrunk.
   */
  select(includedCoins = [], excludedCoins = [], included = [], excluded = []) {
    const coins = this.coins(includedCoins, excludedCoins);
    const features = this.#chosenFeatures(coins, included, excluded);
    const selected = includedCoins.length > 0 ? coins : this.scannableCoins(coins, features);
    if (selected.length === 0)
      throw new InvalidBuildSelection(
        `No coin left for ${this.#toolId}: ${coins.join(", ")} ${coins.length === 1 ? "is" : "are"} scanned from seed phrases only, which needs the seed-discovery feature.`,
      );
    this.admit(selected, features);
    return { coins: selected, features };
  }

  features(coins, included = [], excluded = []) {
    const ordered = this.#chosenFeatures(coins, included, excluded);
    this.admit(coins, ordered);
    return ordered;
  }

  /**
   * The features `included` names, else the profile's defaults, without those `excluded` names,
   * and without a feature not named whose needs the build lacks; admission refuses a named one.
   */
  #chosenFeatures(coins, included, excluded) {
    included = this.normalize(included, "--features");
    excluded = this.normalize(excluded, "--exclude");
    const selected = new Set(included.length > 0 ? included : this.defaultFeatures(coins));
    for (const feature of excluded) selected.delete(feature);
    // Deleting the entry being visited leaves the iteration over the rest intact.
    for (const feature of selected)
      if (!included.includes(feature) && this.#unmetNeed(feature, selected, coins) !== undefined)
        selected.delete(feature);
    return this.#definition.features.filter((feature) => selected.has(feature));
  }

  /** Why `feature` cannot be built with the features `selected` and `coins`; none when it can. */
  #unmetNeed(feature, selected, coins) {
    const needs = FEATURE_NEEDS[this.#toolId]?.[feature];
    if (needs === undefined) return undefined;
    const missing = needs.features.find((need) => !selected.has(need));
    if (missing !== undefined) return `The "${feature}" feature requires the "${missing}" feature.`;
    if (needs.coins !== undefined && !coins.some(needs.coins.serves))
      return `The "${feature}" feature needs ${needs.coins.names}.`;
    return undefined;
  }

  admit(coins, features) {
    this.#admitCoins(coins);
    this.normalize(features, "--features");
    const selected = new Set(features);
    const refuse = (message) => {
      throw new InvalidBuildSelection(message);
    };
    for (const feature of features) {
      const unmet = this.#unmetNeed(feature, selected, coins);
      if (unmet !== undefined) refuse(unmet);
    }
    if (this.#toolId === "key-derivation") {
      // A stablecoin's entries stand on its networks' coins: it needs one of them.
      for (const token of STABLECOIN_IDS.filter((coin) => coins.includes(coin))) {
        const hosts = stablecoinHosts(token);
        if (!hosts.some((host) => coins.includes(host)))
          refuse(`The "${token}" coin needs a coin of one of its networks: ${hosts.join(", ")}.`);
      }
      if (!selected.has("derive"))
        refuse(
          'The base "derive" feature is required by the Key Derivation Tool and cannot be excluded.',
        );
      if (
        selected.has("silent-payments") &&
        (!this.#profile.capabilities.bitcoinSilentPayments || !coins.includes("bitcoin"))
      )
        refuse(
          'The "silent-payments" feature requires Bitcoin in the general multi-chain profile.',
        );
      if (
        selected.has("bip38-encrypt") &&
        bip38ResultIds((coin) => coins.includes(coin)).length === 0
      )
        refuse(`BIP38 encryption requires ${bip38CoinNames()}.`);
      if (selected.has("message-signing") && !signsMessages(coins))
        refuse("Message signing needs a coin with a message-signing standard.");
      if (selected.has("multisig") && !coins.includes("bitcoin") && !coins.includes("dash"))
        refuse('The "multisig" feature requires Bitcoin or Dash.');
    }
    if (readsTokensOnNetworks(this.#toolId))
      // A stablecoin is read on its networks: it needs one of them.
      for (const token of STABLECOIN_IDS.filter((coin) => coins.includes(coin))) {
        const networks = stablecoinNetworks(token);
        if (!networks.some((network) => coins.includes(network)))
          refuse(`The "${token}" coin needs one of its networks: ${networks.join(", ")}.`);
      }
    if (this.#toolId === "discovery-scanner") {
      if (!selected.has("seed-discovery") && !selected.has("watch-only-discovery"))
        refuse("Discovery Scanner requires seed-discovery, watch-only-discovery, or both.");
      // An account coin and Cardano are scanned from a phrase only; a single address belongs to
      // the Viewer.
      const seedOnly = coins.filter(scannedFromSeedOnly);
      if (seedOnly.length > 0 && !selected.has("seed-discovery"))
        refuse(
          `Discovery Scanner scans these coins (${seedOnly.join(", ")}) from seed phrases only: add seed-discovery or leave them out with --exclude-coins.`,
        );
      if (seedOnly.length === scanTargets(coins).length && selected.has("watch-only-discovery"))
        refuse(
          "Discovery Scanner watch-only-discovery needs a coin with public-key scans; the account coins and Cardano have none.",
        );
    }
    if (this.#toolId === "psbt-inspector" && features.length === 0)
      refuse("PSBT Inspector requires at least one workflow feature.");
    if (this.#toolId === "psbt-inspector") {
      for (const feature of features) {
        const served = psbtFeatureCoins(feature);
        if (!served.some((coin) => coins.includes(coin)))
          refuse(`The PSBT Inspector's "${feature}" feature needs one of: ${served.join(", ")}.`);
      }
      // A named coin that no feature serves would sit in the page with nothing to do there.
      const unserved = coins.filter((coin) => !psbtServes(features, coin));
      if (unserved.length > 0)
        refuse(
          `No selected PSBT Inspector feature serves ${unserved.join(", ")}: add one that does, such as psbt-decoder or script-decoder, or leave ${unserved.length === 1 ? "it" : "them"} out with --exclude-coins.`,
        );
    }
  }

  isLegal(coins, features) {
    try {
      this.admit(coins, features);
      return true;
    } catch (error) {
      if (error instanceof InvalidBuildSelection) return false;
      throw error;
    }
  }
}
