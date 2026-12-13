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
  stablecoinNetworks,
  assertSelectedTokenEndpoints,
  selectedTokenRows,
  tokenProviderOrigins,
} from "./stablecoins.mjs";
import { createActivityViewerCompositionPlugin } from "./activity-viewer-composition.mjs";
import {
  discoveryNetworkRuntimeSource,
  discoveryRegistrySource,
} from "./discovery-composition.mjs";
import { parseToolFeatureOptions, selectedProviderOrigins } from "./tool-feature-options.mjs";
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";
import { findDashArtifactViolations } from "./verify-dash-community-artifacts.mjs";
import { ToolBuildPolicy } from "./tool-build-policy.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const multiChain = new ToolBuildPolicy("key-derivation", BUILD_PROFILES["multi-chain"]);
const dash = new ToolBuildPolicy("key-derivation", BUILD_PROFILES["dash-community"]);

describe("stablecoins in the build", () => {
  it("are coins of the Deriver's and the connected tools' manifests, after the coins they stand on", () => {
    expect(STABLECOIN_IDS).toEqual(["usdt", "usdc"]);
    for (const tool of ["key-derivation", "activity-viewer", "discovery-scanner"])
      expect(TOOL_MANIFESTS[tool].coins.slice(-2)).toEqual(["usdt", "usdc"]);
    for (const token of STABLECOIN_IDS)
      expect(TOOL_MANIFESTS["psbt-inspector"].coins).not.toContain(token);
    expect(stablecoinHosts("usdt")).toEqual([
      "ethereum",
      "avalanche",
      "tron",
      "solana",
      "near",
      "ton",
      "bnb-smart-chain",
    ]);
    expect(stablecoinNetworks("usdt")).toEqual([
      "ethereum",
      "avalanche",
      "tron",
      "solana",
      "near",
      "ton",
      "bnb-chain",
    ]);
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
    // The built Dash pages are scanned by the Dash Community artifact rules, which refuse the
    // picker's markup as the Multi-Chain template writes it.
    const multiPage = applyKeyDerivationFeatureTemplate(
      template,
      parseKeyDerivationFeatures(BUILD_PROFILES["multi-chain"], []),
    );
    expect(findDashArtifactViolations(multiPage)).toContain("stablecoin network picker");
    expect(findDashArtifactViolations(dashPage)).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/^stablecoin/u)]),
    );
  });
});

describe("stablecoins in the connected tools", () => {
  const parse = (tool, args, profile = "multi-chain") =>
    parseToolFeatureOptions(tool, BUILD_PROFILES[profile], args);

  it("read a token on the selected networks of it only, from their own endpoints", () => {
    const rows = selectedTokenRows(options(["base", "tron", "usdc"]));
    expect(rows.map(({ token, network }) => `${token}:${network}`)).toEqual(["usdc:base"]);
    expect(rows[0]?.balance.endpoint).toBe("https://base-rpc.publicnode.com");
  });

  it("admit only the history origins of the selected rows, in the Viewer's CSP alone", () => {
    const viewer = parse("activity-viewer", ["--coins", "base,usdc"]);
    expect(selectedProviderOrigins(viewer)).toEqual([
      "https://base-rpc.publicnode.com",
      "https://base.blockscout.com",
    ]);
    const scanner = parse("discovery-scanner", ["--coins", "base,usdc"]);
    expect(selectedProviderOrigins(scanner)).toEqual(["https://base-rpc.publicnode.com"]);
    expect(selectedProviderOrigins(parse("activity-viewer", ["--coins", "base"]))).toEqual([
      "https://base-rpc.publicnode.com",
    ]);
    expect(tokenProviderOrigins(options(STABLECOIN_IDS))).toEqual([]);
  });

  it("refuse a token without one of its networks, and leave it out of the Dash Community Edition", () => {
    expect(() => parse("activity-viewer", ["--coins", "bitcoin,usdt"])).toThrow(
      /needs one of its networks: ethereum, avalanche, tron, solana, near, ton, bnb-chain/u,
    );
    expect(() => parse("discovery-scanner", ["--coins", "usdc"])).toThrow(
      /needs one of its networks/u,
    );
    expect(parse("activity-viewer", [], "dash-community").coins).toEqual(["dash"]);
    expect(() => parse("activity-viewer", ["--coins", "dash,usdt"], "dash-community")).toThrow(
      /only Dash/u,
    );
  });

  it("compose the Viewer's token adapters and the Orchard boundary's checks from the selected rows", () => {
    const selection = options(["ethereum", "tron", "usdt"]);
    const plugin = createActivityViewerCompositionPlugin(ROOT, selection);
    const adapters = composedSource(plugin, "ckd:selected-activity-adapters");
    expect(adapters).toContain("createTokenActivityAdapter");
    expect(adapters).toContain("TRONGRID_TRC20_TOKEN_BALANCES");
    expect(adapters).toContain("ROUTESCAN_TOKEN_HISTORY");
    expect(adapters).not.toContain("SOLANA_SPL_TOKEN_BALANCES");
    expect(adapters).not.toContain("avalanche");
    const forms = composedSource(plugin, "ckd:selected-lookup-forms");
    expect(forms).toContain("tokenLookupForm(");
    expect(forms).toContain("EVM_TOKEN_FORM");
    expect(forms).not.toMatch(/fetch|token-service/u);
  });

  it("compose the Scanner's token reads into their networks' scans, without history", () => {
    const selection = options(["base", "solana", "usdc"], ["seed-discovery"]);
    const registry = discoveryRegistrySource(ROOT, selection);
    expect(registry).toContain("tokenScan(");
    expect(registry).not.toContain("blockscout");
    expect(registry).not.toMatch(/coins\/usdc\//u);
    expect(registry.match(/createAccountSeedRecoveryAdapter\(/gu)).toHaveLength(1);
    const runtime = discoveryNetworkRuntimeSource(ROOT, selection);
    expect(runtime).toContain("'token.balances': (value) => service.validateTokenBalances(value)");
    expect(
      discoveryNetworkRuntimeSource(ROOT, options(["base"], ["seed-discovery"])),
    ).not.toContain("token.balances");
  });

  it("refuse a page that names a history host of an unselected row", () => {
    const selection = options(["base", "usdc"]);
    expect(() =>
      assertSelectedTokenEndpoints(
        selection,
        "… polygon.blockscout.com …",
        "Viewer",
        "activity-viewer",
      ),
    ).toThrow(/polygon\.blockscout\.com/u);
    expect(() =>
      assertSelectedTokenEndpoints(
        selection,
        "… base.blockscout.com …",
        "Viewer",
        "activity-viewer",
      ),
    ).not.toThrow();
    expect(() =>
      assertSelectedTokenEndpoints(
        selection,
        "… base.blockscout.com …",
        "Scanner",
        "discovery-scanner",
      ),
    ).toThrow(/base\.blockscout\.com/u);
  });
});
