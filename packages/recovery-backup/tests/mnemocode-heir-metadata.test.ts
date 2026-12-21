import { describe, expect, it } from "vitest";
import { loadMnemoCode } from "../src/mnemocode-module.js";
import { MnemoCodeHeirSheets, type HeirRoute } from "../src/mnemocode-heirs.js";

// A synthetic route through a page; the sheet holds no secret.
const ROUTE: HeirRoute = {
  subtitle: "Made with a public test page.",
  address: "example/public-test",
  start: ["Find example/public-test, download the page, and open it offline."],
  decode: (mode, words) => [
    `Open Decode, choose ${mode} and ${words} words.`,
    "Type the backup{dates}.",
  ],
  restore: (mode, threshold) => [`Open Restore for ${mode}.`, `Type ${threshold} shares{dates}.`],
  pattern: (mode) => [`Open Decode for ${mode}.`, "Type the legend{dates}."],
  patternShares: (mode, threshold) => [
    `Open Restore for ${mode}.`,
    `Type ${threshold} legends{dates}.`,
  ],
  dateDigitHelp: "If a digit of a date is unclear, the Forgotten tab tries each.",
};

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

const isPdf = (bytes: Uint8Array): boolean =>
  new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-";

describe("MnemoCode's sheet for heirs in the Deriver", () => {
  it("draws the sheet of an encoded backup and of shares, in both sizes", () => {
    const sheets = new MnemoCodeHeirSheets(ROUTE);
    for (const size of ["a5", "a6"] as const) {
      const encoded = sheets.render(
        { backup: { kind: "encoded", format: "colors", words: 12 }, mode: "seedshift", dates: 2 },
        size,
      );
      expect(encoded.fileName).toBe("mnemocode-heirs.pdf");
      expect(isPdf(encoded.bytes)).toBe(true);
      const shares = sheets.render(
        {
          backup: { kind: "shares", format: "colors", threshold: 2, count: 3, codes: 10 },
          mode: "direct",
          dates: 0,
        },
        size,
      );
      expect(isPdf(shares.bytes)).toBe(true);
    }
  });

  it("makes the sheet of an Original Seedshift backup and of its shares, with the route of each", () => {
    const asked: string[] = [];
    const sheets = new MnemoCodeHeirSheets({
      ...ROUTE,
      decode: (mode, words, repair) => (
        asked.push(`decode ${mode}`),
        ROUTE.decode(mode, words, repair)
      ),
      restore: (mode, threshold) => (asked.push(`restore ${mode}`), ROUTE.restore(mode, threshold)),
    });
    const encoded = sheets.render(
      {
        backup: { kind: "encoded", format: "colors", words: 12 },
        mode: "seedshift-legacy",
        dates: 1,
      },
      "a6",
    );
    const shares = sheets.render(
      {
        backup: { kind: "shares", format: "colors", threshold: 2, count: 3, codes: 10 },
        mode: "seedshift-legacy",
        dates: 1,
      },
      "a6",
    );
    expect(isPdf(encoded.bytes)).toBe(true);
    expect(isPdf(shares.bytes)).toBe(true);
    expect(asked).toEqual(["decode seedshift-legacy", "restore seedshift-legacy"]);
  });
});
