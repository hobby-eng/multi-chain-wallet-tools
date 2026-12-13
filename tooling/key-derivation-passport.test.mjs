// The Deriver's release passport names each bundled library exactly where the build holds it
// (R65 M-2). The page is rendered as apps/key-derivation/scripts/build-key-derivation-html.mjs
// renders it: the profile template, then the feature template. Which selection bundles which
// library was read from the bundle graphs of real builds (esbuild's metafile); the versions are
// checked against their locks by tooling/verify-project-facts.mjs.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyProfileTemplate, getToolBuild, parseBuildProfile } from "./build-profiles.mjs";
import { passportLines } from "./composition-test-helpers.mjs";
import { applyDeriverPassportCells } from "./deriver-passport-cells.mjs";
import {
  applyKeyDerivationFeatureTemplate,
  parseKeyDerivationFeatures,
} from "./key-derivation-features.mjs";

const SOURCE = readFileSync(
  new URL("../apps/key-derivation/src/index.html", import.meta.url),
  "utf8",
);

/** The Deriver page that `pnpm build:html -- --tool key-derivation ...args` starts from. */
function deriverPage(...args) {
  const profile = parseBuildProfile(args);
  const features = parseKeyDerivationFeatures(profile, args);
  const tool = getToolBuild(profile, "key-derivation");
  return applyKeyDerivationFeatureTemplate(
    applyProfileTemplate(SOURCE, profile, tool, features),
    features,
  );
}

const OPENING =
  "Embedded dependency versions and licenses: Noble Curves/Hashes 2.5.0, Scure Base 2.5.1 and Scure BIP32/BIP39 2.5.0 — MIT; uqr 0.1.3 — MIT; Unicode 18.0.0 normalization data — Unicode License v3.";
const QR = "qr 0.7.2 — MIT OR Apache-2.0.";
const NOBLE_CIPHERS = "Noble Ciphers 2.5.0 — MIT.";
const SCURE_BTC_SIGNER = "Scure BTC Signer 2.5.0 and micro-packed 0.12.0 — MIT.";
// MnemoCode's WebAssembly embeds DMC's thread colours, CC BY 4.0 data credited by title, author,
// source and licence, unchanged (R67 M-1).
const MNEMOCODE =
  "MnemoCode 0.3.0 — MIT OR Apache-2.0, a WebAssembly file with the DejaVu Sans font subset — Bitstream Vera license, Natural Earth map data — public domain, card artwork — MIT OR Apache-2.0, generated images, and the DMC thread colours of its cross-stitch patterns, unchanged — CC BY 4.0 (Color data: craft-color-codes by MakeBead, makebead.com; source: github.com/makebead/craft-color-codes); the licences of its Rust crates are in MnemoCode-THIRD_PARTY_NOTICES.md; fflate 0.8.4 — MIT.";
const MHFE =
  "MHFE 0.8.0 — MIT, with the Argon2 reference implementation — Apache-2.0, and the EFF large wordlist — CC BY 4.0.";
const BTCUTIL =
  "btcutil-js — MIT. Its WebAssembly is compiled Go code: the Go standard library, golang.org/x/crypto and golang.org/x/sys — BSD-3-Clause; btcd, btclog and dcrd — ISC; siphash and bstream — MIT. THIRD_PARTY_NOTICES.md gives their versions and licence texts.";
const DASH_ORCHARD =
  "Dash Orchard 0.14.0, official dashified-0.14.1 commit 38ac9c19a2df7bf3eeadc22ab23053e8fd538828, and ZIP32 0.2.1 — MIT OR Apache-2.0.";
const ZCASH_ORCHARD = "Zcash orchard 0.16.0 and zip32 0.3.0 — MIT OR Apache-2.0.";
const CODEX32 = "codex32 0.1.0 — CC0-1.0.";
const GORDIAN_ENVELOPE =
  "Blockchain Commons sskr 0.12.0, bc-envelope 0.43.0 and bc-components 0.31.1 — BSD-2-Clause-Patent.";
const WASM_BINDGEN = "wasm-bindgen 0.2.130 — MIT OR Apache-2.0.";
const CLOSING = "Full notices and the complete locked closure are in the source distribution.";
/** What every build names. */
const EVERY_BUILD = `${OPENING} ${CLOSING}`;

