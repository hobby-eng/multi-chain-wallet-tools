// The Inspector page of a build, composed from the same functions and in the same order as
// apps/psbt-inspector/scripts/build-psbt-inspector-html.mjs: the build profile, the selected coins
// and features, the profile template, then the composition template.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyProfileTemplate, getToolBuild, parseBuildProfile } from "./build-profiles.mjs";
import { HELP_DOCUMENT_PATH, helpSections } from "./help-document.mjs";
import { applyPsbtCompositionTemplate } from "./psbt-inspector-composition.mjs";
import { parseToolFeatureOptions } from "./tool-feature-options.mjs";

const SOURCE = readFileSync(
  new URL("../apps/psbt-inspector/src/index.html", import.meta.url),
  "utf8",
);

/**
 * The page markup that `pnpm build:html -- --tool psbt-inspector ...args` starts from: the profile
 * builder hands `args`, without `--tool`, to the Inspector's builder.
 */
function inspectorPage(...args) {
  const profile = parseBuildProfile(args);
  const options = parseToolFeatureOptions("psbt-inspector", profile, args);
  const tool = getToolBuild(profile, "psbt-inspector");
  return applyPsbtCompositionTemplate(
    applyProfileTemplate(SOURCE, profile, tool, options),
    options,
  );
}

