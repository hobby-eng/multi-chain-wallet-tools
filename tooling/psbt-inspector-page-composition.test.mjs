// The Inspector page of a build, composed from the same functions and in the same order as
// apps/psbt-inspector/scripts/build-psbt-inspector-html.mjs: the build profile, the selected coins
// and features, the profile template, then the composition template.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyProfileTemplate, getToolBuild, parseBuildProfile } from "./build-profiles.mjs";
import { applyPsbtCompositionTemplate } from "./psbt-inspector-composition.mjs";
import { parseToolFeatureOptions } from "./tool-feature-options.mjs";

const SOURCE = readFileSync(
  new URL("../apps/psbt-inspector/src/index.html", import.meta.url),
  "utf8",
);

/** The page markup that `pnpm build:html -- --tool psbt-inspector ...args` starts from. */
function inspectorPage(...args) {
  const command = ["--tool", "psbt-inspector", ...args];
  const profile = parseBuildProfile(command);
  const options = parseToolFeatureOptions("psbt-inspector", profile, command);
  const tool = getToolBuild(profile, "psbt-inspector");
  return applyPsbtCompositionTemplate(
    applyProfileTemplate(SOURCE, profile, tool, options),
    options,
  );
}

/** The option values of the select `id`, in page order. */
function optionValues(page, id) {
  const select = page.match(new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`, "u"));
  if (select === null) throw new Error(`No select #${id}.`);
  return [...select[1].matchAll(/<option value="([^"]*)"/gu)].map(([, value]) => value);
}

const PRESETS = [
  "locked-multisig",
  "htlc",
  "staged-recovery",
  "delayed-recovery",
  "delayed-recovery-multisig",
  "backup-committee",
  "decaying-multisig",
  "expanding-multisig",
  "escalating-recovery",
];

describe("the Inspector's Bitcoin-only controls follow the build's coins (R64 M-1)", () => {
  it("offers a Multi-Chain build without Bitcoin the Dash controls only", () => {
    const page = inspectorPage("--profile", "multi-chain", "--coins", "dash");
    expect(optionValues(page, "builder-wrapper")).toEqual(["p2sh"]);
    expect(optionValues(page, "wallet-wrapper")).toEqual(["p2sh"]);
    expect(optionValues(page, "policy-mode")).toEqual(PRESETS);
    expect(page).not.toContain('id="custom-miniscript-field"');
    expect(page).not.toContain('id="custom-miniscript"');
    expect(page).not.toContain("__PSBT_CUSTOM_MINISCRIPT_FIELDS");
    for (const id of ["psbt-chain", "builder-chain", "wallet-chain", "verify-chain"])
      expect(optionValues(page, id), id).toEqual(["dash"]);
    // Signet and Regtest are Bitcoin's networks.
    for (const id of ["psbt-network", "builder-network", "wallet-network"])
      expect(optionValues(page, id), id).toEqual(["mainnet", "testnet"]);
    expect(page).toContain("<span>Dash Core PSBT v0</span>");
    expect(page).toContain("<strong>Dash descriptor coverage:</strong>");
    // Bitcoin is named only in the name of the BitcoinerLab library.
    expect(page.replaceAll("BitcoinerLab", "")).not.toContain("Bitcoin");
  });

  it("keeps every Bitcoin control in the Multi-Chain build with Bitcoin", () => {
    const page = inspectorPage("--profile", "multi-chain");
    expect(optionValues(page, "builder-chain")).toEqual(["bitcoin", "dash"]);
    expect(optionValues(page, "builder-network")).toEqual(["mainnet", "testnet", "regtest"]);
    expect(optionValues(page, "builder-wrapper")).toEqual(["p2wsh", "p2sh", "p2tr", "p2tr-musig2"]);
    expect(optionValues(page, "wallet-wrapper")).toEqual(["p2sh", "p2wsh"]);
    expect(optionValues(page, "policy-mode")).toEqual([...PRESETS, "custom-miniscript"]);
    expect(optionValues(page, "custom-miniscript-context")).toEqual(["p2wsh", "tapscript"]);
    expect(page).not.toContain("__PSBT_CUSTOM_MINISCRIPT_FIELDS");
    expect(page).toContain("<span>Bitcoin PSBT v0 / v2</span>");
    expect(page).toContain("<strong>MuSig2 scope:</strong>");
  });
});

describe("the Inspector's Dash text follows the build's coins (R65 L-1)", () => {
  // The policy builder's Dash Core import rows stay, hidden, in every build with the builder:
  // policy-builder-feature.ts reads them, and shows them for a Dash policy only.
  const DASH_IMPORT_ROWS =
    /<div id="dash-gui-row"[\s\S]*?<p id="dash-import-warning"[\s\S]*?<\/p>/u;

  it("names no Dash in a Multi-Chain build without Dash, outside the hidden Dash Core import rows", () => {
    const page = inspectorPage("--profile", "multi-chain", "--coins", "bitcoin");
    expect(page).toMatch(DASH_IMPORT_ROWS);
    expect(page.replace(DASH_IMPORT_ROWS, "")).not.toMatch(/dash/iu);
    expect(page).toContain('<div class="eyebrow">PSBT & MULTISIG INSPECTOR · BITCOIN</div>');
    expect(page).toContain('placeholder="Bitcoin address"');
    expect(page).toContain(
      "branch/index, and preserve the selected policy and all key origins. Mainnet requires <code>xpub...</code>,",
    );
    expect(page).not.toContain("__PSBT_");
  });

  it("keeps the Dash text of the builds with Dash", () => {
    const both = inspectorPage("--profile", "multi-chain");
    expect(both).toContain(
      '<div class="eyebrow">PSBT & MULTISIG INSPECTOR · BITCOIN &amp; DASH</div>',
    );
    expect(both).toContain(
      '<div><span class="capability-check">✓</span><span>Bitcoin PSBT v0 / v2</span></div><div><span class="capability-check">✓</span><span>Dash Core PSBT v0</span></div>',
    );
    expect(both).toContain('placeholder="Bitcoin or Dash address"');
    expect(both).toContain("Dash Core BIP-174-compatible v0 inspection;");
    expect(both).toContain("<strong>Dash HD multisig:</strong>");
    expect(both).toContain("<strong>Dash Purpose48 option:</strong>");
    expect(both).toContain("<strong>Dash Core signer option:</strong>");
    expect(both).toContain("Purpose48 and Dash Core signer paths produce different addresses;");
    expect(both).not.toContain("branch/index, and preserve");
    expect(both).not.toContain("__PSBT_");
    const dash = inspectorPage("--profile", "dash-community");
    expect(dash).toContain('placeholder="Dash address"');
    expect(dash).toContain("<strong>Dash Purpose48 option:</strong>");
    expect(dash).not.toContain("branch/index, and preserve");
  });
});

describe("the Inspector's decoder invites only the input its build decodes (R65 L-2)", () => {
  /** The decoder's title, introduction, input label and placeholder in a page. */
  function decoderText(page) {
    const panel = page.slice(page.indexOf('<section id="script-panel"'));
    return [
      /<h2>(Decode [^<]*)<\/h2>/u,
      /<p>(Inspect [^<]*)<\/p>/u,
      /<label for="script-input">([^<]*)<\/label>/u,
      /id="script-input"[^>]*placeholder="([^"]*)"/u,
    ].map((pattern) => pattern.exec(panel)?.[1]);
  }

  it("names raw Script alone in a build without the descriptor decoder", () => {
    const args = ["--coins", "bitcoin", "--features", "script-decoder"];
    expect(decoderText(inspectorPage("--profile", "multi-chain", ...args))).toEqual([
      "Decode script",
      "Inspect raw Script hex.",
      "Script hex",
      "522102...53ae",
    ]);
  });

  it("names descriptors alone in a build without the script decoder", () => {
    const args = ["--features", "descriptor-decoder"];
    expect(decoderText(inspectorPage("--profile", "dash-community", ...args))).toEqual([
      "Decode descriptor",
      "Inspect a supported legacy Dash output descriptor/Miniscript.",
      "Output descriptor",
      "sh(sortedmulti(...))#checksum",
    ]);
  });

  it("names both where both are built", () => {
    expect(decoderText(inspectorPage("--profile", "multi-chain"))).toEqual([
      "Decode script or descriptor",
      "Inspect raw Script hex or a Bitcoin output descriptor/Miniscript exported by wallets such as Nunchuk.",
      "Script hex or output descriptor",
      "522102...53ae or tr(xpub.../0/*,{multi_a(...)})#checksum",
    ]);
  });
});
