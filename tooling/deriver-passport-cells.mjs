// The cells of the Deriver's release passport that the build writes: the key-tree standards of the
// coins and features it contains, and its main cryptographic libraries. The libraries and their
// versions are read from the passport's own dependency paragraph, after the parts the build does
// not hold have left it (tooling/release-passports.mjs), so the cell and the paragraph name the
// same versions; tooling/verify-project-facts.mjs checks those against the locks.
import { hasSingleKeyKind, needsSharedModule } from "./single-key-coins.mjs";

const KEY_TREES_MARKER = "__DERIVER_KEY_TREES__";
const CRYPTO_LIBRARIES_MARKER = "__DERIVER_CRYPTO_LIBRARIES__";

/**
 * Each key-tree standard with its curve, and whether the selection `f` derives by it.
 * @help deriver-passport-key-trees
 */
const KEY_TREES = Object.freeze([
  // Bitcoin's, Dash's and Ethereum's keys, the BIP44 single-key coins', and BIP85's child entropy.
  [
    "BIP32 · secp256k1",
    (f) =>
      ["bitcoin", "dash", "ethereum"].some((coin) => f.hasCoin(coin)) ||
      hasSingleKeyKind(f.hasCoin, "bip44") ||
      f.has("bip85"),
  ],
  // The Ed25519 coins, and Dash's Platform node key (DIP28).
  ["SLIP-10 · Ed25519", (f) => needsSharedModule(f.hasCoin, "slip10-ed25519")],
  ["ZIP-32 · Sapling (Jubjub)", (f) => hasSingleKeyKind(f.hasCoin, "zip32-sapling")],
  // Dash's Shielded keys and Zcash's Orchard keys.
  ["ZIP-32 · Orchard (Pallas)", (f) => f.hasCoin("dash") || f.hasCoin("zcash")],
  ["CIP-1852 · BIP32-Ed25519", (f) => hasSingleKeyKind(f.hasCoin, "bip32-ed25519")],
]);

/**
 * The main cryptographic libraries, each as the dependency paragraph names it (the text before its
 * version) and as the cell shows it.
 * @help deriver-passport-crypto-libraries
 */
const CRYPTO_LIBRARIES = Object.freeze([
  ["Noble Curves/Hashes ", (version) => `noble-curves ${version} · noble-hashes ${version}`],
  ["Scure BIP32/BIP39 ", (version) => `scure-bip32 / bip39 ${version}`],
  ["Noble Ciphers ", (version) => `noble-ciphers ${version}`],
  ["Dash Orchard ", (version) => `Dash Orchard ${version} · WebAssembly`],
  ["Zcash orchard ", (version) => `Zcash orchard ${version} · WebAssembly`],
]);

const lines = (texts) => texts.map((text) => `<code>${text}</code>`).join("");

/** The text of the passport's dependency paragraph in `page`, tags and line breaks removed. */
function dependencyText(page) {
  const paragraph = /<p class="field-note passport-dependencies">([\s\S]*?)<\/p>/u.exec(page)?.[1];
  if (paragraph === undefined) throw new Error("The Deriver page has no dependency passport.");
  return paragraph.replace(/<[^>]+>/gu, " ").replace(/\s+/gu, " ");
}

/** The libraries of CRYPTO_LIBRARIES that the paragraph of `page` names, with their versions. */
function cryptoLibraries(page) {
  const text = dependencyText(page);
  return CRYPTO_LIBRARIES.flatMap(([prefix, show]) => {
    const version = new RegExp(
      `(?<![\\w@/.-])${prefix.replace("/", "\\/")}(\\d+\\.\\d+\\.\\d+)`,
      "u",
    ).exec(text)?.[1];
    return version === undefined ? [] : [show(version)];
  });
}

/**
 * Writes the Key trees and Crypto libraries cells of the Deriver page `page` for `features`; a
 * part of the page without the passport is left as it is.
 */
export function applyDeriverPassportCells(page, features) {
  if (!page.includes(KEY_TREES_MARKER)) return page;
  const trees = KEY_TREES.filter(([, derives]) => derives(features)).map(([tree]) => tree);
  const libraries = cryptoLibraries(page);
  if (trees.length === 0 || libraries.length === 0)
    throw new Error("The Deriver passport names no key tree or no cryptographic library.");
  return page
    .replace(KEY_TREES_MARKER, lines(trees))
    .replace(CRYPTO_LIBRARIES_MARKER, lines(libraries));
}