/** The wallet keys help's one paragraph on concrete keys, in every build. */
const CONCRETE_KEYS =
  "each signer gives one child public key at the same agreed branch and index; keep the selected policy and every key origin.";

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
    expect(page).toContain('<span class="topbar-tool">/ PSBT & Multisig Inspector · Dash</span>');
    expect(page).toContain("This build inspects Dash PSBTs, scripts, and descriptors");
    // Bitcoin is named only in the name of the BitcoinerLab library.
    expect(page.replaceAll("BitcoinerLab", "")).not.toContain("Bitcoin");
  });

  it("keeps every Bitcoin control in the Multi-Chain build with Bitcoin", () => {
    const page = inspectorPage("--profile", "multi-chain");
    const coins = ["bitcoin", "bitcoin-cash", "dash", "dogecoin", "litecoin"];
    for (const id of ["psbt-chain", "script-chain", "builder-chain", "verify-chain"])
      expect(optionValues(page, id), id).toEqual(coins);
    // Dogecoin Core has no descriptor wallet; BIP38 serves every coin, each with its own address.
    expect(optionValues(page, "wallet-chain")).toEqual([
      "bitcoin",
      "bitcoin-cash",
      "dash",
      "litecoin",
    ]);
    expect(optionValues(page, "bip38-chain")).toEqual(coins);
    expect(optionValues(page, "builder-network")).toEqual(["mainnet", "testnet", "regtest"]);
    expect(optionValues(page, "builder-wrapper")).toEqual(["p2wsh", "p2sh", "p2tr", "p2tr-musig2"]);
    expect(optionValues(page, "wallet-wrapper")).toEqual(["p2sh", "p2wsh"]);
    expect(optionValues(page, "policy-mode")).toEqual([...PRESETS, "custom-miniscript"]);
    expect(optionValues(page, "custom-miniscript-context")).toEqual(["p2wsh", "tapscript"]);
    expect(page).not.toContain("__PSBT_CUSTOM_MINISCRIPT_FIELDS");
    expect(page).toContain(
      "This build inspects Bitcoin, Bitcoin Cash, Dash, Dogecoin, and Litecoin PSBTs, scripts, and descriptors",
    );
  });

  it("offers a build of Litecoin, Bitcoin Cash and Dogecoin their own output forms and networks", () => {
    const page = inspectorPage(
      "--profile",
      "multi-chain",
      "--coins",
      "litecoin,bitcoin-cash,dogecoin",
    );
    expect(optionValues(page, "psbt-chain")).toEqual(["bitcoin-cash", "dogecoin", "litecoin"]);
    expect(optionValues(page, "builder-wrapper")).toEqual(["p2wsh", "p2sh"]);
    expect(optionValues(page, "wallet-wrapper")).toEqual(["p2sh", "p2wsh"]);
    expect(optionValues(page, "psbt-network")).toEqual(["mainnet", "testnet", "regtest"]);
    expect(page).not.toContain('id="custom-miniscript"');
    expect(optionValues(page, "bip38-chain")).toEqual(["bitcoin-cash", "dogecoin", "litecoin"]);
    expect(page).toContain('placeholder="Bitcoin Cash, Dogecoin, or Litecoin address"');
    expect(page.replace(/Bitcoin(?:erLab| Cash|'s signed-message)/gu, "")).not.toMatch(
      /\bBitcoin\b/u,
    );
    expect(page).not.toContain("__PSBT_");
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
    expect(page).toContain(
      '<span class="topbar-tool">/ PSBT & Multisig Inspector · Bitcoin</span>',
    );
    expect(page).toContain('placeholder="Bitcoin address"');
    // One paragraph on concrete keys in every build, with or without Dash.
    expect(page.replace(/\s+/gu, " ")).toContain(CONCRETE_KEYS);
    expect(page).not.toContain("__PSBT_");
  });

  it("keeps the Dash text of the builds with Dash", () => {
    const both = inspectorPage("--profile", "multi-chain", "--coins", "bitcoin,dash");
    expect(both).toContain(
      '<span class="topbar-tool">/ PSBT & Multisig Inspector · Bitcoin &amp; Dash</span>',
    );
    expect(both).toContain('placeholder="Bitcoin or Dash address"');
    expect(both).toContain("<strong>Dash HD multisig:</strong>");
    expect(both).toContain("<strong>Dash Purpose48 option:</strong>");
    expect(both).toContain("<strong>Dash Core signer option:</strong>");
    expect(both).toContain("Purpose48 and Dash Core signer paths produce different addresses;");
    expect(both.replace(/\s+/gu, " ").split(CONCRETE_KEYS)).toHaveLength(2);
    expect(both).not.toContain("__PSBT_");
    const dash = inspectorPage("--profile", "dash-community");
    // The edition's brand names its one chain.
    expect(dash).toContain('<span class="topbar-tool">/ PSBT & Multisig Inspector</span>');
    expect(dash).toContain('placeholder="Dash address"');
    expect(dash).toContain("<strong>Dash Purpose48 option:</strong>");
    expect(dash.replace(/\s+/gu, " ").split(CONCRETE_KEYS)).toHaveLength(2);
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
      "522102…53ae",
    ]);
  });

  it("names descriptors alone in a build without the script decoder", () => {
    const args = ["--features", "descriptor-decoder"];
    expect(decoderText(inspectorPage("--profile", "dash-community", ...args))).toEqual([
      "Decode descriptor",
      "Inspect a supported legacy Dash output descriptor/Miniscript.",
      "Output descriptor",
      "sh(sortedmulti(…))#checksum",
    ]);
  });

  it("names both where both are built", () => {
    expect(decoderText(inspectorPage("--profile", "multi-chain"))).toEqual([
      "Decode script or descriptor",
      "Inspect raw Script hex or a Bitcoin output descriptor/Miniscript exported by wallets such as Nunchuk.",
      "Script hex or output descriptor",
      "522102…53ae or tr(xpub…/0/*,{multi_a(…)})#checksum",
    ]);
  });
});

