import { spreadsheetTextLine } from "./csv.js";

/** Spreadsheet-safe TSV encoding shared by bounded exports and streaming row exporters. */
export class Tsv {
  /** Collapses record/field separators and neutralizes formula leads, including header cells. */
  static row(values: readonly string[]): string {
    // A tab, the TSV's field separator, is turned into a line break so that the shared one-line
    // rule folds each run of tabs, CR and LF into a single space.
    return values.map((value) => spreadsheetTextLine(value.replaceAll("\t", "\n"))).join("\t");
  }

  /** Encodes complete rows without adding a byte-order mark or trailing newline. */
  static table(rows: readonly (readonly string[])[]): string {
    return rows.map((row) => this.row(row)).join("\n");
  }
}
