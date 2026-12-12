import { describe, expect, it } from "vitest";
import {
  assertPsbtComposition,
  createPsbtCompositionPlugin,
  selectedSelfTestSource,
} from "./psbt-inspector-composition.mjs";

function options(coins, features) {
  return { hasCoin: (coin) => coins.includes(coin), has: (feature) => features.includes(feature) };
}

const ALL = [
  "psbt-decoder",
  "script-decoder",
  "descriptor-decoder",
  "policy-builder",
  "multisig-wallet",
  "message-verification",
  "bip38-decrypt",
];

describe("the Inspector's self-test composition", () => {
  it("brings a Dash-only build Dash checks only, the slow ones in the full self-test", () => {
    const source = selectedSelfTestSource("/workspace", options(["dash"], ALL));
    expect(source.imports.join("\n")).not.toContain("self-test-bitcoin");
    expect(source.startup).toEqual([
      "dashPsbtDecoder",
      "dashScriptDecoder",
      "dashPolicyBuilder",
      "dashMultisigWallet",
      "dashMessageVerification",
      "dashDescriptorDecoder",
    ]);
    expect(source.full).toEqual(["dashBip38Decrypt"]);
  });

  it("brings each feature's checks with the feature only", () => {
    const source = selectedSelfTestSource("/workspace", options(["bitcoin"], ["script-decoder"]));
    expect(source.startup).toEqual(["bitcoinScriptDecoder"]);
    expect(source.full).toEqual([]);
    expect(source.imports.join("\n")).not.toContain("self-test-dash");
  });
});

/** What the composition plugin answers when `importer` imports `path`, as esbuild asks it. */
function resolved(features, path, importer) {
  const resolvers = [];
  createPsbtCompositionPlugin("/workspace", options(["bitcoin"], features)).setup({
    onResolve: (filter, callback) => resolvers.push([filter.filter, callback]),
    onLoad: () => undefined,
  });
  const [, callback] = resolvers.find(([filter]) => filter.test(path));
  return callback({ path, importer: `/workspace/apps/psbt-inspector/src/${importer}` });
}

describe("the policy engine follows both features that compile policies (R63 M-1)", () => {
  const STUB = { path: "./policy.js", namespace: "ckd-disabled-psbt" };
  const walletInputs = [
    "apps/psbt-inspector/src/multisig-wallet-feature.ts",
    "apps/psbt-inspector/src/multisig-wallet.ts",
    "apps/psbt-inspector/src/policy.ts",
  ];

  it("gives the wallet the real policy engine without the Policy Builder", () => {
    // undefined: esbuild resolves the real module.
    expect(resolved(["multisig-wallet"], "./policy.js", "multisig-wallet.ts")).toBeUndefined();
    expect(
      resolved(["psbt-decoder", "multisig-wallet"], "./policy.js", "self-test-bitcoin.ts"),
    ).toBeUndefined();
    expect(resolved(["multisig-wallet"], "./preimage.js", "policy-builder-feature.ts")).toEqual({
      path: "./preimage.js",
      namespace: "ckd-disabled-psbt",
    });
    expect(resolved(["psbt-decoder"], "./policy.js", "multisig-wallet.ts")).toEqual(STUB);
  });

  it("requires the policy engine in a wallet build and refuses it without both features", () => {
    const wallet = options(["bitcoin"], ["multisig-wallet"]);
    expect(() => assertPsbtComposition(wallet, walletInputs)).not.toThrow();
    expect(() => assertPsbtComposition(wallet, walletInputs.slice(0, 2))).toThrow(
      "PSBT Inspector selected multisig-wallet, but /policy.ts is absent from the bundle graph.",
    );
    expect(() =>
      assertPsbtComposition(wallet, [...walletInputs, "apps/psbt-inspector/src/preimage.ts"]),
    ).toThrow("PSBT Inspector excluded policy-builder, but its modules remain:");
    expect(() =>
      assertPsbtComposition(options(["bitcoin"], ["script-decoder"]), [
        "apps/psbt-inspector/src/script-decoder-feature.ts",
        "apps/psbt-inspector/src/script-decoder.ts",
        "apps/psbt-inspector/src/script.ts",
        "apps/psbt-inspector/src/policy.ts",
      ]),
    ).toThrow(
      "PSBT Inspector excluded policy-builder and multisig-wallet, but the policy engine remains:\napps/psbt-inspector/src/policy.ts",
    );
  });
});
