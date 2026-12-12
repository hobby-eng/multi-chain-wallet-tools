// The release passports of the Inspector, the Scanner and the Viewer name each bundled library
// exactly where the build holds it (R66 M-1, M-2, M-3); the Deriver's are pinned in
// key-derivation-passport.test.mjs. Each page is rendered as its build script renders it. Which
// selection bundles which library was read from the esbuild bundle graphs of every matrix job of
// these tools; the versions are checked against their locks by tooling/verify-project-facts.mjs.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyActivityCoinTemplate } from "./activity-viewer-composition.mjs";
import { applyProfileTemplate, getToolBuild, parseBuildProfile } from "./build-profiles.mjs";
import { passportLines } from "./composition-test-helpers.mjs";
import { applyDiscoveryFeatureTemplate } from "./discovery-composition.mjs";
import { applyPsbtCompositionTemplate } from "./psbt-inspector-composition.mjs";
import { RELEASE_PASSPORT_PARTS } from "./release-passports.mjs";
import { parseToolFeatureOptions } from "./tool-feature-options.mjs";

const source = (tool) =>
  readFileSync(new URL(`../apps/${tool}/src/index.html`, import.meta.url), "utf8");

/** The page of `tool` that `pnpm build:html -- --tool <tool> ...args` starts from. */
function page(tool, ...args) {
  const profile = parseBuildProfile(args);
  const options = parseToolFeatureOptions(tool, profile, args);
  const build = getToolBuild(profile, tool);
  if (tool === "psbt-inspector")
    return applyPsbtCompositionTemplate(
      applyProfileTemplate(source(tool), profile, build, options),
      options,
    );
  if (tool === "discovery-scanner")
    return applyDiscoveryFeatureTemplate(
      applyProfileTemplate(source(tool), profile, build, options),
      options,
    );
  return applyActivityCoinTemplate(applyProfileTemplate(source(tool), profile, build), options);
}

const CLOSING = "Full notices and the complete locked closure are in the source distribution.";
// The Evo SDK's WebAssembly is compiled Rust: its crates keep their own licences (R68 build-text M-2).
const EVO_SDK =
  "Dash Evo SDK/WASM SDK 5.1.1 — MIT; its WebAssembly links Rust crates under their own licences, listed with their texts in dash-wasm-sdk-LINKED_LICENSES.txt, and the Rust standard library.";
const DASH_ORCHARD =
  "Dash Orchard 0.14.0, official dashified-0.14.1 commit 38ac9c19a2df7bf3eeadc22ab23053e8fd538828; wasm-bindgen 0.2.130; ZIP32 0.2.1 — MIT or Apache-2.0.";

