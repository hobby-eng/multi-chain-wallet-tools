// MnemoCode in the Deriver: a seed phrase encoded as codes and a record, with repair words where
// they are asked for, and codes decoded again, by MnemoCode's WebAssembly (mnemocode-engine.ts),
// which reads the phrase, the dates, the form and the mode and refuses what it does not take, in
// its own words. This module adds the page's input limits and the shapes its results take on the
// page; mnemocode-reading.ts reads the backup.
import { mnemocode, mnemocodeCode } from "./mnemocode-engine.js";
import {
  EncodedForm,
  Masking,
  pageRefusal,
  isMaskingMode,
  type EncodedFormat,
  type MaskingMode,
} from "./mnemocode-facts.js";
import { MnemoCodeInputAdmission } from "./mnemocode-input.js";
import {
  entryCodes,
  MNEMOCODE_PHRASE_WORD_COUNTS,
  readingFormAndMode,
  readMnemoCodeBackup,
  recordFacts,
  type BackupLayout,
  type BackupReading,
  type EntryCodes,
  type MnemoCodePhraseWords,
  type MnemoCodeRecordFacts,
} from "./mnemocode-reading.js";
import {
  repairReport,
  type RepairReport,
  type RepairWordCount,
  type RepairWords,
} from "./mnemocode-repair.js";

export { ENCODED_FORMATS, MASKING_MODES, MNEMOCODE_VERSION } from "./mnemocode-facts.js";
export {
  MNEMOCODE_PHRASE_WORD_COUNTS,
  MNEMOCODE_SHARE_READER,
  type MnemoCodePhraseWords,
} from "./mnemocode-reading.js";
/** The form of a MnemoCode backup's codes. */
export type MnemoCodeFormat = EncodedFormat;
/** The mode of a MnemoCode backup: direct, or masked with dates by Seedshift. */
export type MnemoCodeMode = MaskingMode;
/** Dates as typed, a line of them that MnemoCode reads; none for a mode without Seedshift. */
export type MnemoCodeDates = string | undefined;

/** Where this page reads an encoded seed phrase, which MnemoCode names when one is typed as a share. */
export const MNEMOCODE_DECODE_ENTRY = "MnemoCode › Decode";

/**
 * A colour of a backup written in colours, with its label: the code of that colour as the chosen
 * form writes it, "#024ABB" in #RRGGBB colours or "E017 EBBB" in colour Unicode code points, so
 * that the swatches read as the codes above them do.
 */
export interface MnemoCodeSwatch {
  /** The colour as #RRGGBB, which the swatch shows. */
  readonly color: string;
  readonly label: string;
}

/**
 * A phrase encoded by MnemoCode: the codes in their form, the record that names mode and form, the
 * phrase's fingerprint and what a person must keep to decode it again.
 */
export interface MnemoCodeEncodeResult {
  readonly mode: MnemoCodeMode;
  readonly format: MnemoCodeFormat;
  /** The codes, as the form writes them. */
  readonly payload: string;
  readonly record: string;
  /** The colours of the codes with their codes, for a form written in colours. */
  readonly swatches?: readonly MnemoCodeSwatch[];
  /** The phrase that was encoded. */
  readonly mnemonic: string;
  /** The codes as English words: the masked phrase, or the phrase itself without Seedshift. */
  readonly shiftedEnglish: string;
  readonly originalFingerprint: string;
  /** The fingerprint of the codes read as a phrase, where MnemoCode gives one. */
  readonly encodedFingerprint: string | undefined;
  /**
   * The Original Seedshift's own last word, which the person remembers: Decode and Restore ask for
   * it to give the phrase back exactly. None in another mode.
   */
  readonly originalLastWord?: string;
  /**
   * Where repair words were asked for: how many, and the codes followed by them, every code apart;
   * `record` is then the MNC2 record, which names them.
   */
  readonly repair?: { readonly count: RepairWordCount; readonly codes: string };
}

/**
 * The phrase that codes decode to, with whether its checksum holds; where it does not, or the last
 * word is unknown, the candidates a person picks from.
 */
export interface MnemoCodeDecodeResult {
  readonly mode: MnemoCodeMode;
  readonly format: MnemoCodeFormat;
  readonly checksumValid: boolean;
  readonly mnemonic?: string;
  /** The two phrases that Original Seedshift codes may give without the last word Encode named. */
  readonly candidates?: readonly string[];
  /**
   * Where the checksum failed, the phrases of fewer words that the first codes give with a valid
   * checksum: codes typed from printed cards end with decoys. A page shows them by fingerprint.
   */
  readonly shorter?: readonly { readonly words: number; readonly mnemonic: string }[];
  /** What repair words put right, where the codes were read with them. */
  readonly repair?: RepairReport;
}

/** Whether `mode` masks the phrase with dates, which are then needed to undo it. */
export function mnemoCodeTakesDates(mode: MnemoCodeMode): boolean {
  return Masking.of(mode).masked;
}

