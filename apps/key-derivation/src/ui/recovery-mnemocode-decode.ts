import { readHiddenQrRecord } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
import { RenderedSecrets } from "./secrets.js";
import { qrText } from "@ckd/ui/qr-text.js";
// The Decode tab of the MnemoCode panel: a record or a raw representation back into the BIP39
// phrase. The input comes first because a record names its own mode and representation, and an
// MNC2 record its repair words; the selects, the dates field and the Original Seedshift's last word
// follow what the record says. Raw codes may end with repair words, which put a few wrong codes
// right and fill each ? without a search; without them, codes marked with ? are searched. A
// SeedStitch legend line stands for the word numbers of the phrase it holds; the legend does not
// say whether or how the phrase was masked, so the mode chosen says it, as MnemoCode's decode asks.
import { decodeMnemoCode, mnemoCodeTakesDates } from "@ckd/recovery-backup/mnemocode.js";
import { mnemocode } from "@ckd/recovery-backup/mnemocode-engine.js";
import { MISSING_CODES_TEXTS } from "@ckd/recovery-backup/mnemocode-facts.js";
import {
  legendCorrectionWarning,
  readStitchShareLegendLine,
} from "@ckd/recovery-backup/mnemocode-stitch.js";
import type { MnemoCodeMode, MnemoCodeFormat } from "@ckd/recovery-backup/mnemocode.js";
import {
  MNEMOCODE_AUTO_FORMAT_HELP,
  MNEMOCODE_DECODE_MODE_HELP,
  MNEMOCODE_FORMAT_HELP,
} from "./recovery-mnemocode-help.js";
import {
  DatesField,
  LastWordField,
  installOptionHelp,
  installModeAndFormatChoices,
  installPhraseWordCounts,
} from "./recovery-mnemocode-fields.js";
import { renderFoundCodes, renderMissingCodesList } from "./recovery-mnemocode-results.js";
import {
  MnemoCodeMissingCodes,
  type MissingCodesFound,
} from "./recovery-mnemocode-missing-codes.js";
import {
  installSecretToggle,
  paragraph,
  required,
  type RecoveryFeatureContext,
  installFieldImports,
  RECORD_FILE_IMPORT,
} from "./recovery-workspace-shared.js";
import { installStitchPdfImport } from "./recovery-mnemocode-stitch-pdf.js";
import { BackupFilePick } from "./recovery-mnemocode-file-pick.js";
import type { ChosenBackup } from "@ckd/recovery-backup/mnemocode-files.js";
import { CARDS_WORD_COUNT_NOTE } from "@ckd/recovery-backup/mnemocode-files.js";
import { handOverShare } from "./recovery-mnemocode-share-handover.js";
import { InputRevision } from "./recovery-input-revision.js";
import { clearWithReadiness } from "./recovery-mnemocode-section-run.js";
import { attachMnemoCodeWordHints } from "./recovery-mnemocode-word-hints.js";
import { DecodeInput } from "./recovery-mnemocode-decode-input.js";
import { DecodeResultView } from "./recovery-mnemocode-decode-result.js";