describe("the Inspector's release passport follows the build (R66 M-1)", () => {
  const OPENING = "Embedded dependencies: Noble Hashes 2.5.0 and Scure Base 2.5.1 — MIT.";
  const NOBLE_CURVES = "Noble Curves 2.5.0 — MIT.";
  const MINISCRIPT =
    "BitcoinerLab Miniscript 2.0.1 and Scure BIP32 2.5.0 — MIT; bip68 1.0.4 — ISC.";
  const SCURE_BTC_SIGNER = "Scure BTC Signer 2.5.0 — MIT.";
  const MICRO_PACKED = "micro-packed 0.12.0 — MIT.";
  const NOBLE_CIPHERS = "Noble Ciphers 2.5.0 — MIT.";
  const UQR = "uqr 0.1.3 — MIT.";
  it.each([
    [
      "the Multi-Chain Edition",
      ["--profile", "multi-chain"],
      [NOBLE_CURVES, MINISCRIPT, SCURE_BTC_SIGNER, MICRO_PACKED, NOBLE_CIPHERS, UQR],
      true,
    ],
    [
      "the Dash Community Edition",
      ["--profile", "dash-community"],
      [NOBLE_CURVES, MINISCRIPT, NOBLE_CIPHERS, UQR],
      false,
    ],
    ["Bitcoin's Script decoder alone", ["--coins", "bitcoin", "--features", "script-decoder"], []],
    [
      "Bitcoin's PSBT decoder alone",
      ["--coins", "bitcoin", "--features", "psbt-decoder"],
      [NOBLE_CURVES, SCURE_BTC_SIGNER],
    ],
    [
      "Bitcoin's BIP38 decryption alone",
      ["--coins", "bitcoin", "--features", "bip38-decrypt"],
      [NOBLE_CURVES, NOBLE_CIPHERS],
    ],
    [
      "Bitcoin's descriptor decoder and message verification",
      ["--coins", "bitcoin", "--features", "descriptor-decoder,message-verification"],
      [NOBLE_CURVES, MINISCRIPT, SCURE_BTC_SIGNER, MICRO_PACKED],
      true,
    ],
    [
      "Dash's multisig wallet alone",
      ["--coins", "dash", "--features", "multisig-wallet"],
      [NOBLE_CURVES, MINISCRIPT, UQR],
    ],
  ])("names exactly the libraries of %s", (_, args, parts, btcutil = false) => {
    const inspector = page("psbt-inspector", ...args);
    expect(passportLines(inspector)).toEqual([OPENING, ...parts]);
    // btcutil-js has its own paragraph, which the BIP-322 verifier's block brings.
    expect(inspector.includes("<strong>BIP-322 verification:</strong> btcutil-js — MIT.")).toBe(
      btcutil,
    );
  });
});

describe("the Scanner's release passport follows the build (R66 M-2)", () => {
  const EVERY_BUILD =
    "Embedded dependency versions and licenses: Noble Curves/Hashes 2.5.0, Scure Base 2.5.1, Scure BIP32/BIP39 2.5.0, write-excel-file 4.1.1 and fflate 0.8.4 — MIT. " +
    CLOSING;
  const UNICODE = "Unicode 18.0.0 normalization data — Unicode License v3.";
  const MNEMOCODE =
    "MnemoCode 0.3.0 — MIT OR Apache-2.0, a WebAssembly file; the licences of its Rust crates are in MnemoCode-THIRD_PARTY_NOTICES.md.";
  it.each([
    [
      "the Multi-Chain Edition",
      ["--profile", "multi-chain"],
      [EVO_SDK, UNICODE, MNEMOCODE, DASH_ORCHARD],
    ],
    [
      "the Dash Community Edition",
      ["--profile", "dash-community"],
      [EVO_SDK, UNICODE, MNEMOCODE, DASH_ORCHARD],
    ],
    [
      "Bitcoin's seed discovery",
      ["--coins", "bitcoin", "--features", "seed-discovery"],
      [UNICODE, MNEMOCODE],
    ],
    [
      "Bitcoin's watch-only discovery",
      ["--coins", "bitcoin", "--features", "watch-only-discovery"],
      [],
    ],
    [
      "Dash's watch-only discovery",
      ["--coins", "dash", "--features", "watch-only-discovery"],
      [EVO_SDK, DASH_ORCHARD],
    ],
    [
      "Ethereum and Cardano with both discoveries",
      ["--coins", "ethereum,cardano", "--features", "seed-discovery,watch-only-discovery"],
      [UNICODE, MNEMOCODE],
    ],
  ])("names exactly the libraries of %s", (_, args, parts) => {
    const vault = page("discovery-scanner", ...args);
    expect(passportLines(vault)).toEqual([EVERY_BUILD, ...parts]);
    // The Dash Platform and Orchard attribution, with the Dash mark, comes with Dash.
    expect(vault.includes("<strong>Upstream attribution:</strong>")).toBe(parts.includes(EVO_SDK));
  });
});

