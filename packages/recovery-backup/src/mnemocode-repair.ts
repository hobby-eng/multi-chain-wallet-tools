// Repair words (MnemoCode's docs/design/architect/adr/0013-repair-words.md): 3 or 6 codes after a
// backup's own, made from them, so that Decode puts a few wrong or unreadable codes right without a
// search. MnemoCode makes and reads them (EncodedBackup.repairCodes and repairRecord,
// ReadBackup.repaired and an MNC2 record) and refuses what it does not take; this module holds the
// counts it takes, which modes and forms take them, the words its menu asks them with, and what a
// reading put right, in the words of its command line (crates/mnemocode-cli, given.rs report_repair).
import { EncodedForm, Masking, type EncodedFormat, type MaskingMode } from "./mnemocode-facts.js";

/** The repair words a backup may carry, as MnemoCode's Redundancy: `repair.count` refuses others. */
export const REPAIR_WORD_COUNTS = Object.freeze([3, 6] as const);
/** How many repair words a backup carries after its codes. */
export type RepairWordCount = (typeof REPAIR_WORD_COUNTS)[number];
/** The repair words after the codes, or none. */
export type RepairWords = RepairWordCount | undefined;

/** Whether `value` is one of REPAIR_WORD_COUNTS. */
export function isRepairWordCount(value: unknown): value is RepairWordCount {
  return (REPAIR_WORD_COUNTS as readonly unknown[]).includes(value);
}

/** The questions and answers of repair words, as MnemoCode's menu puts them. */
export const REPAIR_WORD_TEXTS = Object.freeze({
  add: "Add repair words?",
  addNote:
    "Extra codes after the backup's own, made from them, so that Decode puts a few wrong or unreadable codes right. They are as secret as the codes, and Decode needs to be told they are there.",
  read: "Do the codes end with repair words?",
  readNote:
    "Repair words, made when the backup was encoded, put a few wrong or unreadable codes right. The codes do not say whether they have them; an MNC2 record says it itself.",
  none: "No",
  noneNote: "the codes alone",
  answers: Object.freeze({
    3: "put right one wrong code and one unreadable, or three unreadable",
    6: "put right up to three wrong codes, or six unreadable",
  } satisfies Record<RepairWordCount, string>),
  /** Why the shares, cards and patterns of a backup with repair words take none. */
  notWith:
    "Shares, cards and cross-stitch patterns take no repair words: they hold the codes alone.",
});

/** The answer that names `count` repair words. */
export function repairWordsLabel(count: RepairWordCount): string {
  return `${count} repair words`;
}

/**
 * Why a backup in `mode` and `format` takes no repair words, in the page's names; undefined where
 * it takes them. "auto" is a form still to be found, which may take them.
 */
export function noRepairWords(
  mode: MaskingMode,
  format: EncodedFormat | "auto",
): string | undefined {
  if (!Masking.of(mode).takesRepairWords) return "The Original Seedshift takes no repair words.";
  if (format !== "auto" && !EncodedForm.of(format).takesRepairWords)
    return "Colors take no repair words: they go with English words, word numbers and Unicode codes.";
  return undefined;
}

/** What repair words put right in a backup read with them. */
export interface RepairReport {
  /** The places of the codes they replaced, from 1. */
  readonly replaced: readonly number[];
  /** The places of the codes they filled where a ? stood, from 1. */
  readonly filled: readonly number[];
  /** The codes read, and all the codes: the words and the repair words. */
  readonly read: number;
  readonly all: number;
  /** The codes read beyond the words, less twice the places replaced. */
  readonly margin: number;
}

/** What MnemoCode's reading of a backup says of its repair words; undefined without them. */
interface RepairedReading {
  readonly repairReplaced: Uint32Array | undefined;
  readonly repairFilled: Uint32Array | undefined;
  readonly repairRead: Uint32Array | undefined;
  readonly repairMargin: number | undefined;
}

/** The report of a reading with repair words; undefined for one without. */
export function repairReport(reading: RepairedReading): RepairReport | undefined {
  const { repairReplaced, repairFilled, repairRead, repairMargin } = reading;
  if (
    repairReplaced === undefined ||
    repairFilled === undefined ||
    repairRead === undefined ||
    repairMargin === undefined
  )
    return undefined;
  return {
    replaced: [...repairReplaced],
    filled: [...repairFilled],
    read: repairRead[0] ?? 0,
    all: repairRead[1] ?? 0,
    margin: repairMargin,
  };
}

/** Places from 1 as a person reads them: "2, 5 and 13". */
function placesText(places: readonly number[]): string {
  const last = places.at(-1);
  return places.length <= 1 ? String(last ?? "") : `${places.slice(0, -1).join(", ")} and ${last}`;
}

/** "the code at place 5", "the codes at places 5 and 8". */
function codesAt(places: readonly number[]): string {
  return places.length === 1
    ? `the code at place ${placesText(places)}`
    : `the codes at places ${placesText(places)}`;
}

/** What a report says, line by line, as MnemoCode's command line says it after Decode. */
export function repairReportLines(report: RepairReport): string[] {
  const lines: string[] = [];
  if (report.replaced.length === 0 && report.filled.length === 0)
    lines.push("The repair words found every code as written.");
  if (report.replaced.length > 0)
    lines.push(`Replaced by the repair words: ${codesAt(report.replaced)}.`);
  if (report.filled.length > 0)
    lines.push(`Filled in by the repair words: ${codesAt(report.filled)}.`);
  // The margin is the codes read beyond the words, less twice the places replaced.
  const words = report.read - report.margin - 2 * report.replaced.length;
  const check =
    report.read === words
      ? "nothing was left to check the result with"
      : report.margin <= 0
        ? "the margin of correction is spent: check the result another way"
        : `${report.margin} codes were left to check the result with`;
  lines.push(`Read ${report.read} of ${report.all} codes; ${check}.`);
  return lines;
}
