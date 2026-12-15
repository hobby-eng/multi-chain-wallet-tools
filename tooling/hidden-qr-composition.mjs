// The parts of the Deriver that keep a record as the hidden record of MnemoCode's hidden QR behind
// a decoy: the SeedQR tab's hidden SeedQR, the share tabs' decoy QR codes, and the QR form both
// use. Each comes only where its tab and MnemoCode are built (key-derivation-composition.mjs).
import { SHARE_QR_TAB_FEATURES } from "./share-qr-form-template.mjs";

/**
 * The SeedQR tab's hidden form and its library, which only seedqr with mnemocode builds. Its decoy
 * fields are MnemoCode's hidden QR's visible text, which come with mnemocode.
 */
const HIDDEN_SEEDQR_MARKERS = [
  "/recovery-seedqr-hidden.ts",
  "/recovery-backup/src/hidden-seedqr.ts",
  "/recovery-backup/src/hidden-seedqr-self-test.ts",
];

/** The features of the share tabs that offer their shares in decoy QR codes. */
const HIDDEN_SHARE_TABS = SHARE_QR_TAB_FEATURES.map(([feature]) => feature);

const withMnemoCode = (features, tabs) =>
  features.has("mnemocode") && tabs.some((tab) => features.has(tab));

/** The source markers of the hidden QR parts, each with the features that need it. */
export const HIDDEN_QR_SOURCE_MARKERS = [
  {
    // A Standard SeedQR kept as the hidden record of MnemoCode's hidden QR behind a decoy.
    label: "Hidden SeedQR (seedqr with mnemocode)",
    needed: (features) => withMnemoCode(features, ["seedqr"]),
    markers: HIDDEN_SEEDQR_MARKERS,
  },
  {
    // Each share kept as the hidden record of its own decoy QR.
    label: "Hidden share QR codes (a share tab with mnemocode)",
    needed: (features) => withMnemoCode(features, HIDDEN_SHARE_TABS),
    markers: ["/recovery-hidden-share-qrs.ts"],
  },
  {
    label: "Hidden QR form (seedqr or a share tab, with mnemocode)",
    needed: (features) => withMnemoCode(features, ["seedqr", ...HIDDEN_SHARE_TABS]),
    markers: ["/recovery-hidden-qr-form.ts"],
  },
];

/** Requires every marker of the hidden QR parts that `features` need, through `requireInput`. */
export function requireHiddenQrInputs(features, requireInput) {
  for (const { label, needed, markers } of HIDDEN_QR_SOURCE_MARKERS)
    if (needed(features)) for (const marker of markers) requireInput(label, marker);
}
