// Repair words through MnemoCode's WebAssembly, against MnemoCode's published vectors
// (vectors/repair-words-v1.json at MnemoCode ecaced9): the words are word indexes, written here as
// codes with independent word lists, MnemoCode's Unicode codes being the code points of the
// traditional Chinese BIP39 list. Public test data only.
import { wordlist as english } from "@scure/bip39/wordlists/english.js";
import { wordlist as chinese } from "@scure/bip39/wordlists/traditional-chinese.js";
import { describe, expect, it } from "vitest";
import { loadMnemoCode } from "../src/mnemocode-module.js";
import {
  decodeMnemoCode,
  encodeMnemoCode,
  mnemoCodeRecord,
  withPageRefusals,
} from "../src/mnemocode.js";
import { entryCodes, readMnemoCodeBackup, recordCodes } from "../src/mnemocode-reading.js";
import {
  noRepairWords,
  repairReport,
  repairReportLines,
  REPAIR_WORD_COUNTS,
} from "../src/mnemocode-repair.js";
import { PAGE_REFUSALS, pageRefusal, REPAIR_REFUSALS } from "../src/mnemocode-facts.js";

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

const indexes = (hex: readonly string[]): number[] => hex.map((code) => Number.parseInt(code, 16));
const unicode = (words: readonly number[]): string[] =>
  words.map((index) => chinese[index]!.codePointAt(0)!.toString(16).toUpperCase());
const words = (list: readonly number[]): string[] => list.map((index) => english[index]!);

/** MnemoCode's published vectors whose stored words are a valid phrase, so Direct encodes them. */
const VECTORS = [
  {
    stored: ["000", "000", "000", "000", "000", "000", "000", "000", "000", "000", "000", "003"],
    direct: ["149", "532", "7A3", "25B", "1F8", "089"],
    seedshift: ["0FB", "480", "611", "3E9", "218", "369"],
  },
  {
    stored: [...Array<string>(23).fill("000"), "066"],
    direct: ["62F", "7D1", "105", "5C0", "1AB", "5C1"],
    seedshift: ["51A", "4E4", "230", "6F5", "29E", "6F4"],
  },
  {
    stored: [...Array<string>(11).fill("7FF"), "7F5"],
    direct: ["47B", "56E", "20D", "612", "00A", "72C"],
    seedshift: ["5C9", "4DC", "3BF", "7A0", "3EA", "4CC"],
  },
] as const;