describe("the passport's line on what the build reads follows its features (R66 L-3)", () => {
  /** The text of the "?" of the passport's line "What this build reads". */
  const reads = (page) => /data-help="inspector-scope"[\s\S]*?<p>([^<]*)<\/p>/u.exec(page)?.[1];
  const NEVER_SIGNS = "It never signs or broadcasts a transaction.";

  it("names the PSBT decoder alone in a build with the PSBT decoder alone", () => {
    const args = ["--coins", "bitcoin", "--features", "psbt-decoder"];
    expect(reads(inspectorPage("--profile", "multi-chain", ...args))).toBe(
      `This build inspects Bitcoin PSBTs. ${NEVER_SIGNS}`,
    );
  });

  it("names neither PSBTs nor lock policies in a build without their workflows", () => {
    const args = ["--features", "descriptor-decoder,multisig-wallet"];
    expect(reads(inspectorPage("--profile", "dash-community", ...args))).toBe(
      `This build inspects Dash descriptors and makes watch-only multisig wallets. ${NEVER_SIGNS}`,
    );
    const builder = ["--coins", "bitcoin,dash", "--features", "script-decoder,policy-builder"];
    expect(reads(inspectorPage("--profile", "multi-chain", ...builder))).toBe(
      `This build inspects Bitcoin and Dash scripts and makes multisig policies. ${NEVER_SIGNS}`,
    );
    const dash = ["--coins", "dash", "--features", "psbt-decoder,script-decoder,multisig-wallet"];
    expect(reads(inspectorPage("--profile", "multi-chain", ...dash))).toBe(
      `This build inspects Dash PSBTs and scripts, and makes watch-only multisig wallets. ${NEVER_SIGNS}`,
    );
    const wallet = ["--features", "multisig-wallet,bip38-decrypt"];
    expect(reads(inspectorPage("--profile", "dash-community", ...wallet))).toBe(
      `This build makes Dash watch-only multisig wallets. ${NEVER_SIGNS}`,
    );
  });

  it.each([
    ["a Dash build", ["--profile", "multi-chain", "--coins", "dash"], "message-verification"],
    [
      "the Dash Community Edition",
      ["--profile", "dash-community"],
      "message-verification,bip38-decrypt",
    ],
  ])("has no line in %s whose workflows it does not name", (_, args, features) => {
    const page = inspectorPage(...args, "--features", features);
    expect(reads(page)).toBeUndefined();
    expect(page).not.toContain("What this build reads");
    expect(page).not.toMatch(/__PSBT_|<!--__/u);
  });

  it("names the whole canonical builds, the Dash Community Edition's without Bitcoin", () => {
    const both =
      "PSBTs, scripts, and descriptors, and makes multisig policies and watch-only multisig wallets";
    expect(reads(inspectorPage("--profile", "multi-chain"))).toBe(
      `This build inspects Bitcoin, Bitcoin Cash, Dash, Dogecoin, and Litecoin ${both}. ${NEVER_SIGNS}`,
    );
    expect(reads(inspectorPage("--profile", "dash-community"))).toBe(
      `This build inspects Dash ${both}. ${NEVER_SIGNS}`,
    );
  });

  it("keeps no notes of the scope in the passport (R67 L-3)", () => {
    for (const profile of ["multi-chain", "dash-community"]) {
      const page = inspectorPage("--profile", profile);
      const passport = page.slice(page.indexOf('<section class="build-passport"'));
      const notes = passport.slice(0, passport.indexOf('class="field-note passport-dependencies"'));
      expect([...notes.matchAll(/\bdata-help="([^"]*)"/gu)].map(([, anchor]) => anchor)).toEqual([
        "inspector-scope",
      ]);
      expect(notes).not.toMatch(/<p class="field-note"><strong>/u);
    }
  });
});

describe('the Policy shape\'s "?" warns where the policy is chosen', () => {
  /** The paragraphs of the "?" beside Policy shape, tags removed. */
  function shapeHelp(page) {
    const popover = /data-help="inspector-policy-shape"[\s\S]*?<\/details>/u.exec(page)?.[0] ?? "";
    return [...popover.matchAll(/<p>([\s\S]*?)<\/p>/gu)].map(([, text]) =>
      text
        .replace(/<[^>]+>/gu, "")
        .replace(/\s+/gu, " ")
        .trim(),
    );
  }
  const CONTRACT =
    "A hashlock script is a contract between parties, such as a swap, not ordinary multisig recovery. OP_RETURN outputs cannot be spent, and vault or cancel covenant-style flows are not offered.";
  const DASH =
    "Dash: Dash Core runs timelocks and hashlocks in P2SH scripts, but wallets may not sign or recover a custom branch on their own. Rehearse each path's signing and recovery before funding.";

  it.each([
    ["the Multi-Chain Edition", ["--profile", "multi-chain"], [CONTRACT, DASH]],
    ["the Dash Community Edition", ["--profile", "dash-community"], [CONTRACT, DASH]],
    ["a Bitcoin build", ["--profile", "multi-chain", "--coins", "bitcoin"], [CONTRACT]],
  ])("in %s", (_, args, warnings) => {
    expect(shapeHelp(inspectorPage(...args)).slice(2)).toEqual(warnings);
  });
});

