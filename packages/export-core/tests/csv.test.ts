import { describe, expect, it } from "vitest";
import { encodeCsv, encodeCsvCell, neutralizeSpreadsheetFormula } from "../src/csv.js";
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
  });
});
