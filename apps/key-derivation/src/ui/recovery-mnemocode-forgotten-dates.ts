import {
  effectiveMnemoCodeMode,
  mnemoCodeEntryCodes,
  mnemoCodeRecord,
  type MnemoCodeFormat,
  type MnemoCodeMode,
} from "@ckd/recovery-backup/mnemocode.js";
import { readHiddenQrRecord } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
import { mnemocode } from "@ckd/recovery-backup/mnemocode-engine.js";
import { Masking } from "@ckd/recovery-backup/mnemocode-facts.js";
import {
  legendCorrectionWarning,
  readStitchLegendLine,
  STITCH_LEGEND_FORM,
  type StitchLegendReading,
} from "@ckd/recovery-backup/mnemocode-stitch.js";
import type { WalletEvidenceRequest } from "@ckd/recovery-backup/mnemocode-wallet.js";
import { FieldEdits } from "./field-edits.js";
import {
  chosenPhraseWords,
  DatesField,
  installModeAndFormatChoices,
  installPhraseWordCounts,
} from "./recovery-mnemocode-fields.js";
import { MnemoCodeSearchSettingsFields } from "./recovery-mnemocode-search-settings.js";
import { attachMnemoCodeWordHints } from "./recovery-mnemocode-word-hints.js";
import {
  LEGEND_REPAIR_WORDS,
  recordRepairWords,
  RepairWordsChoice,
} from "./recovery-mnemocode-repair-words.js";
import {
  installFieldImports,
  installSecretToggle,
  RECORD_FILE_IMPORT,
  required,
} from "./recovery-workspace-shared.js";

const PREFIX = "mnemocode-forgotten";

/** The codes as MnemoCode reads them, and the legend's reading where they were a legend. */
interface ForgottenCodes {
  readonly text: string;
  readonly legend?: StitchLegendReading;
}

/** Owns the date tab's input capture; the library still reads every code, date and override. */
export class MnemoCodeForgottenDates {
  readonly #codes = required<HTMLTextAreaElement>(`#${PREFIX}-codes`);
  readonly #words = required<HTMLSelectElement>(`#${PREFIX}-words`);
  readonly #mode = required<HTMLSelectElement>(`#${PREFIX}-mode`);
  readonly #format = required<HTMLSelectElement>(`#${PREFIX}-format`);
  readonly #dates = new DatesField("forgotten");
  readonly #repair = new RepairWordsChoice("forgotten", "read");
  readonly #settings = new MnemoCodeSearchSettingsFields(PREFIX, "dates");

  constructor(status: HTMLElement) {
    installModeAndFormatChoices("forgotten", true, true);
    installPhraseWordCounts(this.#words);
    installSecretToggle(`#toggle-${PREFIX}-codes`, `#${PREFIX}-codes`, {
      subject: "codes",
      short: true,
    });
    installFieldImports(this.#codes, (message) => (status.textContent = message), {
      file: RECORD_FILE_IMPORT,
      qr: { readHidden: readHiddenQrRecord },
    });
    attachMnemoCodeWordHints(this.#codes, "codes");
  }

  onEdit(listener: () => void): void {
    this.#settings.onEdit(listener);
    const edits = new FieldEdits();
    const fields = [this.#codes, this.#words, this.#mode, this.#format, this.#repair.select];
    for (const field of [...fields, this.#dates.input])
      for (const type of ["input", "change"])
        field.addEventListener(type, (event) => {
          if (edits.isNew(event)) listener();
        });
  }

  set available(available: boolean) {
    this.#settings.available = available;
    this.#dates.available = available;
  }

  /**
   * The codes typed; a SeedStitch legend line stands for the word numbers of its phrase, whose
   * Seedshift the mode names, as in Decode.
   */
  #codesText(): ForgottenCodes {
    const legend = readStitchLegendLine(this.#codes.value);
    return legend === undefined ? { text: this.#codes.value } : { text: legend.codes, legend };
  }

  /**
   * The codes as MnemoCode's date search takes them, with their form and mode; a legend holds a
   * whole phrase, so every code is read, and it has no repair words.
   */
  #entryCodes(codes: ForgottenCodes) {
    const mode = this.#mode.value as MnemoCodeMode;
    const format = this.#format.value as MnemoCodeFormat | "auto";
    this.#repair.fitTo(
      mode,
      codes.legend === undefined ? format : STITCH_LEGEND_FORM,
      codes.legend === undefined
        ? recordRepairWords(mnemoCodeRecord(codes.text))
        : LEGEND_REPAIR_WORDS,
    );
    return codes.legend === undefined
      ? mnemoCodeEntryCodes(codes.text, {
          mode,
          format,
          layout: { words: chosenPhraseWords(this.#words), repair: this.#repair.value },
        })
      : mnemoCodeEntryCodes(codes.text, { mode, format: STITCH_LEGEND_FORM });
  }

  get mode(): MnemoCodeMode {
    try {
      return effectiveMnemoCodeMode(this.#codesText().text, this.#mode.value as MnemoCodeMode);
    } catch {
      // A legend line that does not read yet names no mode: the one chosen stands.
      return this.#mode.value as MnemoCodeMode;
    }
  }

  /** How many date combinations MnemoCode will try, or why it cannot read the dates or codes yet. */
  size(): string {
    const dates = this.#dates.input.value;
    if (dates.trim() === "") return "";
    if (!/[?|]/u.test(dates))
      return "Mark what is forgotten in a date with ?: a digit, a whole day, month or year, or the whole date; join values you are unsure between with |.";
    if (this.#codes.value.trim() === "") return "";
    try {
      const codes = this.#codesText();
      const entry = this.#entryCodes(codes);
      using recovery = mnemocode().Recovery.withoutWallet();
      using search = recovery.dateSearch(
        entry.text,
        entry.format,
        entry.mode,
        dates,
        Number.NaN,
        0,
      );
      using progress = search.step(0);
      const correction =
        codes.legend === undefined ? undefined : legendCorrectionWarning(codes.legend);
      const corrected = correction === undefined ? "" : `${correction} `;
      return progress.total === undefined
        ? corrected.trim()
        : `${corrected}${progress.total.toLocaleString("en-US")} combinations.`;
    } catch (cause) {
      return cause instanceof Error ? cause.message : "";
    }
  }

  request(wallet: WalletEvidenceRequest | undefined) {
    const { text, format, mode } = this.#entryCodes(this.#codesText());
    // MnemoCode's date search needs the wallet in every Seedshift mode (its wallet_needed).
    if (Masking.of(mode).dateSearchNeedsWallet && wallet === undefined)
      throw new Error(
        "A guessed date can give a valid phrase: only the wallet tells which is yours.",
      );
    return {
      type: "dates" as const,
      codes: text,
      format,
      mode,
      dates: this.#dates.input.value,
      ...(wallet === undefined ? {} : { wallet }),
      ...this.#settings.request,
    };
  }
}