describe("repair words written by MnemoCode", () => {
  it.each(VECTORS)("give the published Direct repair words of $stored.length words", (vector) => {
    const phrase = words(indexes(vector.stored)).join(" ");
    for (const count of REPAIR_WORD_COUNTS) {
      const encoded = encodeMnemoCode(phrase, "direct", "unicode", undefined, count);
      const expected = [
        ...unicode(indexes(vector.stored)),
        ...unicode(indexes(vector.direct)).slice(0, count),
      ];
      expect(encoded.repair).toEqual({ count, codes: expected.join(" ") });
      // The record names the words and the repair words, and reads back.
      expect(encoded.record).toBe(
        `MNC2:direct:unicode:${vector.stored.length}+${count}:${expected.join(" ")}`,
      );
      expect(decodeMnemoCode(encoded.record, { mode: "seedshift", format: "auto" }).mnemonic).toBe(
        phrase,
      );
    }
  });

  it.each(VECTORS)(
    "read the published Seedshift repair words of $stored.length words as they are",
    (vector) => {
      const stored = words(indexes(vector.stored));
      const codes = [...stored, ...words(indexes(vector.seedshift))].join(" ");
      using reading = readMnemoCodeBackup(codes, {
        layout: { repair: 6 },
        mode: "seedshift",
        format: "english",
      });
      expect(repairReport(reading)).toEqual({
        replaced: [],
        filled: [],
        read: stored.length + 6,
        all: stored.length + 6,
        margin: 6,
      });
      expect(entryCodes(reading, codes, "english")).toEqual({
        text: stored.join(" "),
        format: "english",
      });
    },
  );

  it("put right a wrong code and fill an unreadable one at the bound of three, as the published case", () => {
    const vector = VECTORS[0];
    const codes = unicode([...indexes(vector.stored), ...indexes(vector.direct).slice(0, 3)]);
    codes[2] = unicode([0x155])[0]!;
    codes[13] = "?";
    const phrase = words(indexes(vector.stored)).join(" ");
    const decoded = decodeMnemoCode(codes.join(" "), {
      mode: "direct",
      format: "unicode",
      layout: { words: 12, repair: 3 },
    });
    expect(decoded.mnemonic).toBe(phrase);
    expect(decoded.repair).toEqual({ replaced: [3], filled: [14], read: 14, all: 15, margin: 0 });
    expect(repairReportLines(decoded.repair!)).toEqual([
      "Replaced by the repair words: the code at place 3.",
      "Filled in by the repair words: the code at place 14.",
      "Read 14 of 15 codes; the margin of correction is spent: check the result another way.",
    ]);
  });

  it("find the words of the phrase by the count of the codes where no word count is given", () => {
    const vector = VECTORS[1];
    const phrase = words(indexes(vector.stored)).join(" ");
    const encoded = encodeMnemoCode(phrase, "direct", "unicode", undefined, 3);
    const decoded = decodeMnemoCode(encoded.repair!.codes, {
      mode: "direct",
      format: "auto",
      layout: { repair: 3 },
    });
    expect(decoded.mnemonic).toBe(phrase);
    expect(repairReportLines(decoded.repair!)).toEqual([
      "The repair words found every code as written.",
      "Read 27 of 27 codes; 3 codes were left to check the result with.",
    ]);
  });

  it.each(["english", "indexes", "unicode"] as const)(
    "find the form of %s codes with a ? among them, which no other form reads",
    (format) => {
      const vector = VECTORS[0];
      const phrase = words(indexes(vector.stored)).join(" ");
      const mode = format === "unicode" ? "direct" : "seedshift";
      const dates = mode === "direct" ? undefined : "23-09-2026";
      const encoded = encodeMnemoCode(phrase, mode, format, dates, 3);
      const codes = encoded.repair!.codes.split(" ");
      codes[0] = "?";
      const decoded = decodeMnemoCode(codes.join(" "), {
        mode,
        format: "auto",
        dates,
        layout: { repair: 3 },
      });
      expect([decoded.format, decoded.mnemonic]).toEqual([format, phrase]);
      expect(decoded.repair?.filled).toEqual([1]);
    },
  );

  it("refuse a misspelt word in the words of the form they most likely are", () => {
    const encoded = encodeMnemoCode(
      words(indexes(VECTORS[0].stored)).join(" "),
      "seedshift",
      "english",
      "23-09-2026",
      3,
    );
    const codes = encoded.repair!.codes.split(" ");
    codes[4] = "abandn";
    expect(() =>
      decodeMnemoCode(codes.join(" "), {
        mode: "seedshift",
        format: "auto",
        layout: { repair: 3 },
      }),
    ).toThrow("Unknown English BIP39 word at position 5.");
  });

  it("refuse codes that are no phrase length with the repair words, and the repair words of another mode", () => {
    const vector = VECTORS[0];
    const twelve = words(indexes(vector.stored));
    expect(() =>
      decodeMnemoCode(twelve.join(" "), {
        mode: "seedshift",
        format: "english",
        layout: { repair: 3 },
      }),
    ).toThrow(/^These codes are no seed phrase of 12 to 24 words followed by 3 repair words/u);
    // Seedshift repair words read as Direct: MnemoCode names the mode they agree with.
    const seedshift = [...twelve, ...words(indexes(vector.seedshift)).slice(0, 3)].join(" ");
    expect(() =>
      readMnemoCodeBackup(seedshift, { layout: { repair: 3 }, mode: "direct", format: "english" }),
    ).toThrow(expect.objectContaining({ code: "repair.other-mode" }));
  });

  it("refuse a mode or form that takes none, in the page's words", () => {
    const phrase = words(indexes(VECTORS[0].stored)).join(" ");
    expect(() => encodeMnemoCode(phrase, "direct", "colors", undefined, 3)).toThrow(
      REPAIR_REFUSALS["repair.form"],
    );
    expect(() => encodeMnemoCode(phrase, "seedshift-legacy", "english", "23-09-2026", 6)).toThrow(
      REPAIR_REFUSALS["repair.mode"],
    );
    expect(noRepairWords("seedshift-legacy", "english")).toMatch(/Original Seedshift/u);
    expect(noRepairWords("direct", "colors-unicode")).toMatch(/^Colors take no repair words/u);
    expect(noRepairWords("seedshift", "auto")).toBeUndefined();
  });
});

