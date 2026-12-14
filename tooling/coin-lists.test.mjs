// Every coin list that the build composes shows Bitcoin first, then the other coins alphabetically:
// the Viewer's coin menu and the Inspector's chain menu. The Deriver's derivation-type help gives
// one example from the build's coins; docs/HELP.md lists every coin's types.
import { describe, expect, it } from "vitest";
import { BUILD_PROFILES, applyProfileTemplate, getToolBuild } from "./build-profiles.mjs";
import { createDiscoveryCompositionPlugin } from "./discovery-composition.mjs";
import { createKeyDerivationCompositionPlugin } from "./key-derivation-composition.mjs";

const MULTI_CHAIN = BUILD_PROFILES["multi-chain"];

/** "Bitcoin first, then alphabetical", stated independently of tooling/coin-order. */
function listOrder(names) {
  const english = new Intl.Collator("en", { sensitivity: "base" });
  const rest = names.filter((name) => name !== "Bitcoin").sort(english.compare);
  return names.includes("Bitcoin") ? ["Bitcoin", ...rest] : rest;
}

const options = (coins, features = []) => ({
  coins,
  hasCoin: (coin) => coins.includes(coin),
  has: (feature) => features.includes(feature),
});

/** The source that a composition plugin (`plugin`) loads for the virtual module `path`. */
function composedSource(plugin, path) {
  let load;
  plugin.setup({
    onResolve() {},
    onLoad(_filter, callback) {
      load = callback;
    },
  });
  return load({ path }).contents;
}

const render = (template, tool, profile = MULTI_CHAIN) =>
  applyProfileTemplate(template, profile, getToolBuild(profile, tool));

/** The menu's top level (coins and group names) and each group's coins, as the page shows them. */
function menu(html) {
  const top = [];
  const groups = new Map();
  for (const [, label, inside, option] of html.matchAll(
    /<optgroup label="([^"]+)">(.*?)<\/optgroup>|<option[^>]*>([^<]+)<\/option>/gu,
  )) {
    if (label === undefined) top.push(option);
    else {
      top.push(label);
      groups.set(
        label,
        [...inside.matchAll(/<option[^>]*>([^<]+)<\/option>/gu)].map(([, name]) => name),
      );
    }
  }
  return { top, groups };
}

describe("coin lists", () => {
  it("orders the Viewer's coin menu: Bitcoin first, then coins and groups alphabetically, Bitcoin selected", () => {
    const html = render("__ACTIVITY_COIN_CONTROL__", "activity-viewer");
    const { top, groups } = menu(html);
    expect(top).toEqual([
      "Bitcoin",
      "Cardano",
      "Dash",
      "EVM networks",
      "Other networks",
      "USDC",
      "USDT (Tether)",
    ]);
    expect(top).toEqual(listOrder(top));
    for (const coins of groups.values()) {
      expect(coins.length).toBeGreaterThan(1);
      expect(coins).toEqual(listOrder(coins));
    }
    expect(html).toContain('<option value="bitcoin" selected>Bitcoin</option>');
  });

  it("orders the Inspector's chain menu with Bitcoin first", () => {
    const names = [
      ...render("__PSBT_CHAIN_OPTIONS__", "psbt-inspector").matchAll(/<option[^>]*>([^<]+)</gu),
    ].map(([, name]) => name);
    expect(names).toEqual(["Bitcoin", "Bitcoin Cash", "Dash Core", "Dogecoin", "Litecoin"]);
    expect(names).toEqual(listOrder(names));
  });

  it("gives the derivation-type help one example from the build's own coins", () => {
    const multiChain = render("__DERIVATION_TYPE_HELP__", "key-derivation");
    expect(multiChain).toContain("Bitcoin, for example, has four");
    const dash = render(
      "__DERIVATION_TYPE_HELP__",
      "key-derivation",
      BUILD_PROFILES["dash-community"],
    );
    expect(dash).toContain("Dash, for example");
    expect(dash).not.toContain("Bitcoin");
  });

  it("orders the coins of every composed Multi-Chain build and leaves the Dash Community build without the rule", () => {
    const deriver = (selection) =>
      composedSource(
        createKeyDerivationCompositionPlugin("/workspace", selection),
        "ckd:selected-coin-registry",
      );
    for (const coins of [["dash", "bitcoin"], ["ethereum"]]) {
      const source = deriver(options(coins));
      expect(source).toMatch(/createCoinRegistry\(\[[^\]]+\], \(labels\) => orderCoins\(labels/u);
      expect(source).toContain("export { compareCoinNames } from");
      expect(source).toContain("coin-order.ts");
    }
    // The Dash Community Edition's one coin: its build names no other coin, Bitcoin included.
    const dash = deriver({ ...options(["dash"]), dashCommunity: true });
    expect(dash).not.toContain("coin-order");
    expect(dash).toContain("export function compareCoinNames() { return 0; }");
    const scanner = (coins) =>
      composedSource(
        createDiscoveryCompositionPlugin("/workspace", options(coins, ["seed-discovery"])),
        "ckd:selected-discovery-registry",
      );
    expect(scanner(["dash", "solana", "bitcoin"])).toMatch(
      /createRecoveryCoinRegistry\(orderCoins\(\[/u,
    );
    expect(scanner(["dash"])).not.toContain("coin-order");
  });
});
