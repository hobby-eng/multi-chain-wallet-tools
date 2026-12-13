// A backup as a person gives it, read by MnemoCode (ReadBackup of its WebAssembly): an MNC1 or MNC2
// record, raw codes, the codes of printed cards that end with decoys, or codes that end with repair
// words, a ? standing for each code that cannot be read. MnemoCode reads the record, puts codes
// right with repair words and refuses what it does not take; this module chooses which of its reads
// a layout asks for, and gives the codes that MnemoCode's other entries take, which read no record.
import { mnemocode, mnemocodeCode, type MnemoCodeBinding } from "./mnemocode-engine.js";
import {
  ENCODED_FORMATS,
  EncodedForm,
  isEncodedFormat,
  isMaskingMode,
  type EncodedFormat,
  type MaskingMode,
} from "./mnemocode-facts.js";
import { MnemoCodeInputAdmission } from "./mnemocode-input.js";
import { repairWordsLabel, type RepairWordCount, type RepairWords } from "./mnemocode-repair.js";

/** The lengths a seed phrase may have, for the page's word-count choices. */
export const MNEMOCODE_PHRASE_WORD_COUNTS = Object.freeze([12, 15, 18, 21, 24] as const);
/** The words of the seed phrase, where the person gave them: only so many words' codes are read. */
export type MnemoCodePhraseWords = (typeof MNEMOCODE_PHRASE_WORD_COUNTS)[number] | undefined;

/** Where this page reads Shamir shares, which MnemoCode names when a share is typed elsewhere. */
export const MNEMOCODE_SHARE_READER = "MnemoCode's Restore tab";

/** How a backup's codes are laid out, as the person says it. */
export interface BackupLayout {
  /** The words of the seed phrase; the codes of printed cards end with decoys, which it leaves out. */
  readonly words?: MnemoCodePhraseWords;
  /** The repair words after the codes, where the person says they are there. */
  readonly repair?: RepairWords;
}

/** A backup MnemoCode read; its owner frees it. */
export type BackupReading = ReturnType<MnemoCodeBinding["ReadBackup"]["read"]>;

/** What a read takes besides the text. */
export interface BackupReadOptions {
  /** Refuses a record without Seedshift, as a search of its dates does. */
  readonly seedshiftOnly?: boolean;
  readonly layout?: BackupLayout | undefined;
  /** The mode and the form chosen for raw codes: repair words are read in them. */
  readonly mode?: MaskingMode;
  readonly format?: EncodedFormat | "auto";
}

/**
 * Reads `text` with MnemoCode. A record is read whole: an MNC1 record holds no decoys, so no word
 * count cuts it, and an MNC2 record puts its codes right with its own repair words and is held to
 * a word count given, which MnemoCode refuses where it differs (AUD-019-FUN001). Raw codes are cut
 * to the words given, as printed cards end with decoys, or read through the repair words given, in
 * the mode and form chosen. The caller frees the reading.
 */
export function readMnemoCodeBackup(text: string, options: BackupReadOptions = {}): BackupReading {
  MnemoCodeInputAdmission.backup(text);
  const { ReadBackup } = mnemocode();
  const seedshiftOnly = options.seedshiftOnly === true;
  const read = (words: MnemoCodePhraseWords): BackupReading =>
    ReadBackup.read(text, seedshiftOnly, MNEMOCODE_SHARE_READER, words ?? Number.NaN);
  const { words, repair } = options.layout ?? {};
  const whole = read(undefined);
  // A record names its own layout: repair words never, and words only an MNC2 record.
  const wholeEnough = whole.hasRecord
    ? words === undefined || whole.repairRead === undefined
    : repair === undefined && words === undefined;
  if (wholeEnough) return whole;
  if (whole.hasRecord || repair === undefined) {
    whole.free();
    return read(words);
  }
  whole.free();
  return repairedCodes(text, options.mode ?? "direct", options.format, { words, repair });
}

/** The form of raw codes: the one chosen, or the one they fit, marked codes included. */
function rawForm(reading: BackupReading, chosen: EncodedFormat | "auto"): EncodedFormat {
  const given = chosen === "auto" ? undefined : chosen;
  const forms = reading.marked ? reading.markedForms(given) : reading.forms(given);
  if (forms.length > 1)
    throw new Error(`The input is ambiguous; select one of: ${forms.join(", ")}.`);
  const [form] = forms;
  if (!isEncodedFormat(form)) throw new Error("Choose a supported MnemoCode representation.");
  return form;
}

/** The forms whose codes repair words follow: one code a word. */
const REPAIR_FORMS = ENCODED_FORMATS.filter((format) => EncodedForm.of(format).takesRepairWords);

/**
 * Raw codes read through `repair` repair words, in the form chosen or, for "auto", in the one form
 * that reads every code, a ? among them, as MnemoCode's command line finds it (Form::of_places): no
 * two forms read the same codes, and the others refuse them as no codes of theirs (core.words.*).
 * Their count, the repair words included, is no phrase's, so the forms that read a phrase do not
 * tell it. Where no form reads them, the refusal of the form they most likely are is given.
 */
