import { describe, expect, it } from "vitest";
import { BUILD_PROFILES } from "./build-profiles.mjs";
import { ToolBuildPolicy } from "./tool-build-policy.mjs";
import { parseKeyDerivationFeatures } from "./key-derivation-features.mjs";
import { parseToolFeatureOptions } from "./tool-feature-options.mjs";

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