/** The dates that `mode` takes from `text`: none for a mode without Seedshift. */
export function mnemoCodeDatesFor(mode: MnemoCodeMode, text: string): MnemoCodeDates {
  if (!Masking.of(mode).masked) return undefined;
  MnemoCodeInputAdmission.assertSize(text, "Date input");
  return text;
}

/**
 * Each of `colors` with its code as the form writes it: the colour itself, or the code points of
 * `codes`, the form's codes apart, that write it (two a colour in colour Unicode code points).
 */
function colorSwatches(
  colors: readonly string[],
  codes: readonly string[] | undefined,
): MnemoCodeSwatch[] {
  if (codes === undefined) return colors.map((color) => ({ color, label: color }));
  const perColor = codes.length / colors.length;
  if (!Number.isInteger(perColor) || perColor < 1)
    throw new Error("The codes of the colours do not match the colours.");
  return colors.map((color, at) => ({
    color,
    label: codes.slice(at * perColor, (at + 1) * perColor).join(" "),
  }));
}

/**
 * The codes of `mnemonic` in `mode`, with `dates` where it takes them, and `repair` repair words
 * after them where they are asked for; MnemoCode refuses them for a mode or form that takes none.
 */
export function encodeMnemoCode(
  mnemonic: string,
  mode: MnemoCodeMode,
  format: MnemoCodeFormat,
  dates: MnemoCodeDates,
  repair?: RepairWords,
): MnemoCodeEncodeResult {
  MnemoCodeInputAdmission.assertSize(mnemonic, "Mnemonic input");
  const binding = mnemocode();
  const encode = (form: MnemoCodeFormat) =>
    binding.EncodedBackup.encode(mnemonic, dates, form, mode);
  const form = EncodedForm.of(format);
  using backup = encode(format);
  // The masked words, and the colours of a form written in colours, are the same backup written
  // in another form; without Seedshift the words are the phrase itself, which MnemoCode does not
  // write as unmasked English codes.
  const masked = Masking.of(mode).masked;
  using english = format === "english" || !masked ? undefined : encode("english");
  using colored = form.writtenInColors && format !== "colors" ? encode("colors") : undefined;
  const payload = backup.codes();
  const shiftedEnglish = english?.codes() ?? (masked ? payload : mnemonic);
  const swatches = form.writtenInColors
    ? colorSwatches((colored?.codes() ?? payload).split(/\s+/u), form.apartCodes(payload))
    : undefined;
  const originalLastWord = backup.originalLastWord();
  const repaired =
    repair === undefined
      ? undefined
      : withPageRefusals(() => ({
          count: repair,
          codes: backup.repairCodes(repair),
          record: backup.repairRecord(repair),
        }));
  return {
    mode,
    format,
    payload,
    record: repaired?.record ?? backup.record(),
    ...(repaired === undefined ? {} : { repair: { count: repaired.count, codes: repaired.codes } }),
    ...(swatches === undefined ? {} : { swatches }),
    mnemonic,
    shiftedEnglish,
    originalFingerprint: backup.originalFingerprint,
    encodedFingerprint: backup.encodedFingerprint(),
    ...(originalLastWord === undefined ? {} : { originalLastWord }),
  };
}

/** How a backup is read: the layout the person gives, and the mode and form chosen for raw codes. */
export interface MnemoCodeReadChoice {
  readonly mode: MnemoCodeMode;
  readonly format: MnemoCodeFormat | "auto";
  readonly layout?: BackupLayout | undefined;
}

/** `input` read as `choice` says, with MnemoCode's refusals of repair words in the page's words. */
function readAs(input: string, choice: MnemoCodeReadChoice): BackupReading {
  return withPageRefusals(() =>
    readMnemoCodeBackup(input, {
      layout: choice.layout,
      mode: choice.mode,
      format: choice.format,
    }),
  );
}

/**
 * What a record names, once MnemoCode has read the backup whole; none for raw codes. Refused as
 * MnemoCode refuses the backup.
 */
export function mnemoCodeRecord(input: string): MnemoCodeRecordFacts | undefined {
  using reading = withPageRefusals(() => readMnemoCodeBackup(input));
  return recordFacts(reading);
}

/** The mode a decode uses: the record's own, or for raw codes the selected one. */
export function effectiveMnemoCodeMode(input: string, selectedMode: MnemoCodeMode): MnemoCodeMode {
  try {
    using reading = readMnemoCodeBackup(input);
    const mode = reading.mode(selectedMode);
    return isMaskingMode(mode) ? mode : selectedMode;
  } catch {
    return selectedMode;
  }
}

/** The form and the mode of the codes an input holds, for a search of their dates. */
export function mnemoCodeFormAndMode(
  input: string,
  choice: MnemoCodeReadChoice,
): { format: MnemoCodeFormat; mode: MnemoCodeMode } {
  using reading = readAs(input, choice);
  return readingFormAndMode(reading, choice.mode, choice.format);
}

