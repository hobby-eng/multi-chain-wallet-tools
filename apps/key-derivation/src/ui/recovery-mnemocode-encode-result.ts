// The blocks of Encode's result for one copy of codes, each a bordered card with its title and its
// buttons on one row: "What to write down" (the codes of the chosen form, concealed until Show, the
// colour swatches labelled in that form, Copy of the one line MnemoCode reads, and Save record),
// "Fingerprints" (one short line, explained in its "?") and, when the extra is chosen, "Masked
// phrase (decoy)" under its warning. The summary above them is the pipeline's; the QR code block
// below is MnemoCodeEncodeQr's.
import type { MnemoCodeEncodeResult } from "@ckd/recovery-backup/mnemocode.js";
import type { MnemoCodeCopy } from "@ckd/recovery-backup/mnemocode-disclosure.js";
import { EncodedForm, Masking } from "@ckd/recovery-backup/mnemocode-facts.js";
import { MNEMOCODE_VERSION } from "@ckd/recovery-backup/mnemocode.js";
import { CopyFeedback } from "@ckd/ui/copy-feedback.js";
import { MnemoCodeDownload } from "./recovery-mnemocode-download.js";
import { repairWordsWritten } from "./recovery-mnemocode-repair-words.js";
import {
  appendPalette,
  appendRememberedWord,
  encodeFingerprints,
  formatLabel,
  mncFileName,
} from "./recovery-mnemocode-results.js";
import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";
import {
  installSecretToggle,
  paragraph,
  required,
  shownTextsIn,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";
import { RenderedSecrets } from "./secrets.js";

/** What the result shown copies and saves; none while no result is shown. */
interface Shown {
  /** The codes as MnemoCode reads them back: one line, repair words last. */
  readonly codes: string;
  readonly record: string;
  readonly recordName: string;
  readonly masked: string | undefined;
}

/** Whether `element` is on the page and shown, not concealed. */
function revealed(element: Element | null): boolean {
  return element?.isConnected === true && !element.classList.contains("concealed");
}

export class EncodeResultView {
  readonly #context: RecoveryFeatureContext;
  readonly #codes = required<HTMLElement>("#mnemocode-encode-result");
  readonly #codesNote = required<HTMLElement>("#mnemocode-encode-codes-note");
  readonly #recordNote = required<HTMLElement>("#mnemocode-encode-record-note");
  readonly #copy = required<HTMLButtonElement>("#mnemocode-encode-copy");
  readonly #saveRecord = required<HTMLButtonElement>("#mnemocode-encode-save-record");
  readonly #fingerprintsBlock = required<HTMLElement>("#mnemocode-fingerprints-output");
  readonly #fingerprints = required<HTMLElement>("#mnemocode-encode-fingerprints");
  readonly #fingerprintsNote = required<HTMLElement>("#mnemocode-encode-fingerprints-note");
  readonly #maskedBlock = required<HTMLElement>("#mnemocode-masked-output");
  readonly #masked = required<HTMLElement>("#mnemocode-masked-result");
  readonly #maskedCopy = required<HTMLButtonElement>("#mnemocode-masked-copy");
  #shown: Shown | undefined;

  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    installSecretToggle(
      "#toggle-mnemocode-created",
      shownTextsIn("#mnemocode-encode-result"),
      "Show",
      "Hide",
      "codes",
    );
    installSecretToggle(
      "#toggle-mnemocode-masked",
      "#mnemocode-masked-result .share-secret",
      "Show",
      "Hide",
      "masked phrase",
    );
    this.#copy.addEventListener("click", () => {
      const shown = this.#shown;
      if (shown !== undefined && this.#ready(this.#codes.querySelector(".share-secret")))
        void CopyFeedback.after(this.#copy, context.writeClipboard(shown.codes));
    });
    this.#saveRecord.addEventListener("click", () => {
      const shown = this.#shown;
      if (shown !== undefined && this.#ready(this.#codes.querySelector(".share-secret")))
        MnemoCodeDownload.text(context, shown.record, shown.recordName, "text/plain");
    });
    this.#maskedCopy.addEventListener("click", () => {
      const masked = this.#shown?.masked;
      if (masked !== undefined && this.#ready(this.#masked.querySelector(".share-secret")))
        void CopyFeedback.after(this.#maskedCopy, context.writeClipboard(masked));
    });
  }

  /** Shows `result`, and `masked`, the masked phrase that the extra asks for, if any. */
  show(result: MnemoCodeEncodeResult, masked: readonly MnemoCodeCopy[]): void {
    this.clear();
    const codes = result.repair?.codes ?? result.payload;
    // Codes that the form writes joined are shown apart; Copy copies them as one line.
    const apart =
      result.repair === undefined
        ? EncodedForm.of(result.format).apartCodes(result.payload)
        : undefined;
    this.#codes.append(paragraph(apart?.join(" ") ?? codes, "concealed share-secret"));
    // The colours of a form written in colours, each labelled as the codes above write it.
    if (result.swatches !== undefined) appendPalette(this.#codes, result.swatches);
    // The Original Seedshift's own last word, which Decode and Restore ask for.
    appendRememberedWord(
      this.#codes,
      result.originalLastWord,
      this.#context.writeClipboard,
      () => this.#context.jobs.ready,
    );
    const label = `${formatLabel(result.format)} of ${Masking.of(result.mode).holds}`;
    this.#codesNote.textContent =
      result.repair === undefined
        ? `${label}.`
        : `${label}, then ${result.repair.count} repair words. ${repairWordsWritten(result.repair.count)}`;
    this.#recordNote.textContent =
      (result.repair === undefined
        ? "Save record saves the MNC1 record: the mode, the representation and the codes."
        : `Save record saves the MNC2 record: the mode, the representation, the codes and the ${result.repair.count} repair words.`) +
      ` Made by MnemoCode ${MNEMOCODE_VERSION}. Dates are not saved: keep them apart.`;
    const fingerprints = encodeFingerprints(
      result.mode,
      result.originalFingerprint,
      result.encodedFingerprint,
    );
    this.#fingerprints.textContent = fingerprints.line;
    this.#fingerprintsNote.textContent = fingerprints.note;
    this.#fingerprintsBlock.hidden = false;
    const [copy] = masked;
    if (copy !== undefined) {
      this.#masked.append(
        paragraph(copy.note, "warning-callout"),
        paragraph(copy.apart?.join(" ") ?? copy.text, "concealed share-secret"),
      );
      this.#maskedBlock.hidden = false;
    }
    this.#shown = {
      codes,
      record: result.record,
      recordName: mncFileName(result.mode, result.format),
      masked: copy?.text,
    };
    // A new result starts concealed, with Show and its actions to match.
    for (const block of [this.#codes, this.#masked])
      block.closest("[data-secret-scope]")?.dispatchEvent(new CustomEvent("secret-content-reset"));
  }

  /** Takes the result back: its texts, wiped as far as the page can, and its notes. */
  clear(): void {
    this.#shown = undefined;
    RenderedSecrets.replace(this.#codes);
    RenderedSecrets.replace(this.#masked);
    for (const note of [
      this.#codesNote,
      this.#recordNote,
      this.#fingerprints,
      this.#fingerprintsNote,
    ])
      note.textContent = "";
    this.#fingerprintsBlock.hidden = true;
    this.#maskedBlock.hidden = true;
    for (const toggle of ["#toggle-mnemocode-created", "#toggle-mnemocode-masked"])
      RecoverySecretLifecycle.concealControl(required<HTMLButtonElement>(toggle));
  }

  /** Whether `text` is shown and MnemoCode is still ready, as a Copy or a Save needs. */
  #ready(text: Element | null): boolean {
    return revealed(text) && this.#context.jobs.ready;
  }
}
