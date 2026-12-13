import type { MnemoCodeFormat, MnemoCodeMode } from "@ckd/recovery-backup/mnemocode.js";

/** Shared explanation beside original, recovered and encoded fingerprint displays (DOC-05). */
export const MNEMOCODE_FINGERPRINT_NOTICE = "They do not reveal the phrase.";
/** Unambiguous explanation where a nearby list also contains phrases or their codes. */
export const MNEMOCODE_FINGERPRINT_EXPLANATION = `The fingerprints are short comparison values. ${MNEMOCODE_FINGERPRINT_NOTICE}`;

/** The name of each transformation mode in the page's selects. */
export const MNEMOCODE_MODE_TITLES: Readonly<Record<MnemoCodeMode, string>> = {
  direct: "No Seedshift",
  seedshift: "MnemoCode Seedshift",
  "seedshift-legacy": "Original Seedshift",
};

/** The name of each form, numbered and listed in MnemoCode's order of forms (ENCODED_FORMATS). */
export const MNEMOCODE_FORMAT_TITLES: Readonly<Record<MnemoCodeFormat, string>> = {
  english: "1 · English BIP39 words",
  indexes: "2 · BIP39 word numbers",
  unicode: "3 · Mapped Unicode code points",
  "colors-unicode": "4 · Color Unicode code points",
  colors: "5 · #RRGGBB colors",
};

/** The Decode and Re-encode choice that reads the representation from the input itself. */
export const MNEMOCODE_AUTO_FORMAT_TITLE = "Auto-detect";

/**
 * Embroidery, Encode's sixth representation after MnemoCode's five forms, as its menu lists it: the
 * phrase hidden in the legend of a cross-stitch pattern instead of written as codes.
 */
export const MNEMOCODE_EMBROIDERY = Object.freeze({
  value: "embroidery",
  title: "6 · Embroidery: a cross-stitch pattern",
} as const);
