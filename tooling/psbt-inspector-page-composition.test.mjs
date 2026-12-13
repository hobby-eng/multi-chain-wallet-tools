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

describe("the Inspector's capability card and scope follow the build's features (R66 L-3)", () => {
  /** The card's kicker and capabilities, and the Scope sentence, of a page. */
  function featureText(page) {
    const card = /<aside class="psbt-capability-card">[\s\S]*?<\/aside>/u.exec(page)[0];
    return {
      kicker: /<div class="capability-kicker">([^<]*)<\/div>/u.exec(card)[1],
      capabilities: [
        ...card.matchAll(/<span class="capability-check">✓<\/span><span>([^<]*)/gu),
      ].map(([, capability]) => capability),
      scope: /<strong>Scope:<\/strong> ([^<]*)<\/p>/u.exec(page)?.[1],
    };
  }

  it("names the PSBT decoder alone in a build with the PSBT decoder alone", () => {
    const args = ["--coins", "bitcoin", "--features", "psbt-decoder"];
    expect(featureText(inspectorPage("--profile", "multi-chain", ...args))).toEqual({
      kicker: "ONE WORKFLOW",
      capabilities: ["Bitcoin PSBT v0 / v2"],
      scope: "Bitcoin BIP-174/BIP-370/BIP-371/BIP-373 field inspection.",
    });
  });

  it("names neither PSBTs nor lock policies in a build without their workflows", () => {
    const args = ["--features", "descriptor-decoder,multisig-wallet"];
    expect(featureText(inspectorPage("--profile", "dash-community", ...args))).toEqual({
      kicker: "TWO WORKFLOWS",
      capabilities: [],
      scope:
        "Legacy descriptor decoding; deterministic watch-only P2SH multisig construction. SegWit, Taproot, Schnorr, and MuSig2 are excluded.",
    });
    const builder = ["--coins", "bitcoin,dash", "--features", "script-decoder,policy-builder"];
    expect(featureText(inspectorPage("--profile", "multi-chain", ...builder))).toEqual({
      kicker: "TWO WORKFLOWS",
      capabilities: ["Multisig + lock policies"],
      scope:
        "Script decoding; P2SH/P2WSH multisig, hashlock, Taproot/MuSig2 inspection, and CLTV/CSV recovery-policy construction.",
    });
  });

  it("has no Scope sentence in a build whose workflows it does not name", () => {
    const page = inspectorPage(
      "--profile",
      "multi-chain",
      "--coins",
      "dash",
      "--features",
      "message-verification",
    );
    expect(featureText(page)).toEqual({
      kicker: "ONE WORKFLOW",
      capabilities: [],
      scope: undefined,
    });
    expect(page).not.toContain("<strong>Scope:</strong>");
    expect(page).not.toMatch(/__PSBT_|<!--__/u);
  });

  it("keeps the canonical card and scope where every workflow is built", () => {
    expect(featureText(inspectorPage("--profile", "multi-chain"))).toEqual({
      kicker: "SIX WORKFLOWS",
      capabilities: ["Bitcoin PSBT v0 / v2", "Dash Core PSBT v0", "Multisig + lock policies"],
      scope:
        "Bitcoin BIP-174/BIP-370/BIP-371/BIP-373 field inspection; Dash Core BIP-174-compatible v0 inspection; Script and descriptor decoding; P2SH/P2WSH multisig, hashlock, Taproot/MuSig2 inspection, and CLTV/CSV recovery-policy construction; deterministic watch-only multisig construction.",
    });
    expect(featureText(inspectorPage("--profile", "dash-community"))).toEqual({
      kicker: "SIX WORKFLOWS",
      capabilities: ["Dash Core PSBT v0", "Multisig + lock policies"],
      scope:
        "Dash Core BIP-174-compatible PSBT v0 inspection; legacy Script and descriptor decoding; P2SH multisig, hashlock, and CLTV/CSV recovery-policy construction; deterministic watch-only P2SH multisig construction. SegWit, Taproot, Schnorr, and MuSig2 are excluded.",
    });
  });
});

