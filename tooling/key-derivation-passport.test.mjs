// The Deriver's release passport names each bundled library exactly where the build holds it
// (R65 M-2). The page is rendered as apps/key-derivation/scripts/build-key-derivation-html.mjs
// renders it: the profile template, then the feature template. Which selection bundles which
// library was read from the bundle graphs of real builds (esbuild's metafile); the versions are
// checked against their locks by tooling/verify-project-facts.mjs.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyProfileTemplate, getToolBuild, parseBuildProfile } from "./build-profiles.mjs";
import { passportLines } from "./composition-test-helpers.mjs";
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
const MNEMOCODE =
  "MnemoCode 0.3.0 — MIT OR Apache-2.0, a WebAssembly file with the DejaVu Sans font subset — Bitstream Vera license, Natural Earth map data — public domain, and card artwork — MIT OR Apache-2.0, generated images; the licences of its Rust crates are in MnemoCode-THIRD_PARTY_NOTICES.md; fflate 0.8.4 — MIT.";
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
