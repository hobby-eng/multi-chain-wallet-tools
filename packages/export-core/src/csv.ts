/**
 * Spreadsheet-injection guard shared by every export surface (OWASP, CSV Injection).
 *
 * A text cell is written on one line: each run of CR and LF in it becomes one space. A spreadsheet
 * may end a record at a line break even inside a quoted cell (LibreOffice does with `;` or a tab as
 * the separator), and the text after it would then start a row whose first cell the formula guard
 * never saw (R65 M-1). Only CR and LF are folded: LibreOffice starts no record at U+0085, U+2028,
 * U+2029, a vertical tab or a form feed, so those stay in the text.
 *
 * The line is then prefixed with an apostrophe, so that it is imported as text, when a spreadsheet
 * could read it as a formula: when its first visible character is `=`, `+`, `-` or `@`, even behind
 * leading control, format or white-space characters, which a spreadsheet may drop before it reads
 * the cell (LibreOffice drops a leading NUL and evaluates the rest: R64 M-1); and when it starts
 * with a tab or carriage return, which can shift the value into the previous column before the
 * guard is evaluated. A short signed decimal number is the one exception (below).
 */
const FORMULA_LEAD = /^(?:[\p{Cc}\p{Cf}\p{White_Space}]*[=+\-@]|[\t\r])/u;

/** A line break, which the cell's text never keeps (above). */
const LINE_BREAKS = /[\r\n]+/gu;

/**
 * A signed decimal number and nothing else, such as a signed amount: a spreadsheet reads it as the
 * number, which runs nothing, so it keeps its type instead of showing an apostrophe (R64 L-1).
 */
const SIGNED_DECIMAL = /^[+-]\d+(?:\.\d+)?$/u;

/**
 * The significant digits a spreadsheet keeps of a number it reads: 15 in Excel and LibreOffice. A
 * signed decimal with more stays text, since the number read in its place would be rounded
 * (LibreOffice reads +90071.99254740993 as 90071.9925474099: R65 L-1).
 */
const SPREADSHEET_SIGNIFICANT_DIGITS = 15;

/** Whether a spreadsheet reads `value` as a number that holds every digit it was written with. */
function isExactSpreadsheetNumber(value: string): boolean {
  if (!SIGNED_DECIMAL.test(value)) return false;
  // Leading zeros are not significant. Trailing zeros are counted, which can only keep a cell text.
  return value.replace(/\D/gu, "").replace(/^0+/u, "").length <= SPREADSHEET_SIGNIFICANT_DIGITS;
}

export function neutralizeSpreadsheetFormula(value: string): string {
  return FORMULA_LEAD.test(value) && !isExactSpreadsheetNumber(value) ? `'${value}` : value;
}

/**
 * `value` as the text of one spreadsheet-safe cell: on one line, each run of CR and LF folded into
 * one space, and behind an apostrophe where a spreadsheet could read it as a formula (above).
 */
export function spreadsheetTextLine(value: string): string {
  return neutralizeSpreadsheetFormula(value.replace(LINE_BREAKS, " "));
}

/** A value of one CSV cell; null writes an empty cell. */
export type CsvValue = string | number | bigint | boolean | null;

interface CsvEncodingOptions {
  readonly byteOrderMark?: boolean;
  readonly finalNewline?: boolean;
}

/**
 * Encodes one spreadsheet-safe RFC 4180 CSV cell. Text is written on one line behind the formula
 * guard (above). Every cell is quoted, so that a spreadsheet that honours the quotes keeps a `,`,
 * `;` or tab inside the value in its cell even when it also splits on those (LibreOffice does, at
 * each of these separators: R64 M-1).
 */
export function encodeCsvCell(value: CsvValue): string {
  if (value === null) return '""';
  // Exact numeric values remain numeric; only user-controlled text receives the formula guard because a
  // legitimate negative number must keep its type.
  const text = typeof value === "string" ? spreadsheetTextLine(value) : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

/** Encodes rows consistently across every CSV export surface. */
export function encodeCsv(
  rows: ReadonlyArray<ReadonlyArray<CsvValue>>,
  options: CsvEncodingOptions = {},
): string {
  const body = rows.map((row) => row.map((value) => encodeCsvCell(value)).join(",")).join("\r\n");
  return `${options.byteOrderMark === false ? "" : "\uFEFF"}${body}${options.finalNewline === false ? "" : "\r\n"}`;
}
