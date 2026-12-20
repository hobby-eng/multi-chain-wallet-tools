import { readFileSync } from "node:fs";
import { posix, win32 } from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertDashOnlyGraph,
  BUILD_PROFILES,
  applyProfileTemplate,
  getToolBuild,
  profileArtifacts,
  releaseArtifactPath,
} from "./build-profiles.mjs";

describe("build profiles", () => {
  it("places Multi-Chain artifacts in their edition directory", () => {
    expect(profileArtifacts(BUILD_PROFILES["multi-chain"])).toEqual([
      "multi-chain-edition/activity-viewer/Wallet_Activity_Viewer.html",
      "multi-chain-edition/discovery-scanner/Wallet_Discovery_Scanner.html",
      "multi-chain-edition/key-derivation/Wallet_Key_Derivation_Tool.html",
      "multi-chain-edition/psbt-inspector/PSBT_Multisig_Inspector.html",
    ]);
  });

  it("uses active builder metadata and Dash Community filenames", () => {
    const profile = BUILD_PROFILES["dash-community"];
    expect(profileArtifacts(profile)).toEqual([
      "dash-community-edition/activity-viewer/Dash_Community_Activity_Viewer.html",
      "dash-community-edition/discovery-scanner/Dash_Community_Discovery_Scanner.html",
      "dash-community-edition/key-derivation/Dash_Community_Key_Derivation_Tool.html",
      "dash-community-edition/psbt-inspector/Dash_Community_PSBT_Multisig_Inspector.html",
    ]);
    const builders = {
      "key-derivation": "apps/key-derivation/scripts/build-key-derivation-html.mjs",
      "activity-viewer": "apps/activity-viewer/scripts/build-activity-viewer-html.mjs",
      "discovery-scanner": "apps/discovery-scanner/scripts/build-discovery-scanner-html.mjs",
    };
    for (const [toolId, buildScript] of Object.entries(builders)) {
      for (const edition of Object.values(BUILD_PROFILES)) {
        const tool = getToolBuild(edition, toolId);
        expect(tool.buildScript).toBe(buildScript);
        // AUD-024-ARC005: composed entries have no inactive app entry-point metadata.
        expect(tool).not.toHaveProperty("entryPoint");
        expect(tool).not.toHaveProperty("workerEntryPoint");
      }
    }
    expect(getToolBuild(profile, "psbt-inspector")).toMatchObject({
      entryPoint: "apps/psbt-inspector/src/app.ts",
      artifactName: "Dash_Community_PSBT_Multisig_Inspector.html",
      buildScript: "apps/psbt-inspector/scripts/build-psbt-inspector-html.mjs",
    });
  });

  it.each([
    // The canonical Inspector reads five chains, which its passport names, not its top bar.
    ["multi-chain", "Multi-Chain Wallet Tools", ""],
    ["dash-community", "Dash Community Edition", ""],
  ])("heads each %s page with its brand and the tool's name", (id, brand, chains) => {
    const profile = BUILD_PROFILES[id];
    const names = {
      "key-derivation": "Key Derivation Tool",
      "activity-viewer": "Activity Viewer",
      "discovery-scanner": "Discovery Scanner",
      "psbt-inspector": `PSBT & Multisig Inspector${chains}`,
    };
    for (const [toolId, name] of Object.entries(names)) {
      const source = readFileSync(
        new URL(`../apps/${toolId}/src/index.html`, import.meta.url),
        "utf8",
      );
      const header = /<header class="hero">[\s\S]*?<\/header>/u.exec(source)[0];
      const rendered = applyProfileTemplate(header, profile, getToolBuild(profile, toolId));
      const title = /<h1 class="topbar-title">([\s\S]*?)<\/h1>/u.exec(rendered)[1];
      const text = title
        .replaceAll(/<[^>]*>/gu, "")
        .replaceAll("&amp;", "&")
        .replaceAll(/\s+/gu, " ")
        .trim();
      expect(text, toolId).toBe(`${brand}/ ${name}`);
      // Only the Dash Community Edition shows the Dash mark.
      expect(title.includes("<svg"), toolId).toBe(id === "dash-community");
    }
  });

  it("omits the recovery coin selector only from Dash Community HTML", () => {
    const template = "<main>__RECOVERY_COIN_FIELD__</main>";
    const multi = applyProfileTemplate(
      template,
      BUILD_PROFILES["multi-chain"],
      getToolBuild(BUILD_PROFILES["multi-chain"], "discovery-scanner"),
    );
    const dash = applyProfileTemplate(
      template,
      BUILD_PROFILES["dash-community"],
      getToolBuild(BUILD_PROFILES["dash-community"], "discovery-scanner"),
    );
    expect(multi).toContain('id="recovery-coin"');
    expect(dash).toBe("<main></main>");
  });

  it("keeps the activity coin selector in Multi-Chain with Bitcoin selected", () => {
    const template = "<main>__ACTIVITY_COIN_CONTROL__</main>";
    const multi = applyProfileTemplate(
      template,
      BUILD_PROFILES["multi-chain"],
      getToolBuild(BUILD_PROFILES["multi-chain"], "activity-viewer"),
    );
    const dash = applyProfileTemplate(
      template,
      BUILD_PROFILES["dash-community"],
      getToolBuild(BUILD_PROFILES["dash-community"], "activity-viewer"),
    );
    expect(multi).toContain('id="viewer-coin"');
    expect(multi).toContain('value="bitcoin" selected');
    expect(dash).toBe("<main></main>");
  });

  it("rejects current and future non-Dash modules from Dash build graphs", () => {
    expect(() =>
      assertDashOnlyGraph(
        [
          "packages/coin-protocols/src/coins/registry-base.ts",
          "packages/coin-protocols/src/coins/adapters/dash.ts",
          "packages/coin-protocols/src/coins/dash/core.ts",
          "packages/coin-protocols/src/coins/message-signing.ts",
          "packages/coin-protocols/src/coins/dash/message-signing.ts",
          "apps/discovery-scanner/src/coins/registry.ts",
          "apps/discovery-scanner/src/coins/dash/platform-scanner.ts",
          "packages/recovery-backup/src/mnemocode-reencoding.ts",
          "packages/recovery-backup/src/self-test-mnemocode-cards.ts",
          "packages/recovery-backup/src/mnemocode-heirs.ts",
          "packages/recovery-backup/src/sskr-groups.ts",
          "packages/recovery-mnemocode-wasm/generated/dash-community/key-derivation/mnemocode.wasm",
          "packages/recovery-mnemocode-wasm/generated/multi-chain/discovery-scanner/mnemocode.js",
          "packages/recovery-backup/src/mhfe-input-text.ts",
          "packages/recovery-backup/src/mhfe-repair-choices.ts",
        ],
        "fixture",
      ),
    ).not.toThrow();
    for (const input of [
      "packages/coin-protocols/src/coins/adapters/bitcoin.ts",
      "packages/coin-protocols/src/coins/bitcoin/message-signing.ts",
      "packages/recovery-mnemocode-wasm/generated/multi-chain/key-derivation/mnemocode.wasm",
      "packages/recovery-mnemocode-wasm/generated/future-edition/key-derivation/mnemocode.wasm",
      "packages/coin-protocols/src/coins/adapters/future-coin.ts",
      "packages/coin-protocols/src/coins/future-coin/index.ts",
      "packages/coin-protocols/src/coins/registry.ts",
      "apps/discovery-scanner/src/coins/ethereum/index.ts",
      "apps/discovery-scanner/src/coins/future-coin/index.ts",
      "packages/public-data-providers/src/multi-chain-service.ts",
      "packages/public-data-providers/src/future-provider.ts",
      "packages/secret-boundary/src/future-network-bridge.ts",
      "packages/network-boundary/src/future-generic-request.ts",
      "packages/secret-vault/src/future-wallet-runtime.ts",
      "packages/wallet-recovery/src/future-coin.ts",
    ]) {
      expect(() => assertDashOnlyGraph([input], "fixture")).toThrow("outside the Dash allowlist");
    }
  });
});