describe("the Deriver's release passport follows the build (R65 M-2, R66 L-2)", () => {
  it.each([
    [
      "the Multi-Chain Edition",
      ["--profile", "multi-chain"],
      [
        QR,
        NOBLE_CIPHERS,
        SCURE_BTC_SIGNER,
        MNEMOCODE,
        MHFE,
        BTCUTIL,
        DASH_ORCHARD,
        ZCASH_ORCHARD,
        CODEX32,
        GORDIAN_ENVELOPE,
        WASM_BINDGEN,
      ],
    ],
    [
      "the Dash Community Edition",
      ["--profile", "dash-community"],
      [QR, NOBLE_CIPHERS, MNEMOCODE, MHFE, DASH_ORCHARD, CODEX32, GORDIAN_ENVELOPE, WASM_BINDGEN],
    ],
    ["Bitcoin derivation alone", ["--coins", "bitcoin", "--features", "derive"], []],
    [
      "Bitcoin's multisig wallet",
      ["--coins", "bitcoin", "--features", "derive,multisig"],
      [SCURE_BTC_SIGNER],
    ],
    [
      "Bitcoin's message signing",
      ["--coins", "bitcoin", "--features", "derive,message-signing"],
      [SCURE_BTC_SIGNER, BTCUTIL],
    ],
    [
      "Dash with BIP38 encryption",
      ["--coins", "dash", "--features", "derive,bip38-encrypt"],
      [NOBLE_CIPHERS, DASH_ORCHARD, WASM_BINDGEN],
    ],
    [
      "Zcash derivation alone",
      ["--coins", "zcash", "--features", "derive"],
      [NOBLE_CIPHERS, ZCASH_ORCHARD, WASM_BINDGEN],
    ],
    [
      "Solana with its default features",
      ["--coins", "solana"],
      [QR, MNEMOCODE, MHFE, CODEX32, GORDIAN_ENVELOPE, WASM_BINDGEN],
    ],
    // The QR image reader comes with the backup methods that import QR images (R66 L-2).
    ["Bitcoin's SeedQR alone", ["--coins", "bitcoin", "--features", "derive,seedqr"], [QR]],
    ["Bitcoin's SLIP-39 alone", ["--coins", "bitcoin", "--features", "derive,slip39"], [QR]],
    [
      "Bitcoin with every feature that has no QR import",
      [
        "--coins",
        "bitcoin",
        "--features",
        "derive,bip85,silent-payments,bip38-encrypt,message-signing,wallet-matcher,multisig",
      ],
      [NOBLE_CIPHERS, SCURE_BTC_SIGNER, BTCUTIL],
    ],
  ])("names exactly the libraries of %s", (_, args, parts) => {
    const page = deriverPage(...args);
    expect(passportLines(page)).toEqual([EVERY_BUILD, ...parts]);
    // The Dash Orchard fork's attribution comes with Dash Orchard.
    expect(page.includes("<strong>Upstream attribution:</strong>")).toBe(
      parts.includes(DASH_ORCHARD),
    );
  });
});

describe("the Deriver credits the data its MnemoCode WebAssembly embeds (R67 M-1)", () => {
  // A name of the DMC thread colour table that MnemoCode's cross-stitch patterns draw from.
  const DMC_COLOUR = "Cornflower Blue Very Light";
  it.each(["multi-chain", "dash-community"])(
    "names the DMC thread colours with MnemoCode in the %s Deriver",
    (edition) => {
      const wasm = readFileSync(
        new URL(
          `../packages/recovery-mnemocode-wasm/generated/${edition}/key-derivation/mnemocode.wasm`,
          import.meta.url,
        ),
      );
      // Every Deriver build with MnemoCode embeds its edition's one file, whatever the features.
      expect(wasm.includes(DMC_COLOUR)).toBe(true);
      for (const features of ["derive,mnemocode", "derive,mnemocode,mnemocode-cards,sskr"])
        expect(passportLines(deriverPage("--profile", edition, "--features", features))).toContain(
          MNEMOCODE,
        );
      // A build without MnemoCode has neither its file nor its credits.
      expect(deriverPage("--profile", edition, "--features", "derive")).not.toContain(
        "craft-color-codes",
      );
    },
  );
});

