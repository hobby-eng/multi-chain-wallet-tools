import { describe, expect, it } from "vitest";
import {
  encodeCsv,
  encodeCsvCell,
  neutralizeSpreadsheetFormula,
  spreadsheetTextLine,
} from "../src/csv.js";
import { Tsv } from "../src/tsv.js";

describe("the spreadsheet-injection guard", () => {
  it.each([
    ["=1+1", "'=1+1"],
    ["@SUM(1)", "'@SUM(1)"],
    ["\tabc", "'\tabc"],
    ["\rabc", "'\rabc"],
    // R64 M-1: a formula behind leading control, format or white-space characters, which a
    // spreadsheet may drop before it reads the cell (LibreOffice drops a NUL).
    ["\u0000=1+1", "'\u0000=1+1"],
    ["\u0001\u001f+1+1", "'\u0001\u001f+1+1"],
    ["\u007f-1+1", "'\u007f-1+1"],
    ["\u0085=1", "'\u0085=1"],
    [" =1+1", "' =1+1"],
    [" =1+1", "' =1+1"],
    ["\n=1+1", "'\n=1+1"],
    ["​@SUM(1)", "'​@SUM(1)"],
    ["﻿=1+1", "'﻿=1+1"],
    ["　=1+1", "'　=1+1"],
    // R64 L-1: a plain signed decimal number stays a number; anything else after a sign is text.
    ["+0.00000000005", "+0.00000000005"],
    ["-12", "-12"],
    ["-1+1", "'-1+1"],
    ["+1e5", "'+1e5"],
    ["-.5", "'-.5"],
    ["+1.", "'+1."],
    ["-", "'-"],
    ["-12\n", "'-12\n"],
    [" -12", "' -12"],
    // R65 L-1: only as many significant digits as a spreadsheet keeps (15); a longer number stays
    // text, so that no spreadsheet rounds it.
    ["+9007.19925474099", "+9007.19925474099"],
    ["-123456789012345", "-123456789012345"],
    ["+0.000000000000123456789012345", "+0.000000000000123456789012345"],
    ["-000000000000000000001", "-000000000000000000001"],
    ["+90071.99254740993", "'+90071.99254740993"],
    ["-1234567890123456", "'-1234567890123456"],
    ["+0.0000000000001234567890123456", "'+0.0000000000001234567890123456"],
    ["+1.000000000000000", "'+1.000000000000000"],
    ["plain", "plain"],
    ["ab;=2+2;", "ab;=2+2;"],
    ["\u0000plain", "\u0000plain"],
  ])("writes %j as %j", (value, expected) => {
    expect(neutralizeSpreadsheetFormula(value)).toBe(expected);
  });

  it("quotes every CSV cell, so a ';' or tab cannot start a cell of its own (R64 M-1)", () => {
    expect(encodeCsvCell("\u0000=1+1")).toBe('"\'\u0000=1+1"');
    expect(encodeCsvCell("ab;=2+2;")).toBe('"ab;=2+2;"');
    expect(encodeCsvCell("cd\t=3+3\t")).toBe('"cd\t=3+3\t"');
    expect(encodeCsvCell('say "=1"')).toBe('"say ""=1"""');
    expect(encodeCsvCell("+0.00000000005")).toBe('"+0.00000000005"');
    expect(encodeCsvCell(-5n)).toBe('"-5"');
    expect(encodeCsvCell(7)).toBe('"7"');
    expect(encodeCsvCell(null)).toBe('""');
    expect(
      encodeCsv([
        ["a", null],
        ["=b", 1n],
      ]),
    ).toBe('﻿"a",""\r\n"\'=b","1"\r\n');
  });

  it("guards the TSV's cells the same way", () => {
    expect(Tsv.row(["\u0000=1+1", "-12", "-1+1"])).toBe("'\u0000=1+1\t-12\t'-1+1");
    expect(Tsv.row(["+90071.99254740993", "ab\t\r\n\t=1+1", "\t\n=2+2"])).toBe(
      "'+90071.99254740993\tab =1+1\t' =2+2",
    );
  });

  it("writes each text cell on one line, so a line break cannot start a row behind the guard (R65 M-1)", () => {
    // LibreOffice ends a record at a CR or LF inside a quoted cell when ";" or a tab is the
    // separator; the text after it would start a row of its own.
    expect(encodeCsvCell("ab\n=1+1;")).toBe('"ab =1+1;"');
    expect(encodeCsvCell("cd\r=2+2;")).toBe('"cd =2+2;"');
    expect(encodeCsvCell("ij\r\n=5+5;")).toBe('"ij =5+5;"');
    expect(encodeCsvCell("kl\n\n\r\n=6+6\t")).toBe('"kl =6+6\t"');
    // A line break before the formula leaves white space, which the guard looks through.
    expect(encodeCsvCell("\n=HYPERLINK(A1)")).toBe('"\' =HYPERLINK(A1)"');
    expect(encodeCsvCell("\r\n-1+1")).toBe('"\' -1+1"');
    // Separators at which LibreOffice starts no record stay in the text.
    expect(spreadsheetTextLine("a\u2028b\u2029c\u0085d\u000be\u000cf")).toBe(
      "a\u2028b\u2029c\u0085d\u000be\u000cf",
    );
    expect(
      encodeCsv([
        ["a\nb", "=c\r\nd"],
        ["e", 1n],
      ]),
    ).toBe('\uFEFF"a b","\'=c d"\r\n"e","1"\r\n');
  });
});
