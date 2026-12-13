// The stablecoins in the build: coins of the Multi-Chain Deriver only, admitted with a coin of one
// of their networks, composed only on the networks the build holds, and absent from the Dash
// Community Edition, its registry, its worker and its page.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BUILD_PROFILES } from "./build-profile-definitions.mjs";
import { composedSource, options } from "./composition-test-helpers.mjs";
import {
  assertKeyDerivationComposition,
  createKeyDerivationCompositionPlugin,
  selectedWorkerEntry,
} from "./key-derivation-composition.mjs";
import {
  applyKeyDerivationFeatureTemplate,
  parseKeyDerivationFeatures,
} from "./key-derivation-features.mjs";
import {
  STABLECOIN_IDS,
  selectedStablecoinHostAddresses,
  selectedStablecoinRows,
  stablecoinHosts,
} from "./stablecoins.mjs";
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";
import { ToolBuildPolicy } from "./tool-build-policy.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const multiChain = new ToolBuildPolicy("key-derivation", BUILD_PROFILES["multi-chain"]);
const dash = new ToolBuildPolicy("key-derivation", BUILD_PROFILES["dash-community"]);

describe("stablecoins in the build", () => {
  it("are coins of the Deriver's manifest only, after the coins they stand on", () => {
    expect(STABLECOIN_IDS).toEqual(["usdt", "usdc"]);
    expect(TOOL_MANIFESTS["key-derivation"].coins.slice(-2)).toEqual(["usdt", "usdc"]);
    for (const tool of ["activity-viewer", "discovery-scanner", "psbt-inspector"])
      for (const token of STABLECOIN_IDS) expect(TOOL_MANIFESTS[tool].coins).not.toContain(token);
    expect(stablecoinHosts("usdt")).toEqual(["ethereum", "tron", "solana", "near", "ton"]);
  });

  it("belong to the Multi-Chain profile and never to the Dash Community Edition", () => {
    expect(multiChain.coins()).toEqual(expect.arrayContaining(["usdt", "usdc"]));
    expect(dash.profileCoins()).toEqual(["dash"]);
    expect(dash.coins()).toEqual(["dash"]);
    expect(() => dash.coins(["dash", "usdt"])).toThrow(/only Dash/u);
    const features = parseKeyDerivationFeatures(BUILD_PROFILES["dash-community"], []);
    expect(features.coins).toEqual(["dash"]);
  });

  it("need a coin of one of their networks", () => {
    expect(() => multiChain.select(["usdt"])).toThrow(
      /"usdt" coin needs a coin of one of its networks/u,
    );
    expect(() => multiChain.select(["usdc", "bitcoin"])).toThrow(/"usdc"/u);
    expect(multiChain.select(["usdt", "tron"]).coins).toEqual(["tron", "usdt"]);
  });

  it("are composed only on the networks of the build's coins", () => {
    const rows = selectedStablecoinRows(options(["tron", "solana", "usdt"]).hasCoin);
    expect(rows.map(({ id, networks }) => [id, networks.map(({ network }) => network)])).toEqual([
      ["usdt", ["tron", "solana"]],
    ]);
    expect(selectedStablecoinHostAddresses(options(["tron", "solana", "usdt"]).hasCoin)).toEqual({
      tron: { adapterId: "tron", address: "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH" },
      solana: { adapterId: "solana", address: "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk" },
    });
    const selection = { ...options(["tron", "usdt"], ["derive"]), dashCommunity: false };
    const registry = composedSource(
      createKeyDerivationCompositionPlugin(ROOT, selection),
      "ckd:selected-coin-registry",
    );
    expect(registry).toContain("stablecoinAdapters(");
    expect(registry).toContain("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t");
    expect(registry).not.toContain("Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB");
    expect(registry).not.toContain("USDC");
    const worker = selectedWorkerEntry(ROOT, { id: "multi-chain" }, selection);
    expect(worker).toContain("startupSelfTests: [runStablecoinSelfTest]");
    expect(worker).toContain("TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH");
    expect(worker).not.toContain("HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk");
  });

  it("leave no trace in a build without them", () => {
    const selection = { ...options(["dash"], ["derive"]), dashCommunity: true };
    const plugin = createKeyDerivationCompositionPlugin(ROOT, selection);
    for (const module of ["ckd:selected-coin-registry", "ckd:selected-derivation-self-test"])
      expect(composedSource(plugin, module)).not.toMatch(/stablecoin|USDT|USDC/iu);
    expect(selectedWorkerEntry(ROOT, { id: "dash-community" }, selection)).not.toMatch(
      /stablecoin/iu,
    );
    const leaked = ["packages/coin-protocols/src/coins/stablecoins/entries.ts"];
    expect(() => assertKeyDerivationComposition(selection, leaked)).toThrow(/Stablecoin entries/u);
    const template = readFileSync(resolve(ROOT, "apps/key-derivation/src/index.html"), "utf8");
    const dashPage = applyKeyDerivationFeatureTemplate(
      template,
      parseKeyDerivationFeatures(BUILD_PROFILES["dash-community"], []),
    );
    expect(dashPage).not.toMatch(/token-network|token-fee|USDT|USDC|stablecoin/iu);
  });
});
