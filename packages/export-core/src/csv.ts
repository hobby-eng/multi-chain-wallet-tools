/**
 * Spreadsheet-injection guard shared by every export surface (OWASP, CSV Injection).
 *
 * A cell that a spreadsheet could read as a formula is prefixed with an apostrophe so the value is
 * imported as text: one whose first visible character is `=`, `+`, `-` or `@`, even behind leading
 * control, format or white-space characters, which a spreadsheet may drop before it reads the cell
 * (LibreOffice drops a leading NUL and evaluates the rest: R64 M-1); and one that starts with a tab
 * or carriage return, which can shift the value into the previous column before the guard is
 * evaluated.
 */
const FORMULA_LEAD = /^(?:[\p{Cc}\p{Cf}\p{White_Space}]*[=+\-@]|[\t\r])/u;

/**
 * A signed decimal number and nothing else, such as a signed amount: a spreadsheet reads it as the
 * number, which runs nothing, so it keeps its type instead of showing an apostrophe (R64 L-1).
 */
const SIGNED_DECIMAL = /^[+-]\d+(?:\.\d+)?$/u;

export function neutralizeSpreadsheetFormula(value: string): string {
  return FORMULA_LEAD.test(value) && !SIGNED_DECIMAL.test(value) ? `'${value}` : value;
}

export type CsvValue = string | number | bigint | boolean | null;

interface CsvEncodingOptions {
  readonly byteOrderMark?: boolean;
  readonly finalNewline?: boolean;
}

/**
 * Encodes one spreadsheet-safe RFC 4180 CSV cell. Every cell is quoted, so that a spreadsheet that
 * splits on `;` or a tab as well as on `,` keeps the whole value in one cell and cannot start a new
 * cell with a formula inside it (R64 M-1).
 */
export function encodeCsvCell(value: CsvValue): string {
  if (value === null) return '""';
  // Exact numeric values remain numeric; only user-controlled text receives the formula guard because a
  // legitimate negative number must keep its type.
  const text = typeof value === "string" ? neutralizeSpreadsheetFormula(value) : String(value);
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
