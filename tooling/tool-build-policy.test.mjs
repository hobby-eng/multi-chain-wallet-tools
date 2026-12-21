import { describe, expect, it } from "vitest";
import { ACCOUNT_COIN_RECOVERY_ADAPTERS } from "../apps/discovery-scanner/src/coins/account-coins.ts";
import { BITCOIN_COIN } from "../apps/discovery-scanner/src/coins/bitcoin/coin.ts";
import { CARDANO_COIN } from "../apps/discovery-scanner/src/coins/cardano/coin.ts";
import { DASH_COIN } from "../apps/discovery-scanner/src/coins/dash/coin.ts";
import { ETHEREUM_RECOVERY_ADAPTER } from "../apps/discovery-scanner/src/coins/ethereum/index.ts";
import { EVM_NETWORK_RECOVERY_ADAPTERS } from "../apps/discovery-scanner/src/coins/evm-networks.ts";
import { BUILD_PROFILES } from "./build-profiles.mjs";
import { offersCustomPaths, ToolBuildPolicy } from "./tool-build-policy.mjs";
import { parseKeyDerivationFeatures } from "./key-derivation-features.mjs";
import { isStablecoin, STABLECOIN_IDS } from "./stablecoins.mjs";
import { parseToolFeatureOptions } from "./tool-feature-options.mjs";
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";

describe("shared build admission before projection", () => {
  const policy = new ToolBuildPolicy("key-derivation", BUILD_PROFILES["multi-chain"]);
  it("refuses unknown included and excluded values through the public owner", () => {
    for (const [included, excluded] of [
      [["unknown"], []],
      [[], ["unknown"]],
    ]) {
      expect(() => policy.coins(included, excluded)).toThrow(/Unknown/u);
      expect(() => policy.features(["bitcoin"], included, excluded)).toThrow(/Unknown/u);
    }
  });
  it("normalizes aliases and retains required dependency refusals", () => {
    expect(policy.features(["bitcoin"], ["derive", "matcher"])).toEqual([
      "derive",
      "wallet-matcher",
    ]);
    for (const feature of ["mnemocode-cards", "sskr"])
      expect(() => policy.features(["bitcoin"], ["derive", feature])).toThrow(
        `The "${feature}" feature requires the "mnemocode" feature.`,
      );
    // Left out with MnemoCode where they were not asked for.
    expect(policy.features(["bitcoin"], [], ["mnemocode"])).not.toContain("sskr");
    expect(() =>
      new ToolBuildPolicy("key-derivation", BUILD_PROFILES["dash-community"]).coins(["bitcoin"]),
    ).toThrow(/only Dash/u);
  });
});

// The Scanner's local address search is gone (R64 Scanner M-1); the Deriver keeps its own
// wallet-matcher feature.
describe("the Discovery Scanner has no wallet-matcher feature", () => {
  it.each(Object.values(BUILD_PROFILES))("refuses it by name in a $id Scanner build", (profile) => {
    for (const option of ["--features", "--exclude"])
      expect(() =>
        parseToolFeatureOptions("discovery-scanner", profile, [
          option,
          "seed-discovery,wallet-matcher",
        ]),
      ).toThrow(
        `Unknown ${option} value "wallet-matcher". Expected: seed-discovery, watch-only-discovery, custom-paths.`,
      );
    expect(parseToolFeatureOptions("discovery-scanner", profile, []).selected).toEqual([
      "seed-discovery",
      "watch-only-discovery",
      "custom-paths",
    ]);
    expect(
      parseKeyDerivationFeatures(profile, ["--features", "derive,wallet-matcher"]).selected,
    ).toEqual(["derive", "wallet-matcher"]);
  });
});

// AUD-042-BLD003: custom paths are templates of a seed scan, for a coin whose scan offers them.
describe("the Discovery Scanner's custom paths", () => {
  const multiChain = BUILD_PROFILES["multi-chain"];
  const scanner = new ToolBuildPolicy("discovery-scanner", multiChain);
  /** The feature list that a Scanner build of `args` records and shows. */
  const features = (args) =>
    parseToolFeatureOptions("discovery-scanner", multiChain, args).selected;

  it("refuses them by name in a build without seed discovery", () => {
    expect(() => scanner.select(["bitcoin"], [], ["watch-only-discovery", "custom-paths"])).toThrow(
      'The "custom-paths" feature requires the "seed-discovery" feature.',
    );
  });

  it("refuses them for coins none of which offers a custom path", () => {
    for (const coins of [["tron"], ["solana", "cardano"]])
      expect(() => scanner.select(coins, [], ["seed-discovery", "custom-paths"])).toThrow(
        'The "custom-paths" feature needs Bitcoin, Dash or an EVM network.',
      );
  });

  it("leaves them out of a default feature set that cannot use them", () => {
    expect(features(["--coins", "bitcoin", "--exclude", "seed-discovery"])).toEqual([
      "watch-only-discovery",
    ]);
    expect(features(["--coins", "solana"])).toEqual(["seed-discovery"]);
    expect(features(["--coins", "cardano"])).toEqual(["seed-discovery"]);
  });

  it("keeps them in a seed scan of Bitcoin", () => {
    expect(features(["--coins", "bitcoin", "--features", "seed-discovery,custom-paths"])).toEqual([
      "seed-discovery",
      "custom-paths",
    ]);
    expect(features(["--coins", "bitcoin"])).toEqual([
      "seed-discovery",
      "watch-only-discovery",
      "custom-paths",
    ]);
    // A coin that offers them besides one that does not is enough.
    expect(features(["--coins", "solana,base"])).toContain("custom-paths");
  });

  it("names the coins whose Scanner adapters offer a custom path", () => {
    const coins = [
      BITCOIN_COIN,
      DASH_COIN,
      CARDANO_COIN,
      ETHEREUM_RECOVERY_ADAPTER,
      ...EVM_NETWORK_RECOVERY_ADAPTERS,
      ...ACCOUNT_COIN_RECOVERY_ADAPTERS,
    ];
    expect(new Set(coins.map(({ id }) => id))).toEqual(
      new Set(TOOL_MANIFESTS["discovery-scanner"].coins.filter((coin) => !isStablecoin(coin))),
    );
    for (const coin of coins)
      expect(offersCustomPaths(coin.id), coin.id).toBe("customPath" in coin);
    for (const token of STABLECOIN_IDS) expect(offersCustomPaths(token)).toBe(false);
  });
});