describe("records read by MnemoCode", () => {
  const phrase = words(indexes(VECTORS[0].stored)).join(" ");

  it("are read whole: a word count never cuts an MNC1 record (AUD-019-FUN001)", () => {
    const encoded = encodeMnemoCode(
      words(indexes(VECTORS[1].stored)).join(" "),
      "direct",
      "unicode",
      undefined,
    );
    const decoded = decodeMnemoCode(encoded.record, {
      mode: "direct",
      format: "auto",
      layout: { words: 12 },
    });
    expect(decoded.mnemonic?.split(" ")).toHaveLength(24);
    expect(decoded.checksumValid).toBe(true);
  });

  it("hold an MNC2 record to a word count given, which MnemoCode refuses where it differs", () => {
    const encoded = encodeMnemoCode(phrase, "seedshift", "indexes", "23-09-2026", 6);
    expect(mnemoCodeRecord(encoded.record)).toEqual({
      mode: "seedshift",
      format: "indexes",
      repaired: true,
    });
    expect(() =>
      readMnemoCodeBackup(encoded.record, {
        layout: { words: 15 },
        mode: "direct",
        format: "auto",
      }),
    ).toThrow(expect.objectContaining({ code: "core.backup-reading.repair-words-differ" }));
    // The record names its repair words: a count chosen for raw codes is not used.
    using reading = readMnemoCodeBackup(encoded.record, { layout: { repair: 3 } });
    expect(repairReport(reading)?.all).toBe(18);
  });

  it("give their codes without the header, a marked MNC1 record's included", () => {
    const encoded = encodeMnemoCode(phrase, "seedshift", "english", "23-09-2026");
    expect(recordCodes(encoded.record)).toBe(encoded.payload);
    const marked = encoded.record.replace(/ abuse /u, " ? ");
    using reading = readMnemoCodeBackup(marked);
    expect(reading.marked).toBe(true);
    expect(entryCodes(reading, marked, "english").text).toBe(recordCodes(marked));
    // A complete record's codes, as the English words of the phrase they spell.
    using whole = readMnemoCodeBackup(encoded.record);
    expect(entryCodes(whole, encoded.record, "english")).toEqual({
      text: encoded.payload,
      format: "english",
    });
  });
});

describe("the page's words for MnemoCode's refusals", () => {
  it("cover the repair and record codes in the page's names, and the shares without a digest", () => {
    for (const code of [
      "repair.form",
      "repair.mode",
      "record.repair-mode",
      "sskr.share-set.no-digest",
      "sskr.share-input.no-digest",
    ])
      expect(pageRefusal(code), code).toBe(PAGE_REFUSALS[code]);
    // One text for one fact, whichever entry refuses it.
    expect(pageRefusal("sskr.share-set.no-digest")).toMatch(/keeps no digest/u);
    expect(pageRefusal("sskr.share-input.no-digest")).toBe(pageRefusal("sskr.share-set.no-digest"));
    // A code the page does not word keeps MnemoCode's own words.
    expect(pageRefusal("repair.unresolved")).toBeUndefined();
    expect(pageRefusal(undefined)).toBeUndefined();
    expect(new Set(Object.values(PAGE_REFUSALS)).size).toBe(Object.keys(PAGE_REFUSALS).length - 1);
  });

  it("replace a refusal thrown with those codes, the code kept, and let any other through", () => {
    // A refusal of each code made here as MnemoCode throws it; the shares tests reach both.
    for (const code of ["sskr.share-set.no-digest", "sskr.share-input.no-digest"]) {
      const refusal = Object.assign(new Error("MnemoCode's own words"), { code });
      expect(() =>
        withPageRefusals(() => {
          throw refusal;
        }),
      ).toThrow(expect.objectContaining({ code, message: PAGE_REFUSALS[code], cause: refusal }));
    }
    const other = Object.assign(new Error("other"), { code: "sskr.share-set.no-phrase-fits" });
    expect(() =>
      withPageRefusals(() => {
        throw other;
      }),
    ).toThrow(other);
  });
});