describe("the Viewer's release passport follows the build (R66 M-3)", () => {
  const EVERY_BUILD =
    "Embedded dependency versions and licenses: Noble Curves/Hashes 2.5.0, Scure Base 2.5.1, Scure BIP39 2.5.0 (wordlists), write-excel-file 4.1.1, and fflate 0.8.4 — MIT. " +
    CLOSING;
  it.each([
    ["the Multi-Chain Edition", ["--profile", "multi-chain"], [EVO_SDK, DASH_ORCHARD]],
    ["the Dash Community Edition", ["--profile", "dash-community"], [EVO_SDK, DASH_ORCHARD]],
    ["Bitcoin alone", ["--coins", "bitcoin"], []],
    ["Bitcoin and Ethereum", ["--coins", "bitcoin,ethereum"], []],
    ["Cardano alone", ["--coins", "cardano"], []],
    ["Dash alone", ["--coins", "dash"], [EVO_SDK, DASH_ORCHARD]],
  ])("names exactly the libraries of %s", (_, args, parts) => {
    expect(passportLines(page("activity-viewer", ...args))).toEqual([EVERY_BUILD, ...parts]);
  });
});

describe("the Scanner and the Viewer credit the recoloured Dash mark with its licence (R68 build-text L-1)", () => {
  const CREDIT =
    "This independent %s is not an official Dash product and no endorsement is implied. The Dash mark is an official brand asset, shown recoloured in the Dash Community Edition and used under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Sources: github.com/dashpay/platform";
  it.each([
    ["discovery-scanner", "scanner", ["--profile", "multi-chain"]],
    ["discovery-scanner", "scanner", ["--profile", "dash-community"]],
    ["discovery-scanner", "scanner", ["--coins", "dash", "--features", "watch-only-discovery"]],
    ["activity-viewer", "viewer", ["--profile", "multi-chain"]],
    ["activity-viewer", "viewer", ["--profile", "dash-community"]],
    ["activity-viewer", "viewer", ["--coins", "dash"]],
  ])("%s %j", (tool, noun, args) => {
    const attribution = /<strong>Upstream attribution:<\/strong>([\s\S]*?)<\/p>/u
      .exec(page(tool, ...args))[1]
      .replace(/\s+/gu, " ");
    expect(attribution).toContain(CREDIT.replace("%s", noun));
  });
});

describe("each passport part is an element of its own tool's template", () => {
  const tools = Object.keys(RELEASE_PASSPORT_PARTS);
  it.each(tools)("%s", (tool) => {
    const template = source(tool);
    for (const [id] of RELEASE_PASSPORT_PARTS[tool])
      expect(template.split(`id="${id}"`).length - 1, id).toBe(1);
    for (const other of tools.filter((name) => name !== tool))
      for (const [id] of RELEASE_PASSPORT_PARTS[other])
        expect(template.includes(`id="${id}"`), id).toBe(false);
    // A span of the passport without a part would be named in every build.
    const paragraph = /<p class="field-note passport-dependencies">([\s\S]*?)<\/p>/u.exec(
      template,
    )[1];
    const spans = [...paragraph.matchAll(/<span id="([^"]+)"/gu)].map(([, id]) => id);
    const parts = new Set(RELEASE_PASSPORT_PARTS[tool].map(([id]) => id));
    expect(spans.filter((id) => !parts.has(id))).toEqual([]);
  });
});

// The Deriver's MnemoCode file embeds DMC's thread colours, which its passport credits
// (key-derivation-passport.test.mjs); the Scanner's holds MnemoCode's candidate lists only
// (R67 M-1).
it("credits no DMC thread colours in the Scanner, whose MnemoCode file holds none", () => {
  const wasm = readFileSync(
    new URL(
      "../packages/recovery-mnemocode-wasm/generated/multi-chain/discovery-scanner/mnemocode.wasm",
      import.meta.url,
    ),
  );
  expect(wasm.includes("Cornflower Blue Very Light")).toBe(false);
  expect(page("discovery-scanner", "--profile", "multi-chain")).not.toContain("craft-color-codes");
});
