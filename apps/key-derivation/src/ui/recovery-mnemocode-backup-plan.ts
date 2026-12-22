// The choices of Encode's backup pipeline, read once, and what follows from them for the stages
// after: the summary line, how the files are saved, and the facts of the sheet for heirs, which
// fills itself in from the same choices. No DOM: the pipeline reads the fields
// (recovery-mnemocode-pipeline.ts).
import type { HeirSheetFacts } from "@ckd/recovery-backup/mnemocode-heirs.js";
import {
  SHARE_FORMAT_NAMES,
  type EncodedFormat,
  type MaskingMode,
  type ShareFormat,
} from "@ckd/recovery-backup/mnemocode-facts.js";
import type { RepairWords } from "@ckd/recovery-backup/mnemocode-repair.js";
import {
  MNEMOCODE_EMBROIDERY,
  MNEMOCODE_FORMAT_TITLES,
  MNEMOCODE_MODE_TITLES,
} from "./recovery-mnemocode-help.js";

/** How many shares a split makes, and how many of them restore the phrase. */
export interface ShareSet {
  readonly threshold: number;
  readonly count: number;
}

/** Encode's form: one of MnemoCode's five forms of codes, or Embroidery. */
export type BackupForm = EncodedFormat | typeof MNEMOCODE_EMBROIDERY.value;

/** What the stages before the Encode button chose. */
export interface BackupChoices {
  readonly mode: MaskingMode;
  readonly form: BackupForm;
  /** The share set, or none for one backup. */
  readonly split: ShareSet | undefined;
  /** The form of the shares of a split of codes. */
  readonly shareForm: ShareFormat | undefined;
  /** Whether a split of codes also gives the complete backup, in `form`. */
  readonly wholeCopy?: boolean;
  readonly repair: RepairWords;
  /** The words of the phrase, where they are known: typed, or the count of a linked phrase. */
  readonly words: number | undefined;
}

/** The form's name without MnemoCode's number, as the summary and the heirs' line say it. */
function formName(form: BackupForm): string {
  const title = form === MNEMOCODE_EMBROIDERY.value ? "Embroidery" : MNEMOCODE_FORMAT_TITLES[form];
  return title.replace(/^\d+ · /u, "");
}

/** One backup pipeline's choices and what follows from them. */
export class MnemoCodeBackupPlan {
  readonly #choices: BackupChoices;

  constructor(choices: BackupChoices) {
    this.#choices = choices;
  }

  get mode(): MaskingMode {
    return this.#choices.mode;
  }

  get form(): BackupForm {
    return this.#choices.form;
  }

  get embroidery(): boolean {
    return this.#choices.form === MNEMOCODE_EMBROIDERY.value;
  }

  get split(): ShareSet | undefined {
    return this.#choices.split;
  }

  get shareForm(): ShareFormat | undefined {
    return this.#choices.split === undefined ? undefined : this.#choices.shareForm;
  }

  get repair(): RepairWords {
    return this.#choices.split === undefined && !this.embroidery ? this.#choices.repair : undefined;
  }

  get words(): number | undefined {
    return this.#choices.words;
  }

  /** A backup without a split is saved as one ZIP; each share of a split is saved on its own. */
  get zipped(): boolean {
    return this.#choices.split === undefined;
  }

  /**
   * What the backup is written as, for the route and for the line that it is made alike
   * (AUD-044-UI004): the representation, or the shares of a split of codes in the split's own form,
   * with the representation of the complete copy beside them.
   */
  get #written(): readonly string[] {
    const { split, wholeCopy } = this.#choices;
    const form = formName(this.form);
    if (split === undefined) return [form];
    const shares = `${split.threshold} of ${split.count} shares`;
    const { shareForm } = this;
    if (this.embroidery || shareForm === undefined) return [form, shares];
    const copy = wholeCopy === true ? [`complete backup in ${form}`] : [];
    return [SHARE_FORMAT_NAMES[shareForm], shares, ...copy];
  }

  /** "Phrase → MnemoCode Seedshift → Compact UR · 2 of 3 shares", then each of `extras`. */
  summary(extras: readonly string[]): string {
    const written = this.#written.join(" · ");
    return ["Phrase", MNEMOCODE_MODE_TITLES[this.mode], written, ...extras].join(" → ");
  }

  /** The line that says the backup is made: "Backup made · MnemoCode Seedshift · … · 12 words". */
  get madeLine(): string {
    return [
      "Backup made",
      MNEMOCODE_MODE_TITLES[this.mode],
      ...this.#written,
      ...(this.words === undefined ? [] : [`${this.words} words`]),
    ].join(" · ");
  }

  /** What the sheet for heirs describes, as its live line says it. */
  get heirsLine(): string {
    const { mode, split } = this.#choices;
    const what = this.embroidery
      ? split === undefined
        ? "a cross-stitch pattern"
        : `cross-stitch patterns of Shamir shares, ${split.threshold} of ${split.count}`
      : split === undefined
        ? `one encoded copy in ${formName(this.form)}`
        : `Shamir shares, ${split.threshold} of ${split.count}, as ${SHARE_FORMAT_NAMES[this.#choices.shareForm ?? "words"]}`;
    const words =
      this.words === undefined ? "the words of the phrase above" : `${this.words} words`;
    return `Fills in by itself: ${what}, ${MNEMOCODE_MODE_TITLES[mode]}, ${words}.`;
  }

  /**
   * The facts of the sheet for heirs with `dates` dates; `codes` is the count of one share's own
   * codes on its cards, where shares are printed as cards. Refused where the sheet needs the
   * phrase's length and it is not known yet.
   */
  heirFacts(dates: number, codes?: number): HeirSheetFacts {
    const { mode, split } = this.#choices;
    if (split !== undefined) {
      const { threshold, count } = split;
      if (this.embroidery)
        return { backup: { kind: "pattern-shares", threshold, count }, mode, dates };
      const format = this.#choices.shareForm ?? "words";
      const backup = { kind: "shares", format, threshold, count } as const;
      return { backup: codes === undefined ? backup : { ...backup, codes }, mode, dates };
    }
    const words = this.words;
    if (words === undefined)
      throw new Error("Type the seed phrase first: the sheet names its length.");
    const format = this.#choices.form;
    if (format === MNEMOCODE_EMBROIDERY.value)
      return { backup: { kind: "pattern", words }, mode, dates };
    const repair = this.repair;
    return {
      backup: { kind: "encoded", format, words, ...(repair === undefined ? {} : { repair }) },
      mode,
      dates,
    };
  }
}