describe("the Inspector's decoder shows only its build's fields and notes (R66 L-3, R65 L-2)", () => {
  /** Which decoder fields a page holds, and the text of the note under its input. */
  function decoderFields(page) {
    const panel =
      /<section id="script-panel"[\s\S]*?<\/textarea>\s*<p class="field-note">([\s\S]*?)<\/p>/u.exec(
        page,
      );
    return {
      role: panel[0].includes('id="script-role"'),
      branch: panel[0].includes('id="script-branch"'),
      wildcardIndex: panel[0].includes('id="script-wildcard-index"'),
      note: panel[1].replace(/\s+/gu, " ").trim(),
    };
  }
  const SCRIPT_NOTE =
    "Raw Script is decoded operation by operation; only high-confidence templates are inferred because arbitrary Script does not have a unique inverse Miniscript expression.";
  const DESCRIPTOR_NOTE =
    "Descriptor input is shown as a policy tree with logical requirements and wrapper semantics.";

  it("holds the Script role and the Script note alone in a build without the descriptor decoder", () => {
    const args = ["--coins", "bitcoin", "--features", "script-decoder"];
    expect(decoderFields(inspectorPage("--profile", "multi-chain", ...args))).toEqual({
      role: true,
      branch: false,
      wildcardIndex: false,
      note: SCRIPT_NOTE,
    });
  });

  it("holds the descriptor fields and note alone in a build without the script decoder", () => {
    const args = ["--features", "descriptor-decoder"];
    expect(decoderFields(inspectorPage("--profile", "dash-community", ...args))).toEqual({
      role: false,
      branch: true,
      wildcardIndex: true,
      note: DESCRIPTOR_NOTE,
    });
  });

  it("holds every field and the whole note where both are built", () => {
    expect(decoderFields(inspectorPage("--profile", "multi-chain"))).toEqual({
      role: true,
      branch: true,
      wildcardIndex: true,
      note: `${DESCRIPTOR_NOTE} ${SCRIPT_NOTE}`,
    });
  });
});

describe("the Inspector's hero and notes follow the build's features (R67 L-3)", () => {
  /** The hero's heading, introduction and trust items, and the labels of the notes under Scope. */
  function heroText(page) {
    const hero = /<div class="psbt-hero-copy">[\s\S]*?<\/div>\s*<\/div>/u.exec(page)[0];
    const passport = page.slice(page.indexOf('class="passport-notes"'));
    const notes = passport.slice(0, passport.indexOf('class="field-note passport-dependencies"'));
    return {
      heading: /<h1>([\s\S]*?)<\/h1>/u.exec(hero)[1],
      introduction: /<\/h1>\s*<p>([^<]*)<\/p>/u.exec(hero)[1],
      trust: [
        .../<div class="psbt-trust-row">([\s\S]*?)<\/div>/u
          .exec(hero)[1]
          .matchAll(/<span>([^<]*)<\/span\s*>/gu),
      ].map(([, item]) => item),
      notes: [...notes.matchAll(/<p class="field-note"><strong>([^<]*):<\/strong>/gu)].map(
        ([, label]) => label,
      ),
    };
  }
  // Only the PSBT decoder keeps unknown fields and shows them (R68 build-text).
  const TRUST = (verification, psbt) => [
    "Offline parsing",
    ...(verification ? ["Message verification"] : []),
    ...(psbt ? ["Unknown fields preserved visibly"] : []),
    "No transaction broadcast",
  ];

  it("claims no PSBT, builder, message verification or Scure BTC Signer in a Script-only build", () => {
    const page = inspectorPage(
      "--profile",
      "multi-chain",
      "--coins",
      "bitcoin",
      "--features",
      "script-decoder",
    );
    expect(heroText(page)).toEqual({
      heading: "Inspect scripts.<br /><span>Verify.</span>",
      introduction: "Decode Script hex locally without a network connection.",
      trust: TRUST(false, false),
      notes: ["Scope"],
    });
    expect(page).toContain("<span>Offline parsing</span><span>No transaction broadcast</span>");
    expect(page).not.toContain("@scure/btc-signer");
  });

  it("keeps the MuSig2 note with the descriptor decoder, without the PSBT decoder's fields", () => {
    const args = ["--coins", "bitcoin", "--features", "descriptor-decoder,message-verification"];
    const page = inspectorPage("--profile", "multi-chain", ...args);
    expect(heroText(page)).toEqual({
      heading: "Inspect scripts.<br /><span>Verify.</span>",
      introduction: "Decode output descriptors locally without a network connection.",
      trust: TRUST(true, false),
      notes: ["Scope", "Bitcoin descriptor coverage", "MuSig2 scope"],
    });
    expect(page).toContain("BIP-328 aggregate-key derivation. The dependency package name");
    expect(page).not.toContain("the PSBT inspector structurally recognizes");
  });

  it("names the policy builder's notes and the other workflows where the build has them", () => {
    const builder = ["--coins", "bitcoin", "--features", "psbt-decoder,policy-builder"];
    expect(heroText(inspectorPage("--profile", "multi-chain", ...builder))).toEqual({
      heading: "Inspect PSBTs.<br /><span>Build multisig safely.</span><br />Verify.",
      introduction:
        "Decode PSBT locally, then build auditable multisig or timelocked output policies without a network connection.",
      trust: TRUST(false, true),
      notes: ["Scope", "Policy scope", "Nunchuk-style templates", "MuSig2 scope"],
    });
    const wallet = ["--features", "multisig-wallet,bip38-decrypt"];
    expect(heroText(inspectorPage("--profile", "dash-community", ...wallet))).toMatchObject({
      heading: "Build multisig safely.<br /><span>Verify.</span>",
      introduction:
        "Build Dash P2SH watch-only multisig wallets locally without a network connection.",
      notes: ["Scope"],
    });
    const verifier = ["--features", "message-verification,bip38-decrypt"];
    expect(heroText(inspectorPage("--profile", "dash-community", ...verifier))).toEqual({
      heading: "Decrypt BIP38 keys.<br /><span>Verify.</span>",
      introduction:
        "Verify signed messages and decrypt BIP38 private keys locally without a network connection.",
      trust: TRUST(true, false),
      notes: [],
    });
    const messages = ["--features", "message-verification"];
    expect(heroText(inspectorPage("--profile", "dash-community", ...messages))).toMatchObject({
      heading: "Verify signed messages.",
      introduction: "Verify signed messages locally without a network connection.",
    });
  });

  it("keeps the canonical hero and notes where every workflow is built", () => {
    expect(heroText(inspectorPage("--profile", "multi-chain"))).toEqual({
      heading: "Inspect scripts.<br /><span>Build multisig safely.</span><br />Verify.",
      introduction:
        "Decode PSBT and Script hex locally, then build auditable multisig or timelocked output policies without a network connection.",
      trust: TRUST(true, true),
      notes: [
        "Scope",
        "Policy scope",
        "Nunchuk-style templates",
        "Bitcoin descriptor coverage",
        "MuSig2 scope",
      ],
    });
    // The item keeps the template's bytes, its line break inside the closing tag too.
    expect(inspectorPage("--profile", "multi-chain")).toContain(
      "<span>Message verification</span><span>Unknown fields preserved visibly</span\n            ><span>No transaction broadcast</span>",
    );
    expect(heroText(inspectorPage("--profile", "dash-community"))).toEqual({
      heading: "Inspect scripts.<br /><span>Build multisig safely.</span><br />Verify.",
      introduction:
        "Decode Dash Core PSBT v0 and legacy Script locally, then build Dash P2SH multisig, hashlock, and timelocked recovery policies without a network connection.",
      trust: TRUST(true, true),
      notes: ["Scope", "Policy scope", "Dash descriptor coverage"],
    });
  });
});

