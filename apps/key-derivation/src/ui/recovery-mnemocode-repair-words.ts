// Repair words in the MnemoCode tabs, one control for every place that asks or tells them: the
// choice of 3 or 6 for a new backup in Encode; whether the codes read in Decode, Re-encode and
// Forgotten end with them; the count the written-copy check and the sheet for heirs pass on; and
// what a reading put right. The counts, the modes and forms that take them and the words are
// MnemoCode's (mnemocode-repair.ts), which also refuses what it does not take.
import {
  isRepairWordCount,
  noRepairWords,
  REPAIR_WORD_COUNTS,
  REPAIR_WORD_TEXTS,
  repairReportLines,
  repairWordsLabel,
  type RepairReport,
  type RepairWordCount,
  type RepairWords,
} from "@ckd/recovery-backup/mnemocode-repair.js";
import {
  CORRECT_WRITTEN_COPY,
  type EncodedFormat,
  type MaskingMode,
} from "@ckd/recovery-backup/mnemocode-facts.js";
import { paragraph, required } from "./recovery-workspace-shared.js";

/** The value of the answer "No". */
const NONE = "";

/**
 * The repair words chosen in `select`, where `mode` and `format` take them; none for the answer No,
 * and none for a mode or form that takes none, whatever the select still shows.
 */
export function chosenRepairWords(
  select: HTMLSelectElement,
  mode: MaskingMode,
  format: EncodedFormat | "auto",
): RepairWords {
  const count = Number(select.value);
  return select.value !== NONE &&
    isRepairWordCount(count) &&
    noRepairWords(mode, format) === undefined
    ? count
    : undefined;
}

/**
 * The repair-word question of one tab: `#mnemocode-{prefix}-repair`, with its label and its note.
 * `asking` says whether a new backup gets them ("add") or whether codes read end with them ("read").
 */
export class RepairWordsChoice {
  readonly #select: HTMLSelectElement;
  readonly #note: HTMLElement;
  readonly #asking: "add" | "read";
  #mode: MaskingMode = "direct";
  #format: EncodedFormat | "auto" = "auto";

  constructor(prefix: string, asking: "add" | "read") {
    this.#asking = asking;
    this.#select = required<HTMLSelectElement>(`#mnemocode-${prefix}-repair`);
    this.#note = required<HTMLElement>(`#mnemocode-${prefix}-repair-note`);
    required<HTMLElement>(`#mnemocode-${prefix}-repair-label`).textContent =
      asking === "add" ? REPAIR_WORD_TEXTS.add : REPAIR_WORD_TEXTS.read;
    this.#select.replaceChildren(
      option(NONE, REPAIR_WORD_TEXTS.none, REPAIR_WORD_TEXTS.noneNote),
      ...REPAIR_WORD_COUNTS.map((count) =>
        option(String(count), repairWordsLabel(count), REPAIR_WORD_TEXTS.answers[count]),
      ),
    );
    this.#select.addEventListener("change", () => this.#explain(undefined));
    this.#explain(undefined);
  }

  /** The select, for a tab that watches its inputs. */
  get select(): HTMLSelectElement {
    return this.#select;
  }

  /** The repair words chosen; none where the mode or form takes none, or the choice is unused. */
  get value(): RepairWords {
    return this.#select.disabled
      ? undefined
      : chosenRepairWords(this.#select, this.#mode, this.#format);
  }

  /**
   * Offers 3 and 6 where `mode` and `format` take them; otherwise only No, and the note says why.
   * `unused`, where it is given, says why the question does not apply, as for a record, which names
   * its own repair words.
   */
  fitTo(mode: MaskingMode, format: EncodedFormat | "auto", unused?: string): void {
    this.#mode = mode;
    this.#format = format;
    const why = unused ?? noRepairWords(mode, format);
    for (const item of this.#select.querySelectorAll("option"))
      item.disabled = why !== undefined && item.value !== NONE;
    this.#select.disabled = unused !== undefined;
    if (why !== undefined) this.#select.value = NONE;
    this.#explain(why);
  }

  #explain(why: string | undefined): void {
    this.#note.textContent =
      why ?? (this.#asking === "add" ? REPAIR_WORD_TEXTS.addNote : REPAIR_WORD_TEXTS.readNote);
  }
}

/** Why a legend line is read without the repair-word question. */
export const LEGEND_REPAIR_WORDS = "A cross-stitch legend has no repair words.";

/** Why a record's codes are read without the question: it names its repair words, or has none. */
export function recordRepairWords(
  record: { readonly repaired: boolean } | undefined,
): string | undefined {
  if (record === undefined) return undefined;
  return record.repaired
    ? "The MNC2 record names its repair words: they are read as it says."
    : "An MNC1 record has no repair words.";
}

/** One answer, with its note after a dash, as MnemoCode's menu shows its choices. */
function option(value: string, label: string, note: string): HTMLOptionElement {
  const item = document.createElement("option");
  item.value = value;
  item.textContent = `${label} — ${note}`;
  return item;
}

/** What a reading's repair words put right, below its result; nothing for one without them. */
export function appendRepairReport(container: HTMLElement, report: RepairReport | undefined): void {
  if (report === undefined) return;
  const lines = repairReportLines(report);
  container.append(...lines.map((line) => paragraph(line, "field-note")));
  if (report.replaced.length > 0 || report.filled.length > 0)
    container.append(paragraph(CORRECT_WRITTEN_COPY, "warning-callout"));
}

/** What the page says under codes that end with `count` repair words. */
export function repairWordsWritten(count: RepairWordCount): string {
  return `The last ${count} codes are repair words: write them after the codes, in this order. Decode asks whether the codes end with repair words; the MNC2 record names them itself. ${REPAIR_WORD_TEXTS.notWith}`;
}

/** What the written-copy check says of a backup with `count` repair words. */
export function repairWordsToType(count: RepairWordCount): string {
  return `Type the codes with their ${count} repair words, as written: each code that the repair words put right is named, a miswritten repair word too.`;
}