describe("the Dash Community pages credit the Dash mark they show (R67 L-1)", () => {
  // With the licence's URI and the note that the theme recolours it (R68 build-text L-1).
  const CREDIT =
    '<p class="field-note"><strong>Dash mark:</strong> This independent tool is not an official Dash product and no endorsement is implied. The Dash mark is © Dash (dash.org), an official brand asset, shown recoloured in the Dash Community Edition and used under CC BY 4.0 (creativecommons.org/licenses/by/4.0). Source: dash.org/brand-guidelines.</p>';
  it("credits the mark in the Dash Community Deriver, after its upstream attribution", () => {
    const page = deriverPage("--profile", "dash-community");
    expect(page).toContain('<span class="dash-header-mark" aria-hidden="true"><svg');
    expect(page).toContain(
      `THIRD_PARTY_NOTICES.md.\n        </p>\n        ${CREDIT}\n        <p class="field-note">\n          <strong>Project license:</strong>`,
    );
    // The Deriver's artifact verifier refuses any http(s) URL in the offline page (R69 build-text H-1).
    expect(CREDIT).not.toMatch(/https?:\/\//u);
  });

  it("leaves the Multi-Chain Deriver, which shows no mark, without the credit or its line", () => {
    const page = deriverPage("--profile", "multi-chain");
    expect(page).not.toContain("dash-header-mark");
    expect(page).not.toContain("<strong>Dash mark:</strong>");
    expect(page).not.toContain("__DASH_MARK_ATTRIBUTION__");
    expect(page).toContain(
      'THIRD_PARTY_NOTICES.md.\n        </p>\n        <p class="field-note">\n          <strong>Project license:</strong>',
    );
  });
});

describe("the Deriver's passport cells name the key trees and libraries of the build", () => {
  /** The lines of the passport cell `label`. */
  const cell = (page, label) =>
    [
      ...new RegExp(`<div><span>${label}</span>((?:<code>[^<]*</code>)+)</div>`, "u")
        .exec(page)[1]
        .matchAll(/<code>([^<]*)<\/code>/gu),
    ].map(([, line]) => line);

  it.each([
    [
      "the Multi-Chain Edition",
      ["--profile", "multi-chain"],
      [
        "BIP32 · secp256k1",
        "SLIP-10 · Ed25519",
        "ZIP-32 · Sapling (Jubjub)",
        "ZIP-32 · Orchard (Pallas)",
        "CIP-1852 · BIP32-Ed25519",
      ],
      [
        "noble-curves 2.5.0 · noble-hashes 2.5.0",
        "scure-bip32 / bip39 2.5.0",
        "noble-ciphers 2.5.0",
        "Dash Orchard 0.14.0 · WebAssembly",
        "Zcash orchard 0.16.0 · WebAssembly",
      ],
    ],
    [
      "the Dash Community Edition",
      ["--profile", "dash-community"],
      ["BIP32 · secp256k1", "SLIP-10 · Ed25519", "ZIP-32 · Orchard (Pallas)"],
      [
        "noble-curves 2.5.0 · noble-hashes 2.5.0",
        "scure-bip32 / bip39 2.5.0",
        "noble-ciphers 2.5.0",
        "Dash Orchard 0.14.0 · WebAssembly",
      ],
    ],
    [
      "Bitcoin derivation alone",
      ["--coins", "bitcoin", "--features", "derive"],
      ["BIP32 · secp256k1"],
      ["noble-curves 2.5.0 · noble-hashes 2.5.0", "scure-bip32 / bip39 2.5.0"],
    ],
    [
      "Cardano derivation alone",
      ["--coins", "cardano", "--features", "derive"],
      ["CIP-1852 · BIP32-Ed25519"],
      ["noble-curves 2.5.0 · noble-hashes 2.5.0", "scure-bip32 / bip39 2.5.0"],
    ],
  ])("in %s", (_, args, trees, libraries) => {
    const page = deriverPage(...args);
    expect(cell(page, "Key trees")).toEqual(trees);
    expect(cell(page, "Crypto libraries")).toEqual(libraries);
    expect(page).not.toMatch(/__DERIVER_[A-Z_]+__/u);
  });

  it("refuses a held library that the dependency paragraph names without its version", () => {
    const selection = { has: () => false, hasCoin: (coin) => coin === "bitcoin" };
    const page = (paragraph) =>
      `<p class="field-note passport-dependencies">${paragraph}</p>__DERIVER_KEY_TREES__ __DERIVER_CRYPTO_LIBRARIES__`;
    const held = "Noble Curves/Hashes 2.5.0, Scure BIP32/BIP39 2.5.0 — MIT.";
    expect(() => applyDeriverPassportCells(page(held), selection)).not.toThrow();
    expect(() =>
      applyDeriverPassportCells(
        page("Noble Curves 2.5.0, Noble Hashes 2.5.0, Scure BIP32/BIP39 2.5.0."),
        selection,
      ),
    ).toThrow(/Noble Curves\/Hashes/u);
    expect(() =>
      applyDeriverPassportCells(
        page(`${held} <span id="passport-noble-ciphers-dependency">Noble Ciphers — MIT.</span>`),
        selection,
      ),
    ).toThrow(/Noble Ciphers/u);
  });
});
