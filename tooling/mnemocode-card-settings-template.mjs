// The settings of MnemoCode's cards, written once (apps/key-derivation/src/partials/
// mnemocode-card-settings.html) for the two places that print cards: Encode's card stage, whose ids
// begin "mnemocode-card", and the Preview cards tab, whose ids begin "mnemocode-preview". The page's
// CardOutput (recovery-mnemocode-card-settings.ts) reads either set by its prefix. Encode's cards
// take no QR choice of their own: they print the QR code that Encode's QR choice makes.
import { readFileSync } from "node:fs";
import { removeElementById } from "./html-elements.mjs";
import { expandPrefixedMarkers } from "./prefixed-markers.mjs";

const SOURCE = new URL(
  "../apps/key-derivation/src/partials/mnemocode-card-settings.html",
  import.meta.url,
);
const PREFIX_TOKEN = "__MNEMOCODE_PREFIX__";
const MARKER_NAME = "MNEMOCODE_CARD_SETTINGS";
/** The places that print cards, by the prefix of their ids. */
export const CARD_SETTINGS_PREFIXES = Object.freeze(["mnemocode-card", "mnemocode-preview"]);
/** The places whose cards follow a QR choice made elsewhere: Encode's, stage 5. */
const QR_CHOSEN_ELSEWHERE = new Set(["mnemocode-card"]);

/** Build-time card settings for `<!-- MNEMOCODE_CARD_SETTINGS: prefix -->`. */
export class MnemoCodeCardSettingsTemplate {
  // Read once across all edition renders.
  static #source;

  /** The settings with the ids of `prefix`, one of CARD_SETTINGS_PREFIXES. */
  render(prefix) {
    if (!CARD_SETTINGS_PREFIXES.includes(prefix))
      throw new Error(`Invalid MnemoCode card settings prefix: ${String(prefix)}.`);
    const source = (MnemoCodeCardSettingsTemplate.#source ??= readFileSync(SOURCE, "utf8"));
    const settings = source.replaceAll(PREFIX_TOKEN, prefix);
    return QR_CHOSEN_ELSEWHERE.has(prefix)
      ? removeElementById(settings, `${prefix}-qr-field`, "MnemoCode card settings")
      : settings;
  }

  /** Expand every card settings marker before coin and feature admission. */
  expand(template) {
    return expandPrefixedMarkers(template, {
      name: MARKER_NAME,
      label: "MnemoCode card settings",
      render: (prefix) => this.render(prefix),
    });
  }
}
