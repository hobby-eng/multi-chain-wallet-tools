// What Decode reads, and the notes under its field: the text typed, a SeedStitch legend line turned
// into the word numbers of the phrase it holds, and the choices for raw codes (mode, form, the
// words of the phrase and the repair words after the codes). A record names its own mode and form,
// an MNC2 record its repair words too; a record, and the codes of a QR code or a file other than
// printed cards, are read whole (AUD-019-FUN001). The fingerprint of the codes as typed takes a
// BIP39 seed computation, so it waits for a pause in typing.
import {
  effectiveMnemoCodeMode,
  mnemoCodeEncodedFingerprint,
  mnemoCodeRecord,
  type MnemoCodeFormat,
  type MnemoCodeMode,
  type MnemoCodeReadChoice,
} from "@ckd/recovery-backup/mnemocode.js";
import { Masking } from "@ckd/recovery-backup/mnemocode-facts.js";
import {
  EARLIER_LEGENDS_NOTE,
  isStitchLegendRefusal,
  LEGEND_READ_NOTE,
  legendCorrectionWarning,
  readStitchLegendLine,
  STITCH_LEGEND_FORM,
  type StitchLegendReading,
} from "@ckd/recovery-backup/mnemocode-stitch.js";
import { MNEMOCODE_FINGERPRINT_NOTICE } from "./recovery-mnemocode-help.js";
import { chosenPhraseWords, selectedMode, WholeRead } from "./recovery-mnemocode-fields.js";
import {
  LEGEND_REPAIR_WORDS,
  recordRepairWords,
  RepairWordsChoice,
} from "./recovery-mnemocode-repair-words.js";
import { formatLabel } from "./recovery-mnemocode-results.js";
import { likelyCodesForm } from "@ckd/recovery-backup/mnemocode-reading.js";
import { required, RESERVED_NOTE_LINE } from "./recovery-workspace-shared.js";

/** Typing pause before the codes' fingerprint is computed; a QR import counts as typing. */
const FINGERPRINT_DELAY_MS = 300;

/** The input as MnemoCode decodes it, or why a legend line in it does not read. */
export type DecodeText =
  { readonly text: string; readonly legend?: StitchLegendReading } | { readonly refused: unknown };

export class DecodeInput {
  readonly field = required<HTMLTextAreaElement>("#mnemocode-input");
  readonly mode = required<HTMLSelectElement>("#mnemocode-decode-mode");
  readonly format = required<HTMLSelectElement>("#mnemocode-decode-format");
  /** The words of the seed phrase: codes typed from printed cards end with decoys. */
  readonly words = required<HTMLSelectElement>("#mnemocode-decode-words");
  readonly repair = new RepairWordsChoice("decode", "read");
  /** What a QR code or a file other than cards put in the field, which no word count cuts. */
  readonly whole = new WholeRead();
  readonly #recordNote = required<HTMLElement>("#mnemocode-decode-record-note");
  readonly #codesNote = required<HTMLElement>("#mnemocode-decode-codes-note");
  #fingerprintTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * The input as MnemoCode decodes it: a SeedStitch legend line turned into the word numbers of the
   * phrase it holds, any other text as typed; read once for each use, as it takes a moment.
   */
  backup(): DecodeText {
    try {
      const legend = readStitchLegendLine(this.field.value);
      return legend === undefined ? { text: this.field.value } : { text: legend.codes, legend };
    } catch (refused) {
      return { refused };
    }
  }

  /** The mode the decode will use: a record's own, otherwise the selected one. */
  effectiveMode(backup: DecodeText = this.backup()): MnemoCodeMode {
    // A legend line, read or not yet, names no mode: the one chosen stands.
    if ("refused" in backup) return selectedMode(this.mode);
    return effectiveMnemoCodeMode(backup.text, selectedMode(this.mode));
  }

  /** The form the codes are read in: a legend's word numbers, otherwise the one chosen. */
  formOf(backup: DecodeText): MnemoCodeFormat | "auto" {
    return "legend" in backup && backup.legend !== undefined
      ? STITCH_LEGEND_FORM
      : (this.format.value as MnemoCodeFormat | "auto");
  }

  /**
   * How MnemoCode reads `backup`: a legend holds a whole phrase, every word number of it read and
   * no repair words; other codes with the word count and the repair words chosen, the word count
   * left out for what was read whole.
   */
  choice(backup: DecodeText): MnemoCodeReadChoice {
    const mode = selectedMode(this.mode);
    const format = this.formOf(backup);
    if ("legend" in backup && backup.legend !== undefined) return { mode, format };
    return {
      mode,
      format,
      layout: {
        words: this.whole.holds(this.field) ? undefined : chosenPhraseWords(this.words),
        repair: this.repair.value,
      },
    };
  }

