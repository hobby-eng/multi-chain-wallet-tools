// The QR form of the share tabs, written once: the template names it in each tab by a comment
// `<!-- SHARE_QR_FORM: <tab> -->`, which the build replaces with the choice of ordinary QR codes or
// QR codes hidden in decoys, and the decoy's kind, fields and Generate. `<tab>` is the prefix of
// the tab's ids (`#<tab>-qr-form`, `#<tab>-decoy`), which the page reads
// (apps/key-derivation/src/ui/recovery-hidden-qr-form.ts). A build without MnemoCode removes the
// form (key-derivation-features.mjs). The Generate "?" is MnemoCode's mark, expanded after this.
import { optionHelp } from "./help-markup.mjs";

const MARKER_PATTERN = /<!--\s*SHARE_QR_FORM\s*:\s*([a-z0-9-]+)\s*-->/gu;

/**
 * The tabs whose shares or records can go into decoy QR codes, each with its feature: the one
 * table of them, which the composition and the help read. Each tab's form and decoy have
 * their own anchors in docs/HELP.md, which share one section.
 * @help deriver-slip39-qr-form
 * @help deriver-sskr-qr-form
 * @help deriver-codex32-qr-form
 * @help deriver-envelope-qr-form
 * @help deriver-slip39-decoy
 * @help deriver-sskr-decoy
 * @help deriver-codex32-decoy
 * @help deriver-envelope-decoy
 */
export const SHARE_QR_TAB_FEATURES = Object.freeze([
  // [the tab's feature, the prefix of its QR form's ids]
  ["slip39", "slip39"],
  ["sskr", "sskr"],
  ["codex32", "codex32"],
  ["gordian-envelope", "envelope"],
]);

/** The id prefixes of the share tabs' QR forms. */
export const SHARE_QR_TABS = SHARE_QR_TAB_FEATURES.map(([, tab]) => tab);

/** What the form's "?" says. */
const HIDDEN_HELP = [
  "Each share or record goes into its own QR code that shows something harmless, such as a contact card or a Wi-Fi network. Phone cameras see only that decoy; this Deriver and MnemoCode read the share. Generate gives every share its own invented decoy of the kind you choose.",
  "It is camouflage, not encryption: anyone who knows the format reads the share. Put nothing private in the decoys, and print each saved PNG at actual size.",
];

export class ShareQrFormTemplate {
  /** The form of `tab`; refuses a tab that offers none. */
  render(tab) {
    if (!SHARE_QR_TABS.includes(tab)) throw new Error(`No share QR form for the tab ${tab}.`);
    const help = optionHelp(
      `deriver-${tab}-qr-form`,
      "What QR codes hidden in decoys are",
      "Hidden in decoy QR codes",
      HIDDEN_HELP,
    );
    return `<fieldset id="${tab}-qr-form" class="choice-group">
  <legend>QR codes</legend>
  <label class="checkbox-row" for="${tab}-qr-form-ordinary"><input id="${tab}-qr-form-ordinary" type="radio" name="${tab}-qr-form" value="ordinary" checked /> Ordinary QR codes</label>
  <div class="field-heading-row">
    <label class="checkbox-row" for="${tab}-qr-form-hidden"><input id="${tab}-qr-form-hidden" type="radio" name="${tab}-qr-form" value="hidden" /> Hidden in decoy QR codes</label>
    ${help}
  </div>
</fieldset>
<div id="${tab}-decoy" class="operation-block" hidden data-doc="deriver-${tab}-decoy">
  <div class="field-heading-row">
    <label for="${tab}-decoy-kind">Decoy</label>
    <button id="${tab}-decoy-generate" class="secondary compact" type="button">Generate</button>
    <!-- MNEMOCODE_HELP: decoy-samples ${tab} -->
  </div>
  <select id="${tab}-decoy-kind"></select>
  <div id="${tab}-decoy-fields" class="operation-block"></div>
</div>`;
  }

  /** `template` with every marker replaced by its tab's form. */
  expand(template) {
    return template.replace(MARKER_PATTERN, (_marker, tab) => this.render(tab));
  }
}