/**
 * The codes an input holds, as the entries of MnemoCode that read no record take them (entryCodes),
 * with the mode they were written in: for a search of their dates.
 */
export function mnemoCodeEntryCodes(
  input: string,
  choice: MnemoCodeReadChoice,
): EntryCodes & { readonly mode: MnemoCodeMode } {
  using reading = readAs(input, choice);
  const { format, mode } = readingFormAndMode(reading, choice.mode, choice.format);
  return { ...entryCodes(reading, input, format), mode };
}

/**
 * The fingerprint of the codes of an input read as a phrase, before any date, so that it can be
 * compared with the one Encode showed; undefined while the input cannot be read or MnemoCode gives
 * the codes no fingerprint.
 */
export function mnemoCodeEncodedFingerprint(
  input: string,
  choice: MnemoCodeReadChoice,
): string | undefined {
  try {
    using reading = readAs(input, choice);
    const { format } = readingFormAndMode(reading, choice.mode, choice.format);
    // Without dates, the codes are undone as they are: the phrase they spell.
    using decoded = reading.decode(format, "direct", undefined, undefined);
    return decoded.encodedFingerprint;
  } catch {
    return undefined;
  }
}

/**
 * What `run` gives; where MnemoCode refuses in terms the page names otherwise (a last word, repair
 * words, shares without a digest), its refusal in the page's words (PAGE_REFUSALS) with the refusal
 * code kept. Any other error is thrown as it is.
 */
export function withPageRefusals<Result>(run: () => Result): Result {
  try {
    return run();
  } catch (cause) {
    const code = mnemocodeCode(cause);
    const text = pageRefusal(code);
    if (text === undefined) throw cause;
    throw Object.assign(new Error(text, { cause }), { code });
  }
}

/**
 * The last word typed as MnemoCode takes it: for a mode that names one, the word, bounded; none for
 * any other mode, which leaves a word typed aside.
 */
export function lastWordOf(mode: MnemoCodeMode, lastWord: string | undefined): string | undefined {
  if (lastWord === undefined || !Masking.of(mode).namesLastWord) return undefined;
  MnemoCodeInputAdmission.assertSize(lastWord, "Last word input");
  return lastWord;
}

/**
 * The phrase that the codes of an input and the dates give, by the codes' mode; with `lastWord`,
 * the word Encode named for Original Seedshift codes, the one phrase they give. MnemoCode picks
 * it, keeping the word count chosen. Codes read with repair words say what these put right.
 */
export function decodeMnemoCode(
  input: string,
  options: MnemoCodeReadChoice &
    Readonly<{
      dates?: string | undefined;
      lastWord?: string | undefined;
    }>,
): MnemoCodeDecodeResult {
  using reading = readAs(input, options);
  const { format, mode } = readingFormAndMode(reading, options.mode, options.format);
  // A record names its own mode. Dates left in the form are no reason to refuse a Direct record.
  const dates = Masking.of(mode).masked ? options.dates : undefined;
  const lastWord = lastWordOf(mode, options.lastWord);
  using decoded = withPageRefusals(() => reading.decode(format, mode, dates, lastWord));
  const report = repairReport(reading);
  const repaired = report === undefined ? {} : { repair: report };
  if (decoded.count > 1)
    return {
      mode,
      format,
      checksumValid: true,
      candidates: Array.from({ length: decoded.count }, (_, at) => decoded.phrase(at) ?? ""),
      ...repaired,
    };
  const mnemonic = decoded.phrase(0) ?? "";
  const checksumValid = decoded.checksumValid(0);
  if (checksumValid || options.layout?.words !== undefined || report !== undefined)
    return { mode, format, mnemonic, checksumValid, ...repaired };
  // Codes typed from printed cards end with decoys: the phrases that fewer words give.
  const shorter = MNEMOCODE_PHRASE_WORD_COUNTS.flatMap((words) =>
    shorterPhrase(input, { ...options, layout: { words } }, format, mode, dates),
  );
  return { mode, format, mnemonic, checksumValid, shorter };
}

/** The phrase of `words` words that the first codes give, where it has a valid checksum. */
function shorterPhrase(
  input: string,
  choice: MnemoCodeReadChoice & { readonly layout: { readonly words: MnemoCodePhraseWords } },
  format: MnemoCodeFormat,
  mode: MnemoCodeMode,
  dates: MnemoCodeDates,
): { words: number; mnemonic: string }[] {
  try {
    using fewer = readAs(input, choice);
    using result = fewer.decode(format, mode, dates, undefined);
    const phrase = result.phrase(0);
    return result.count === 1 && result.checksumValid(0) && phrase !== undefined
      ? [{ words: choice.layout.words ?? 0, mnemonic: phrase }]
      : [];
  } catch {
    return [];
  }
}
