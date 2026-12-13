// The cells of the Deriver's release passport that the build writes: the key-tree standards of the
// coins and features it contains, and its main cryptographic libraries. The libraries and their
// versions are read from the passport's own dependency paragraph, after the parts the build does
// not hold have left it (tooling/release-passports.mjs), so the cell and the paragraph name the
// same versions; tooling/verify-project-facts.mjs checks those against the locks.
import { passportPartBundled } from "./release-passports.mjs";
import { hasSingleKeyKind, needsSharedModule } from "./single-key-coins.mjs";

const KEY_TREES_MARKER = "__DERIVER_KEY_TREES__";
const CRYPTO_LIBRARIES_MARKER = "__DERIVER_CRYPTO_LIBRARIES__";

/** The passport parts of the Orchard libraries, whose versions the Crypto libraries cell shows. */
const ORCHARD_PARTS = Object.freeze([
  "passport-dash-orchard-dependency",
  "passport-zcash-orchard-dependency",
]);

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
  // Dash's Shielded keys and Zcash's Orchard keys: wherever the build holds an Orchard library.
  [
    "ZIP-32 · Orchard (Pallas)",
    (f) => ORCHARD_PARTS.some((part) => passportPartBundled("key-derivation", part, f)),
  ],
  ["CIP-1852 · BIP32-Ed25519", (f) => hasSingleKeyKind(f.hasCoin, "bip32-ed25519")],
]);

/**
 * The main cryptographic libraries, each as the dependency paragraph names it (the text before its
 * version), as the cell shows it, and the passport part that names it where only some builds hold
 * it; a library without a part is in every build.
 * @help deriver-passport-crypto-libraries
 */
const CRYPTO_LIBRARIES = Object.freeze([
  {
    prefix: "Noble Curves/Hashes ",
    show: (version) => `noble-curves ${version} · noble-hashes ${version}`,
  },
  { prefix: "Scure BIP32/BIP39 ", show: (version) => `scure-bip32 / bip39 ${version}` },
  {
    prefix: "Noble Ciphers ",
    show: (version) => `noble-ciphers ${version}`,
    part: "passport-noble-ciphers-dependency",
  },
  {
    prefix: "Dash Orchard ",
    show: (version) => `Dash Orchard ${version} · WebAssembly`,
    part: ORCHARD_PARTS[0],
  },
  {
    prefix: "Zcash orchard ",
    show: (version) => `Zcash orchard ${version} · WebAssembly`,
    part: ORCHARD_PARTS[1],
  },
]);

const lines = (texts) => texts.map((text) => `<code>${text}</code>`).join("");

/** The text of the passport's dependency paragraph in `page`, tags and line breaks removed. */
function dependencyText(page) {
  const paragraph = /<p class="field-note passport-dependencies">([\s\S]*?)<\/p>/u.exec(page)?.[1];
  if (paragraph === undefined) throw new Error("The Deriver page has no dependency passport.");
  return paragraph.replace(/<[^>]+>/gu, " ").replace(/\s+/gu, " ");
}

/**
 * The libraries of CRYPTO_LIBRARIES that `page` holds, with the versions its dependency paragraph
 * names: each library without a part, and each whose part survived applyReleasePassport. A held
 * library that the paragraph does not name with a version is refused, so a reworded paragraph
 * cannot drop it from the cell.
 */
function cryptoLibraries(page) {
  const text = dependencyText(page);
  return CRYPTO_LIBRARIES.flatMap(({ prefix, show, part }) => {
    if (part !== undefined && !page.includes(`id="${part}"`)) return [];
    const version = new RegExp(
      `(?<![\\w@/.-])${prefix.replace("/", "\\/")}(\\d+\\.\\d+\\.\\d+)`,
      "u",
    ).exec(text)?.[1];
    if (version === undefined)
      throw new Error(`The Deriver's dependency passport names no version of ${prefix.trim()}.`);
    return [show(version)];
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
  if (trees.length === 0) throw new Error("The Deriver passport names no key tree.");
  return page
    .replace(KEY_TREES_MARKER, lines(trees))
    .replace(CRYPTO_LIBRARIES_MARKER, lines(libraries));
}
