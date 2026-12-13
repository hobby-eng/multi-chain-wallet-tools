import { removeElementById } from "./html-elements.mjs";

/** Whether the selection `f` has one of `features`. */
const hasAny = (f, features) => features.some((feature) => f.has(feature));

/**
 * The parts of each tool's release passport that only some builds have, each with the selection
 * whose bundle holds its library (R65 M-2; R66 M-1, M-2, M-3, L-2). A part is an element of the
 * tool's page template, a `<span>` of its passport or a paragraph, whose id is the key here; a
 * library named outside the parts is in every build of the tool.
 *
 * Each condition is read from the esbuild bundle graphs of real builds (metafile inputs with bytes
 * in the output, every bundle of the page and its workers): all 508 Inspector, 164 Scanner and 34
 * Viewer jobs of the build matrix, and the Deriver's probed selections. Each version is checked
 * against its lock by tooling/verify-project-facts.mjs.
 */
export const RELEASE_PASSPORT_PARTS = Object.freeze({
  "key-derivation": Object.freeze([
    // The QR image reader of the backup methods' imports (packages/shared-ui/src/qr-image-import.ts);
    // the sskr and mnemocode-cards features need MnemoCode.
    [
      "passport-qr-dependency",
      (f) => hasAny(f, ["seedqr", "mnemocode", "mhfe", "slip39", "codex32", "gordian-envelope"]),
    ],
    // AES for BIP38 encryption, and FF1 for Zcash's Sapling diversifiers.
    ["passport-noble-ciphers-dependency", (f) => f.has("bip38-encrypt") || f.hasCoin("zcash")],
    // Bitcoin's multisig wallet and its BIP-322 message signer.
    [
      "passport-scure-btc-signer-dependency",
      (f) => f.hasCoin("bitcoin") && (f.has("multisig") || f.has("message-signing")),
    ],
    // MnemoCode's WebAssembly, one file per edition whatever the features, embeds the font, the
    // map, the card artwork and the DMC thread colours (CC BY 4.0) that this part credits (R67 M-1).
    ["passport-mnemocode-dependency", (f) => f.has("mnemocode")],
    ["passport-mhfe-dependency", (f) => f.has("mhfe")],
    // btcutil-js verifies the BIP-322 messages of Bitcoin's message signing.
    ["passport-btcutil-dependency", (f) => f.hasCoin("bitcoin") && f.has("message-signing")],
    ["passport-dash-orchard-dependency", (f) => f.hasCoin("dash")],
    ["passport-dash-attribution", (f) => f.hasCoin("dash")],
    ["passport-zcash-orchard-dependency", (f) => f.hasCoin("zcash")],
    ["passport-codex32-dependency", (f) => f.has("codex32")],
    ["passport-gordian-envelope-dependency", (f) => f.has("gordian-envelope")],
    // The glue of the project's own WebAssembly modules (tooling/wasm-modules.mjs); MHFE and
    // MnemoCode name theirs in their own notices.
    [
      "passport-wasm-bindgen-dependency",
      (f) =>
        f.hasCoin("dash") || f.hasCoin("zcash") || f.has("codex32") || f.has("gordian-envelope"),
    ],
  ]),
  "psbt-inspector": Object.freeze([
    // Every workflow but raw Script decoding handles keys or signatures.
    [
      "psbt-passport-noble-curves-dependency",
      (f) =>
        hasAny(f, [
          "psbt-decoder",
          "descriptor-decoder",
          "policy-builder",
          "multisig-wallet",
          "message-verification",
          "bip38-decrypt",
        ]),
    ],
    // The policy engine and the descriptor decoder: Miniscript, with its bip68, and BIP32.
    [
      "psbt-passport-miniscript-dependency",
      (f) => hasAny(f, ["descriptor-decoder", "policy-builder", "multisig-wallet"]),
    ],
    // Bitcoin's PSBT fields and Taproot outputs; its PSBT decoder alone leaves micro-packed out.
    [
      "psbt-passport-scure-btc-signer-dependency",
      (f) =>
        f.hasCoin("bitcoin") &&
        hasAny(f, ["psbt-decoder", "descriptor-decoder", "policy-builder", "multisig-wallet"]),
    ],
    [
      "psbt-passport-micro-packed-dependency",
      (f) =>
        f.hasCoin("bitcoin") &&
        hasAny(f, ["descriptor-decoder", "policy-builder", "multisig-wallet"]),
    ],
    // AES for BIP38 decryption.
    ["psbt-passport-noble-ciphers-dependency", (f) => f.has("bip38-decrypt")],
    // The QR codes of the multisig wallet's addresses.
    ["psbt-passport-uqr-dependency", (f) => f.has("multisig-wallet")],
  ]),
  "discovery-scanner": Object.freeze([
    // The phrase's NFKD tables and MnemoCode's candidate lists come with seed discovery. The
    // Scanner's MnemoCode file holds the candidate lists only, none of the Deriver's embedded data.
    ["recovery-passport-unicode-dependency", (f) => f.has("seed-discovery")],
    ["recovery-passport-mnemocode-dependency", (f) => f.has("seed-discovery")],
    ["recovery-passport-evo-sdk-dependency", (f) => f.hasCoin("dash")],
    ["recovery-passport-dash-orchard-dependency", (f) => f.hasCoin("dash")],
    ["recovery-passport-dash-attribution", (f) => f.hasCoin("dash")],
  ]),
  "activity-viewer": Object.freeze([
    ["viewer-passport-evo-sdk-dependency", (f) => f.hasCoin("dash")],
    ["viewer-passport-dash-orchard-dependency", (f) => f.hasCoin("dash")],
  ]),
});

/** Whether the bundle of `selection` holds the library of `toolId`'s passport part `id`. */
export function passportPartBundled(toolId, id, selection) {
  const part = RELEASE_PASSPORT_PARTS[toolId].find(([partId]) => partId === id);
  if (part === undefined) throw new Error(`The ${toolId} release passport has no part ${id}.`);
  return part[1](selection);
}

/**
 * Removes the passport parts of `toolId` whose library the bundle of `selection` does not hold. A
 * part that the template does not have, as in another tool's page, is left alone.
 */
export function applyReleasePassport(template, toolId, selection) {
  let rendered = template;
  for (const [id, bundled] of RELEASE_PASSPORT_PARTS[toolId])
    if (rendered.includes(`id="${id}"`) && !bundled(selection))
      rendered = removeElementById(rendered, id, `The ${toolId} release passport`);
  return rendered;
}