it("admits the three coin-neutral Matcher owners by exact path only", () => {
  for (const name of ["matcher-plan", "matcher-scope", "matcher-secrets"]) {
    const input = `packages/wallet-recovery/src/${name}.ts`;
    expect(() => assertDashOnlyGraph([input], "Matcher")).not.toThrow();
    expect(() => assertDashOnlyGraph([`${input}.backup`], "Matcher")).toThrow(
      "outside the Dash allowlist",
    );
  }
});

it("admits the coin-neutral recovery route while refusing neighbouring unknown paths", () => {
  const input = "packages/wallet-recovery/src/recovery-source.ts";
  expect(() => assertDashOnlyGraph([input], "Recovery source")).not.toThrow();
  for (const outside of [`${input}.backup`, input.replace("source.ts", "source-extra.ts")]) {
    expect(() => assertDashOnlyGraph([outside], "Recovery source")).toThrow(
      "outside the Dash allowlist",
    );
  }
});

// SHA256SUMS and profileArtifacts name an artifact with "/" between its folders; the verifier finds
// it under dist/ with the platform's own separator (AUD-039-BLD002). Windows also reads "\\" as a
// separator and "C:" as a drive, so those names leave dist only there.
describe.each([
  ["POSIX", posix, "/work/dist", []],
  ["Windows", win32, "C:\\work\\dist", ["multi-chain-edition/a\\x.html", "C:/x.html"]],
])("the path of a release artifact with %s paths", (_, paths, dist, platformRefusals) => {
  it("is each artifact of both editions under dist, part by part", () => {
    for (const profile of Object.values(BUILD_PROFILES))
      for (const name of profileArtifacts(profile))
        expect(releaseArtifactPath(dist, name, paths)).toBe(paths.join(dist, ...name.split("/")));
  });

  it("refuses a name whose parts do not lead back to it from dist", () => {
    for (const name of [
      "../multi-chain-edition/x.html",
      "multi-chain-edition/../x.html",
      "multi-chain-edition/./x.html",
      "multi-chain-edition//x.html",
      "/multi-chain-edition/x.html",
      ...platformRefusals,
    ])
      expect(() => releaseArtifactPath(dist, name, paths), name).toThrow(
        `Unsafe release artifact name: ${name}`,
      );
  });
});