describe("the Dash Community Inspector credits the Dash mark it shows (R67 L-1)", () => {
  // With the licence's URI and the note that the theme recolours it (R68 build-text L-1).
  const CREDIT =
    '<p class="field-note"><strong>Dash mark:</strong> This independent tool is not an official Dash product and no endorsement is implied. The Dash mark is © Dash (dash.org), an official brand asset, shown recoloured in the Dash Community Edition and used under CC BY 4.0 (creativecommons.org/licenses/by/4.0). Source: dash.org/brand-guidelines.</p>';
  it("credits it in the Dash Community Edition only", () => {
    const dash = inspectorPage("--profile", "dash-community");
    expect(dash).toContain('<span class="profile-brand-mark" aria-hidden="true"><svg');
    expect(dash).toContain(
      `\n        ${CREDIT}\n        <p class="field-note">\n          ${PROJECT_LICENSE}`,
    );
    // The Multi-Chain page shows no mark, and the credit's line goes with it.
    const multiChain = inspectorPage("--profile", "multi-chain");
    expect(multiChain).not.toContain("profile-brand-mark");
    expect(multiChain).not.toContain("<strong>Dash mark:</strong>");
    expect(multiChain).toContain(
      `licence texts.</p>\n        \n        <p class="field-note">\n          ${PROJECT_LICENSE}`,
    );
  });
});

const PROJECT_LICENSE = "<strong>Project license:</strong> Original project code is MIT licensed";

describe("the Inspector states the project's licence and its notice files, as the other tools do (R68 build-text L-2)", () => {
  /** The passport's text after its dependencies, tags removed. */
  const closing = (page) => {
    const start = page.indexOf('class="field-note passport-dependencies"');
    return page
      .slice(start, page.indexOf("</section>", start))
      .replace(/<[^>]+>/gu, "")
      .replace(/\s+/gu, " ");
  };
  it.each([
    ["the Multi-Chain Edition", ["--profile", "multi-chain"]],
    ["the Dash Community Edition", ["--profile", "dash-community"]],
    [
      "a Dash build without message verification",
      ["--coins", "dash", "--features", "psbt-decoder"],
    ],
  ])("in %s", (_, args) => {
    expect(closing(inspectorPage(...args))).toContain(
      "Project license: Original project code is MIT licensed, copyright (c) 2026 hobby-eng. Third-party components retain the licenses listed above and in the source distribution. Exact versions and licenses: ATTRIBUTION.md / THIRD_PARTY_NOTICES.md.",
    );
  });
});
