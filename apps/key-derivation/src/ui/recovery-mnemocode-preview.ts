// MnemoCode's Preview cards tab (`mnemocode preview`, entry 7 of its menu): its card designs drawn
// with a random sample phrase, in the same settings as Encode's cards
// (recovery-mnemocode-card-settings.ts), and saved as one file. Nothing here reads a seed phrase:
// the samples are public test data, and not backups.
import { MNEMOCODE_SAMPLE_WORD_COUNTS } from "@ckd/recovery-backup/mnemocode-cards.js";
import type { RecoveryFeature } from "./recovery-feature.js";
import {
  CardOutput,
  SAMPLE_CARDS,
  SAMPLES,
  cardTextFields,
  fillSelect,
} from "./recovery-mnemocode-card-settings.js";
import { CardSave } from "./recovery-mnemocode-card-save.js";
import { required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";

/** Installs the tab: its sample phrase length, the card settings and Save preview. */
function installPreview(context: RecoveryFeatureContext): void {
  const output = new CardOutput(SAMPLES, SAMPLE_CARDS);
  const words = required<HTMLSelectElement>("#mnemocode-preview-words");
  fillSelect(
    words,
    MNEMOCODE_SAMPLE_WORD_COUNTS.map((count) => ({ id: String(count), label: `${count} words` })),
  );
  new CardSave(context, {
    ids: SAMPLE_CARDS.ids,
    root: required("#mnemocode-preview-panel"),
    job: "MnemoCode preview cards",
    texts: {
      drawing: "Drawing the sample cards…",
      stale:
        "Something changed while the preview was drawn, so nothing was saved. Save the preview again.",
      failed: "The preview could not be drawn.",
      saved: "sample cards with a random sample phrase.",
    },
    capture: () => {
      const request = { ...output.settings(), words: Number(words.value), title: output.title };
      return (exporter) => exporter.renderSamples(request);
    },
  });
}

/** Installed with the mnemocode-cards feature, which builds the tab. */
export const recoveryFeature: RecoveryFeature = {
  install: (context) => {
    // Native maxlength counts UTF-16 units and silently truncates text before MnemoCode checks it.
    for (const field of cardTextFields(SAMPLE_CARDS)) field.removeAttribute("maxlength");
    installPreview(context);
  },
};