describe("the scope's details are written in docs/HELP.md", () => {
  const sections = helpSections(
    readFileSync(new URL(`../${HELP_DOCUMENT_PATH}`, import.meta.url), "utf8"),
  );
  /** The text of the section `anchor`, its lines joined. */
  const text = (anchor) =>
    sections.find((section) => section.anchor === anchor)?.text.replace(/\s+/gu, " ") ?? "";

  // The statements of the notes that the passport held before its one line.
  it.each([
    "version 0 PSBTs of Bitcoin Cash, Dash, Dogecoin and Litecoin",
    "the MuSig2 fields of BIP373",
    "BitcoinerLab Miniscript adds a safety analysis",
    "Plain / HODL multisig with a lock is Nunchuk's Zen HODL",
    "never signs or broadcasts a transaction",
    "no MuSig2 secret nonce and no partial signature",
    "does not expand a descriptor into arbitrary addresses",
    "Descriptors with private keys are not supported",
    "It calls none of the library's signing code",
  ])("#inspector-scope states: %s", (statement) => {
    expect(text("inspector-scope")).toContain(statement);
  });

  it.each([
    "a contract between parties, such as a swap, not ordinary multisig recovery",
    "OP_RETURN outputs cannot be spent",
    "Dash Core's wallet does not sign a custom branch on its own",
  ])("#inspector-policy-shape states: %s", (statement) => {
    expect(text("inspector-policy-shape")).toContain(statement);
  });
});

describe("the Inspector's decoder shows only its build's fields and notes (R66 L-3, R65 L-2)", () => {
  /** Which decoder fields a page holds, and the text of the "?" beside its input. */
  function decoderFields(page) {
    const panel = /<section id="script-panel"[\s\S]*?<\/textarea>/u.exec(page)?.[0] ?? "";
    const note = /data-help="inspector-script-input"[\s\S]*?<p>([\s\S]*?)<\/p>/u.exec(panel)?.[1];
    return {
      role: panel.includes('id="script-role"'),
      branch: panel.includes('id="script-branch"'),
      wildcardIndex: panel.includes('id="script-wildcard-index"'),
      note: note?.replace(/\s+/gu, " ").trim(),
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

describe("the Inspector's help of one coin shows only while that coin is selected", () => {
  // CoinScopedText (apps/psbt-inspector/src/coin-scoped-text.ts) shows a data-coins text for its coin.
  const popover = (page, anchor) =>
    new RegExp(`data-help="${anchor}"[\\s\\S]*?</details>`, "u").exec(page)?.[0] ?? "";

  it("gives each coin of a build of several its own wrapper, script role and signature help", () => {
    const page = inspectorPage("--profile", "multi-chain");
    const wrapper = popover(page, "inspector-output-wrapper");
    expect(wrapper).toContain(
      '<p data-coins="dash">Dash policies use Legacy P2SH: the address commits to the script\'s HASH160',
    );
    expect(wrapper).toMatch(
      /<p data-coins="litecoin">How the policy's script becomes an address: Native P2WSH is the usual choice for multisig, and Legacy P2SH limits the script to 520 bytes\.<\/p>/u,
    );
    expect(wrapper).not.toMatch(/Bitcoin Cash, Dash and Dogecoin use Legacy P2SH only/u);
    const role = popover(page, "inspector-script-role");
    expect(role).toContain(
      '<p data-coins="bitcoin-cash">A redeem script is what a spender reveals',
    );
    expect(role).toContain(
      '<p data-coins="bitcoin">A redeem or witness script is what a spender reveals, such as a multisig script; the page also shows its P2SH and P2WSH addresses.',
    );
    const scope = popover(page, "inspector-verify-inputs");
    for (const coin of ["bitcoin", "bitcoin-cash", "dash", "dogecoin", "litecoin"])
      expect(scope).toContain(`<span data-coins="${coin}"><strong>`);
    expect(page).toContain(
      'data-coin-placeholders="bitcoin=Bitcoin address;bitcoin-cash=Bitcoin Cash address;dash=Dash address;dogecoin=Dogecoin address;litecoin=Litecoin address"',
    );
  });

  it("keeps one text for all in a build of one coin", () => {
    const page = inspectorPage("--profile", "dash-community");
    expect(popover(page, "inspector-output-wrapper")).toContain(
      "<p>Dash policies use Legacy P2SH:",
    );
    expect(page).not.toContain('data-coins="dash"><strong>');
    expect(page).toContain('placeholder="Dash address"');
    expect(page).toContain('data-coin-placeholders=""');
  });
});