  /** A typed text keeps the note's line; an empty field gives it up. */
  keptNoteLine(): string {
    return this.field.value.trim() === "" ? "" : RESERVED_NOTE_LINE;
  }

  /**
   * After an edit: says what a record names, fits the repair-word question to the mode and form,
   * and shows the fingerprint after a pause in typing.
   */
  changed(onRead: (mode: MnemoCodeMode) => void): void {
    this.readHeader(onRead);
    showNote(this.#codesNote, this.keptNoteLine());
    clearTimeout(this.#fingerprintTimer);
    this.#fingerprintTimer = setTimeout(() => {
      this.#fingerprintTimer = undefined;
      this.#showCodesFingerprint();
    }, FINGERPRINT_DELAY_MS);
  }

  /** Decode shows the waiting fingerprint at once, above its result, so nothing moves afterwards. */
  flushFingerprint(): void {
    if (this.#fingerprintTimer === undefined) return;
    clearTimeout(this.#fingerprintTimer);
    this.#fingerprintTimer = undefined;
    this.#showCodesFingerprint();
  }

  /** Says what a record or a legend gives, and hands the mode that follows to `onRead`. */
  readHeader(onRead: (mode: MnemoCodeMode) => void): void {
    const backup = this.backup();
    const mode = this.effectiveMode(backup);
    onRead(mode);
    const legend = "legend" in backup ? backup.legend : undefined;
    const record = this.#record(backup);
    this.repair.fitTo(
      mode,
      this.formOf(backup),
      legend === undefined ? recordRepairWords(record) : LEGEND_REPAIR_WORDS,
    );
    showNote(this.#recordNote, this.#recordText(backup), legend?.corrected === true);
  }

  /** What the record typed names; none for raw codes or text that does not read. */
  #record(backup: DecodeText): ReturnType<typeof mnemoCodeRecord> {
    if (!("text" in backup) || backup.legend !== undefined) return undefined;
    try {
      return mnemoCodeRecord(backup.text);
    } catch {
      return undefined;
    }
  }

  #recordText(backup: DecodeText): string {
    if (this.field.value.trim() === "") return "";
    if ("refused" in backup) {
      const message = backup.refused instanceof Error ? backup.refused.message : "";
      // A legend that does not read may be one of a pattern made before MnemoCode 0.2.0.
      return isStitchLegendRefusal(backup.refused) ? `${message} ${EARLIER_LEGENDS_NOTE}` : message;
    }
    const legend = backup.legend;
    if (legend !== undefined) {
      const correction = legendCorrectionWarning(legend);
      return correction === undefined ? LEGEND_READ_NOTE : `${LEGEND_READ_NOTE} ${correction}`;
    }
    try {
      const record = mnemoCodeRecord(backup.text);
      if (record === undefined) return this.#codesText(backup.text);
      const named = `mode ${record.mode} · ${formatLabel(record.format)}`;
      return record.repaired
        ? `MNC2 record · ${named}, with repair words. The record names its mode, representation and repair words, so those choices are not used.`
        : `MNC1 record · ${named}. The record names its mode and representation, so the two selectors are not used.`;
    } catch (cause) {
      return cause instanceof Error ? cause.message : "";
    }
  }

  /** What raw codes look like while Auto-detect reads their form; nothing for a form chosen. */
  #codesText(text: string): string {
    if (this.format.value !== "auto") return "";
    const form = likelyCodesForm(text);
    return form === undefined
      ? ""
      : `Raw codes, most like ${formatLabel(form)}; Auto-detect takes that form if every code fits it. Codes do not name their Seedshift or dates: choose them below.`;
  }

  #showCodesFingerprint(): void {
    const backup = this.backup();
    if ("refused" in backup) {
      showNote(this.#codesNote, this.keptNoteLine());
      return;
    }
    const fingerprint = mnemoCodeEncodedFingerprint(backup.text, this.choice(backup));
    showNote(
      this.#codesNote,
      fingerprint === undefined
        ? this.keptNoteLine()
        : `${Masking.of(this.effectiveMode(backup)).encodedFingerprintLabel}, from the codes as typed: ${fingerprint}. ` +
            `If it differs from the one noted at Encode, a code is miscopied. ${MNEMOCODE_FINGERPRINT_NOTICE}`,
    );
  }
}

/** An empty note is hidden, so that it leaves no gap. */
function showNote(note: HTMLElement, text: string, warning = false): void {
  note.textContent = text;
  note.hidden = text === "";
  note.classList.toggle("warning", warning);
}