export class MnemoCodeDecodeTab {
  readonly #context: RecoveryFeatureContext;
  readonly #input = new DecodeInput();
  readonly #dates = new DatesField("decode");
  readonly #lastWord = new LastWordField("decode");
  readonly #result = required<HTMLElement>("#mnemocode-decode-result");
  readonly #view: DecodeResultView;
  readonly #inputKind = required<HTMLFieldSetElement>("#mnemocode-decode-input-kind");
  /** The search of codes marked with ?, which MnemoCode's decode offers. */
  readonly #missing: MnemoCodeMissingCodes;
  /** The text a QR image gave, to tell a share from a QR code from one typed. */
  #qrText: string | undefined;
  /** Every captured Decode factor owns both asynchronous publication and its result actions. */
  readonly #inputs: InputRevision;

  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    this.#view = new DecodeResultView(context, this.#result);
    installModeAndFormatChoices("decode", true);
    this.#missing = new MnemoCodeMissingCodes(
      context,
      () => required<HTMLTextAreaElement>("#mnemocode-decode-dates").value,
      (found) => this.#showFound(found),
      () => {
        const current = this.#inputs.capture();
        RenderedSecrets.replace(this.#result);
        return current;
      },
    );
    this.#result.dataset.resultInteraction = "";
    const field = this.#input.field;
    this.#inputs = new InputRevision(field, () => {
      RenderedSecrets.replace(this.#result);
      this.#missing.revise();
    });
    installPhraseWordCounts(this.#input.words);
    const choices = [this.#input.mode, this.#input.format, this.#input.words];
    for (const input of [...choices, this.#input.repair.select, this.#dates.input])
      this.#inputs.watch(input);
    this.#inputs.watch(this.#lastWord.input);
    installSecretToggle(
      "#toggle-mnemocode-decode-last-word",
      "#mnemocode-decode-last-word",
      "Show",
      "Hide",
      "last word",
    );
    attachMnemoCodeWordHints(this.#lastWord.input, "phrase");
    this.#inputs.watch(this.#inputKind);
    // A different interpretation needs a fresh Decode, without resetting the chosen radio.
    for (const type of ["input", "change"]) {
      this.#inputKind.addEventListener(type, () => this.#missing.hide());
    }
    this.#inputs.watch(required<HTMLElement>("#mnemocode-decode-missing"));
    this.#inputs.bindPageLifetime();
    // A phrase decoded before the workspace lost readiness goes with it, as Encode's record does
    // (R66 L-1).
    clearWithReadiness(context.jobs, () => this.#inputs.revise());
    installOptionHelp(
      this.#input.mode,
      "#mnemocode-decode-mode-help",
      (value) => MNEMOCODE_DECODE_MODE_HELP[value as MnemoCodeMode],
    );
    installOptionHelp(this.#input.format, "#mnemocode-decode-format-help", (value) =>
      value === "auto"
        ? MNEMOCODE_AUTO_FORMAT_HELP
        : MNEMOCODE_FORMAT_HELP[value as MnemoCodeFormat],
    );
    this.#installImports();
    new BackupFilePick(context, "decode", "both", (chosen) => this.#fill(chosen));
    attachMnemoCodeWordHints(field, "codes");
    for (const input of [field, ...choices, this.#input.repair.select, this.#dates.input]) {
      input.addEventListener("input", () => this.#inputChanged());
      input.addEventListener("change", () => this.#inputChanged());
    }
    this.#readHeader();
    required<HTMLButtonElement>("#decode-mnemocode").addEventListener("click", () =>
      this.#decode(),
    );
  }

  /**
   * A record file, a QR code image and a pattern's PDF fill the field; the first two are read
   * whole, as the codes of a file other than cards are.
   */
  #installImports(): void {
    const say = (message: string): void => RenderedSecrets.text(this.#result, message);
    installFieldImports(this.#input.field, say, {
      file: { ...RECORD_FILE_IMPORT, normalize: (text) => this.#input.whole.remember(text.trim()) },
      qr: {
        readHidden: readHiddenQrRecord,
        onDecoded: (decoded) => {
          const text = this.#input.whole.remember(qrText(decoded).trim());
          this.#qrText = text;
          // A share read from a QR code goes to Restore at once, as MnemoCode's decode sends it.
          queueMicrotask(() => {
            if (this.#input.field.value.trim() !== text || !this.#context.jobs.ready) return;
            try {
              if (mnemocode().shareKind(text) === "share") this.#decode();
            } catch (cause) {
              say(cause instanceof Error ? cause.message : "The share input could not be read.");
            }
          });
          return text;
        },
      },
    });
    installStitchPdfImport(this.#input.field, say);
  }

  #inputChanged(): void {
    // A search of other codes, or of the same ones read otherwise, is offered anew by Decode.
    this.#missing.hide();
    // What the text is is asked again for another text.
    this.#inputKind.hidden = true;
    for (const radio of this.#kindRadios()) radio.checked = false;
    this.#input.changed((mode) => this.#showFieldsFor(mode));
  }

  #readHeader(): void {
    this.#input.readHeader((mode) => this.#showFieldsFor(mode));
  }

  /** The dates field and the last word, only for a mode that takes them. */
  #showFieldsFor(mode: MnemoCodeMode): void {
    this.#dates.showFor(mode);
    this.#lastWord.showFor(mode);
  }

  /**
   * Fills the field with what the files gave, as if it were typed: a backup's codes in their form,
   * whose word count is asked for cards, or a set of shares, which goes to Restore. Codes of a file
   * other than cards are read whole.
   */
  #fill(chosen: ChosenBackup): void {
    RenderedSecrets.replace(this.#result);
    if (chosen.kind === "shares") {
      if (!handOverShare({ text: chosen.shares.join("\n"), fromQr: false }))
        RenderedSecrets.text(
          this.#result,
          "These are Shamir shares, and this build cannot restore from shares.",
        );
      return;
    }
    if (chosen.cards === undefined) this.#input.whole.remember(chosen.text);
    else this.#input.whole.forget();
    this.#input.field.value = chosen.text;
    if (chosen.form !== undefined && chosen.form !== "legend")
      this.#input.format.value = chosen.form;
    this.#input.field.dispatchEvent(new Event("input", { bubbles: true }));
    if (chosen.cards !== undefined) {
      RenderedSecrets.text(this.#result, CARDS_WORD_COUNT_NOTE);
      this.#input.words.focus();
    }
  }

  #kindRadios(): HTMLInputElement[] {
    return [...this.#inputKind.querySelectorAll<HTMLInputElement>("input[type=radio]")];
  }

  /**
   * Whether the whole share text goes to Restore: a definite share part routes the whole input, one
   * that may also be the codes as the person answers; true when Restore took it.
   */
  #handedOver(): boolean {
    const text = this.#input.field.value.trim();
    // A share pattern's legend line is a share: Restore reads it, as MnemoCode's decode sends it.
    const kind =
      readStitchShareLegendLine(text) === undefined ? mnemocode().shareKind(text) : "share";
    if (kind === undefined) return false;
    const answer = this.#kindRadios().find((radio) => radio.checked)?.value;
    if (kind === "either" && answer === undefined) {
      this.#inputKind.hidden = false;
      this.#result.append(
        paragraph("Choose what these codes are, then press Decode again.", "field-note"),
      );
      return true;
    }
    if (kind === "either" && answer === "codes") return false;
    if (handOverShare({ text, fromQr: text === this.#qrText })) {
      this.#result.append(
        paragraph(
          "The share text went to Restore. Every part and its line boundaries were kept.",
          "field-note",
        ),
      );
      return true;
    }
    this.#result.append(
      paragraph(
        "This is a Shamir share, and this build cannot restore from shares.",
        "warning-callout",
      ),
    );
    return true;
  }

  #decode(): void {
    this.#input.flushFingerprint();
    const current = this.#inputs.capture();
    RenderedSecrets.replace(this.#result);
    try {
      if (this.#handedOver()) return;
      const backup = this.#input.backup();
      if ("refused" in backup) throw backup.refused;
      const { text, legend } = backup;
      const choice = this.#input.choice(backup);
      // Codes marked with ? are searched, as MnemoCode's decode searches them, unless repair
      // words follow them, which fill each ? themselves.
      if (
        choice.layout?.repair === undefined &&
        this.#missing.offer(text, choice.format, choice.mode, choice.layout?.words)
      ) {
        this.#result.append(
          paragraph(
            "Some codes cannot be read: choose below how MnemoCode can tell them.",
            "field-note",
          ),
        );
        return;
      }
      const mode = this.#input.effectiveMode(backup);
      // Complete codes with forgotten date digits are a date search, which the Forgotten tab makes.
      if (mnemoCodeTakesDates(mode) && /[?|]/u.test(this.#dates.input.value))
        throw new Error(
          "Dates with ? or | are searched in Forgotten › “A digit of a date”, with these codes. Here, type every date in full.",
        );
      const lastWord = this.#lastWord.value(mode);
      const result = decodeMnemoCode(text, {
        ...choice,
        dates: this.#dates.values(mode),
        ...(lastWord === undefined ? {} : { lastWord }),
      });
      const correction = legend === undefined ? undefined : legendCorrectionWarning(legend);
      if (correction !== undefined) this.#result.append(paragraph(correction, "warning-callout"));
      this.#view.show(result, current);
    } catch (cause) {
      RenderedSecrets.text(
        this.#result,
        cause instanceof Error ? cause.message : "MnemoCode decoding failed.",
      );
    }
  }

  /**
   * What the search of codes marked with ? found: every candidate listed, or the one set of codes,
   * reported and then decoded as complete codes, with the dates found or those typed.
   */
  #showFound(found: MissingCodesFound): void {
    const current = this.#inputs.capture();
    RenderedSecrets.replace(this.#result);
    const copy = this.#view.copy(current);
    if (found.kind === "list") {
      renderMissingCodesList(this.#result, found.rows, MISSING_CODES_TEXTS.list, copy, current);
      return;
    }
    renderFoundCodes(this.#result, found, MISSING_CODES_TEXTS.correct, copy, current);
    try {
      const mode = found.mode as MnemoCodeMode;
      const lastWord = this.#lastWord.value(mode);
      this.#view.show(
        decodeMnemoCode(found.codes, {
          mode,
          format: found.format as MnemoCodeFormat,
          dates: found.dates ?? this.#dates.values(mode),
          ...(lastWord === undefined ? {} : { lastWord }),
        }),
        current,
        found.passphrase,
      );
    } catch (cause) {
      this.#result.append(
        paragraph(
          cause instanceof Error ? cause.message : "MnemoCode decoding failed.",
          "warning-callout",
        ),
      );
    }
  }
}