function repairedCodes(
  text: string,
  mode: MaskingMode,
  chosen: EncodedFormat | "auto" | undefined,
  layout: { readonly words: MnemoCodePhraseWords; readonly repair: RepairWordCount },
): BackupReading {
  if (chosen !== undefined && chosen !== "auto") return repairedLayout(text, mode, chosen, layout);
  const likely = mnemocode().likelyForm(text);
  const forms = [...REPAIR_FORMS].sort((a, b) => Number(b === likely) - Number(a === likely));
  let refused: unknown;
  for (const format of forms) {
    try {
      return repairedLayout(text, mode, format, layout);
    } catch (cause) {
      if (mnemocodeCode(cause)?.startsWith("core.words.") !== true) throw cause;
      refused ??= cause;
    }
  }
  throw refused;
}

/**
 * Codes in `format` read through `repair` repair words. Without a word count the one length a
 * phrase may have that the codes' count fits is taken: MnemoCode refuses every other with
 * `repair.places`.
 */
function repairedLayout(
  text: string,
  mode: MaskingMode,
  format: EncodedFormat,
  layout: { readonly words: MnemoCodePhraseWords; readonly repair: RepairWordCount },
): BackupReading {
  const { ReadBackup } = mnemocode();
  if (layout.words !== undefined)
    return ReadBackup.repaired(text, mode, format, layout.words, layout.repair);
  for (const words of MNEMOCODE_PHRASE_WORD_COUNTS) {
    try {
      return ReadBackup.repaired(text, mode, format, words, layout.repair);
    } catch (cause) {
      if (mnemocodeCode(cause) !== "repair.places") throw cause;
    }
  }
  throw Object.assign(
    new Error(
      `These codes are no seed phrase of 12 to 24 words followed by ${repairWordsLabel(layout.repair)}: count them, and mark each code that cannot be read with ? in its place.`,
    ),
    { code: "repair.places" },
  );
}

/** What a record names: its mode, its form, and whether repair words follow its codes. */
export interface MnemoCodeRecordFacts {
  readonly mode: MaskingMode;
  readonly format: EncodedFormat;
  readonly repaired: boolean;
}

/** The facts of the record that `reading` read; none for raw codes. */
export function recordFacts(reading: BackupReading): MnemoCodeRecordFacts | undefined {
  if (!reading.hasRecord) return undefined;
  // MnemoCode reads the mode a record names, a 0.1.0 one of a former mode too, and its one form.
  const mode = reading.mode(undefined);
  const [format] = reading.marked ? reading.markedForms(undefined) : reading.forms(undefined);
  return isMaskingMode(mode) && isEncodedFormat(format)
    ? { mode, format, repaired: reading.repairRead !== undefined }
    : undefined;
}

/**
 * The form and the mode that the codes of `reading` take: a record names its own; raw codes take
 * the selected mode, and the selected form or the one form they fit.
 */
export function readingFormAndMode(
  reading: BackupReading,
  selectedMode: MaskingMode,
  selectedFormat: EncodedFormat | "auto",
): { format: EncodedFormat; mode: MaskingMode } {
  const mode = reading.mode(selectedMode);
  return {
    format: rawForm(reading, selectedFormat),
    mode: isMaskingMode(mode) ? mode : selectedMode,
  };
}

/**
 * The codes of a record as MnemoCode writes it, without its header: what follows the header's last
 * colon, which no code holds. Only for a record MnemoCode wrote or read as one.
 */
export function recordCodes(record: string): string {
  return record.slice(record.lastIndexOf(":") + 1);
}

/** Codes as MnemoCode's entries that take codes and no record read them, in a form they name. */
export interface EntryCodes {
  readonly text: string;
  readonly format: EncodedFormat;
}

/**
 * The codes of `reading`, as the entries of MnemoCode that take codes and read no record take them
 * (ReEncoding, the searches of dates and of marked codes). The binding gives no codes of a reading,
 * so the codes it read, put right by repair words or cut to the words of the phrase, are given as
 * the English words of the phrase they spell, read with no Seedshift, which hold the same codes.
 * Marked codes cannot be read so: they are the text as typed, without a record's header.
 */
export function entryCodes(
  reading: BackupReading,
  text: string,
  format: EncodedFormat,
): EntryCodes {
  if (reading.marked) return { text: reading.hasRecord ? recordCodes(text.trim()) : text, format };
  using spelled = reading.decode(format, "direct", undefined, undefined);
  return { text: spelled.phrase(0) ?? "", format: "english" };
}

/**
 * The form that typed raw codes most likely are, as MnemoCode guesses it from the codes alone;
 * none where it names none of the five forms. A guess only: Auto-detect still reads them in the one
 * form that reads every code.
 */
export function likelyCodesForm(text: string): EncodedFormat | undefined {
  MnemoCodeInputAdmission.assertSize(text, "MnemoCode input");
  const likely = mnemocode().likelyForm(text);
  return isEncodedFormat(likely) ? likely : undefined;
}
