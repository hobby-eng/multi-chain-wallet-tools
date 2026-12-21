import { entropyToMnemonic, validateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { describe, expect, it } from "vitest";
import { loadMnemoCode } from "../src/mnemocode-module.js";
import { mnemocodeCode } from "../src/mnemocode-engine.js";
import {
  decodeMnemoCode,
  effectiveMnemoCodeMode,
  encodeMnemoCode,
  ENCODED_FORMATS,
  MNEMOCODE_VERSION,
  mnemoCodeEncodedFingerprint,
  mnemoCodeFormAndMode,
  mnemoCodeRecord,
} from "../src/mnemocode.js";
import { readMnemoCodeBackup } from "../src/mnemocode-reading.js";
import { alwaysMasked, LAST_WORD_REFUSALS } from "../src/mnemocode-facts.js";

// Public BIP39 test phrases and MnemoCode's published date-shift examples only.
const zeroMnemonic =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const dates = "23-09-2026";

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

describe("MnemoCode through its WebAssembly", () => {
  it("pins the version and published direct vectors", () => {
    expect(MNEMOCODE_VERSION).toMatch(/^\d+\.\d+\.\d+$/u);
    expect(encodeMnemoCode(zeroMnemonic, "direct", "unicode", undefined).payload).toBe(
      "768476847684768476847684768476847684768476845728",
    );
    const colors = encodeMnemoCode(zeroMnemonic, "direct", "colors", undefined);
    expect(colors.payload).toBe("#000064 #1EAB91 #3D0964 #5BB491 #7A1264 #98BD91 #B71B64 #D5C694");
    // In #RRGGBB colours each swatch is labelled with its colour, as the codes write it.
    expect(colors.swatches).toEqual(
      colors.payload.split(" ").map((color) => ({ color, label: color })),
    );
  });

  it("writes English words and word numbers only masked", () => {
    for (const format of ["english", "indexes"] as const) {
      expect(alwaysMasked(format)).toBe(true);
      let refusal: unknown;
      try {
        encodeMnemoCode(zeroMnemonic, "direct", format, undefined);
      } catch (cause) {
        refusal = cause;
      }
      expect(mnemocodeCode(refusal)).toBe("core.encoded-backup.form-always-masked");
    }
  });

  it("labels a colour Unicode backup's swatches with its own code points, never #RRGGBB", () => {
    const encoded = encodeMnemoCode(zeroMnemonic, "direct", "colors-unicode", undefined);
    expect(encoded.payload).toMatch(/^(?:[0-9A-F]{4})+$/u);
    const colors = encodeMnemoCode(zeroMnemonic, "direct", "colors", undefined).payload.split(" ");
    const pairs = encoded.payload
      .match(/[0-9A-F]{8}/gu)
      ?.map((pair) => pair.replace(/^(.{4})/u, "$1 "));
    expect(encoded.swatches).toEqual(colors.map((color, at) => ({ color, label: pairs?.[at] })));
    for (const { label } of encoded.swatches ?? [])
      expect(label).toMatch(/^[0-9A-F]{4} [0-9A-F]{4}$/u);
  });

  it("matches the published checksum-valid Seedshift vector", () => {
    const encoded = encodeMnemoCode(zeroMnemonic, "seedshift", "english", dates);
    expect(encoded.payload).toBe(
      "wool abuse actual wool abuse actual wool abuse actual wool abuse congress",
    );
    expect(validateMnemonic(encoded.payload, wordlist)).toBe(true);
    expect(encoded.originalLastWord).toBeUndefined();
    expect(encoded.originalFingerprint).toBe("73c5da0a");
    expect(
      decodeMnemoCode(encoded.record, { mode: "direct", format: "auto", dates }).mnemonic,
    ).toBe(zeroMnemonic);
  });

  it.each([16, 20, 24, 28, 32])(
    "round-trips every form at %i entropy bytes in each mode that takes it",
    (size) => {
      const mnemonic = entropyToMnemonic(
        Uint8Array.from({ length: size }, (_, index) => index),
        wordlist,
      );
      for (const format of ENCODED_FORMATS) {
        for (const mode of ["direct", "seedshift", "seedshift-legacy"] as const) {
          if (mode === "direct" && alwaysMasked(format)) continue;
          const given = mode === "direct" ? undefined : dates;
          const encoded = encodeMnemoCode(mnemonic, mode, format, given);
          expect(
            decodeMnemoCode(encoded.record, {
              mode: "direct",
              format: "auto",
              dates: given,
              lastWord: encoded.originalLastWord,
            }).mnemonic,
          ).toBe(mnemonic);
        }
      }
    },
  );

  it("detects raw forms and refuses ambiguous input", () => {
    for (const format of ["unicode", "colors", "colors-unicode"] as const) {
      const payload = encodeMnemoCode(zeroMnemonic, "direct", format, undefined).payload;
      using reading = readMnemoCodeBackup(payload);
      expect(reading.forms(undefined)).toEqual([format]);
    }
    const ambiguous = "76 84 57 28 90 19 59 27 62 11 89 81 66 42 75 28 50 11 52 30 57 30 62 10";
    expect(() => decodeMnemoCode(ambiguous, { mode: "seedshift", format: "auto", dates })).toThrow(
      /ambiguous/u,
    );
  });

  it("refuses oversized input, missing Seedshift dates and dates without Seedshift", () => {
    expect(() => readMnemoCodeBackup("a".repeat(64 * 1024 + 1))).toThrow(
      expect.objectContaining({ code: "wallet.mnemocode-input.too-large" }),
    );
    expect(() => encodeMnemoCode(zeroMnemonic, "seedshift", "english", undefined)).toThrow();
    // A record of a Direct backup reads the same with dates left in the field.
    const record = encodeMnemoCode(zeroMnemonic, "direct", "unicode", undefined).record;
    expect(decodeMnemoCode(record, { mode: "seedshift", format: "auto", dates }).mnemonic).toBe(
      zeroMnemonic,
    );
  });

  it("refuses a Shamir share where an encoded seed phrase is read, naming where shares are read", () => {
    // A share of the published SSKR test set (sskr.test.ts).
    const share = "ur:sskr/gogrrsbyadaefmnlbnctaaecvoqdfnjpbzecstfgaxtifpsskbfw";
    expect(() => readMnemoCodeBackup(share)).toThrow(/MnemoCode's Restore tab/u);
  });

  it("lets a record decide the mode, and gives the codes' fingerprint before the dates", () => {
    const encoded = encodeMnemoCode(zeroMnemonic, "seedshift", "english", dates);
    expect(mnemoCodeRecord(encoded.record)).toEqual({
      mode: "seedshift",
      format: "english",
      repaired: false,
    });
    expect(mnemoCodeRecord(encoded.payload)).toBeUndefined();
    expect(effectiveMnemoCodeMode(encoded.record, "direct")).toBe("seedshift");
    expect(effectiveMnemoCodeMode(encoded.payload, "direct")).toBe("direct");
    expect(mnemoCodeFormAndMode(encoded.record, { mode: "direct", format: "auto" })).toEqual({
      format: "english",
      mode: "seedshift",
    });
    expect(mnemoCodeEncodedFingerprint(encoded.record, { mode: "direct", format: "auto" })).toBe(
      encoded.encodedFingerprint,
    );
    expect(
      mnemoCodeEncodedFingerprint("wool abuse", { mode: "seedshift", format: "english" }),
    ).toBeUndefined();
  });

  it("names the shorter phrases that codes ending with decoys give", () => {
    const encoded = encodeMnemoCode(zeroMnemonic, "direct", "unicode", undefined);
    // Three more codes after the twelve, as printed cards end with decoys.
    const withDecoys = `${encoded.payload}768476847684`;
    const decoded = decodeMnemoCode(withDecoys, { mode: "direct", format: "unicode" });
    expect(decoded.checksumValid).toBe(false);
    expect(decoded.shorter).toContainEqual({ words: 12, mnemonic: zeroMnemonic });
  });
});

describe("the Original Seedshift through MnemoCode's WebAssembly", () => {
  // MnemoCode's vectors/mnemocode-v1.json, "legacy-seedshift-12": the original Seedshift program's
  // codes, whose last word happens to keep the checksum.
  const ORIGINAL_SOURCE =
    "oppose duck hello neglect reveal key humor mosquito road evoke flock hedgehog";
  const ORIGINAL_DATES = "10-07-1963 27-04-1956 31-01-1994";
  const ORIGINAL_PROGRAM_CODES =
    "mosquito dust hotel maximum rich kitten hair mother salute dream flush hospital";
  const original = { mode: "seedshift-legacy", format: "english", dates: ORIGINAL_DATES } as const;
  // MnemoCode TS 0.1.0's recovery vectors: the original program's codes of the zero phrase, whose
  // last word fails the checksum.
  const FAILING_CODES = "wool abuse actual wool abuse actual wool abuse actual wool abuse addict";
  const zeroOriginal = { mode: "seedshift-legacy", format: "english", dates } as const;

  it("writes the Original Seedshift with a last word that keeps the checksum, and names the word it gave", () => {
    const encoded = encodeMnemoCode(ORIGINAL_SOURCE, "seedshift-legacy", "english", ORIGINAL_DATES);
    // These codes keep the checksum as the program wrote them: the backup is the same.
    expect(encoded.payload).toBe(ORIGINAL_PROGRAM_CODES);
    expect(validateMnemonic(encoded.payload, wordlist)).toBe(true);
    expect(encoded.originalLastWord).toBe("hospital");
    expect(encoded.encodedFingerprint).toMatch(/^[0-9a-f]{8}$/u);
    expect(mnemoCodeEncodedFingerprint(encoded.record, { mode: "direct", format: "auto" })).toBe(
      encoded.encodedFingerprint,
    );
  });

  it("decodes Original Seedshift codes exactly with the word Encode named, and to two phrases at most without it", () => {
    const encoded = encodeMnemoCode(ORIGINAL_SOURCE, "seedshift-legacy", "english", ORIGINAL_DATES);
    expect(decodeMnemoCode(encoded.payload, { ...original, lastWord: "hospital" }).mnemonic).toBe(
      ORIGINAL_SOURCE,
    );
    const without = decodeMnemoCode(encoded.payload, original);
    const phrases = without.candidates ?? [without.mnemonic ?? ""];
    expect(phrases.length).toBeLessThanOrEqual(2);
    expect(phrases).toContain(ORIGINAL_SOURCE);
    // The original program's codes whose last word fails the checksum decode exactly.
    expect(decodeMnemoCode(FAILING_CODES, zeroOriginal).mnemonic).toBe(zeroMnemonic);
  });

  it("refuses a last word that does not fit, and one for codes that need none, in the page's words", () => {
    const encoded = encodeMnemoCode(ORIGINAL_SOURCE, "seedshift-legacy", "english", ORIGINAL_DATES);
    const refusal = (run: () => unknown): unknown => {
      try {
        run();
      } catch (cause) {
        return cause;
      }
      return undefined;
    };
    for (const [word, code] of [
      ["zoo", "core.re-encoding.no-such-last-word"],
      ["not-a-word", "core.re-encoding.no-such-last-word"],
    ] as const) {
      const cause = refusal(() =>
        decodeMnemoCode(encoded.payload, { ...original, lastWord: word }),
      );
      expect(mnemocodeCode(cause)).toBe(code);
      expect((cause as Error).message).toBe(LAST_WORD_REFUSALS[code]);
    }
    const notTaken = refusal(() =>
      decodeMnemoCode(FAILING_CODES, { ...zeroOriginal, lastWord: "addict" }),
    );
    expect(mnemocodeCode(notTaken)).toBe("core.re-encoding.last-word-not-taken");
    expect((notTaken as Error).message).toBe(
      LAST_WORD_REFUSALS["core.re-encoding.last-word-not-taken"],
    );
    // A mode that names no last word leaves a word typed aside.
    const seedshift = encodeMnemoCode(zeroMnemonic, "seedshift", "english", dates);
    expect(
      decodeMnemoCode(seedshift.payload, {
        mode: "seedshift",
        format: "english",
        dates,
        lastWord: "zoo",
      }).mnemonic,
    ).toBe(zeroMnemonic);
  });

  it("gives every refusal of a last word a page text of its own", () => {
    expect(Object.keys(LAST_WORD_REFUSALS).sort()).toEqual([
      "core.encoded-backup.codes-give-several-phrases",
      "core.encoded-backup.last-word-does-not-fit",
      "core.re-encoding.last-word-not-taken",
      "core.re-encoding.no-such-last-word",
    ]);
    expect(new Set(Object.values(LAST_WORD_REFUSALS)).size).toBe(4);
  });

  it("reads a 0.1.0 record of the removed valid-last-word mode as the Original Seedshift", () => {
    const encoded = encodeMnemoCode(ORIGINAL_SOURCE, "seedshift-legacy", "english", ORIGINAL_DATES);
    const record = `MNC1:seedshift-legacy-valid:english:${encoded.payload}`;
    const decoded = decodeMnemoCode(record, {
      mode: "direct",
      format: "auto",
      dates: ORIGINAL_DATES,
      lastWord: "hospital",
    });
    expect(decoded.mode).toBe("seedshift-legacy");
    expect(decoded.mnemonic).toBe(ORIGINAL_SOURCE);
    expect(mnemoCodeRecord(record)).toEqual({
      mode: "seedshift-legacy",
      format: "english",
      repaired: false,
    });
  });

  it("keeps the word count with the last word", () => {
    const encoded = encodeMnemoCode(ORIGINAL_SOURCE, "seedshift-legacy", "english", ORIGINAL_DATES);
    // Codes typed from cards end with decoys: the word count reads only the phrase's codes.
    const withDecoys = `${encoded.payload} abandon zoo`;
    expect(
      decodeMnemoCode(withDecoys, { ...original, lastWord: "hospital", layout: { words: 12 } })
        .mnemonic,
    ).toBe(ORIGINAL_SOURCE);
  });

  it("names the last word of the published Original Seedshift example of the zero phrase", () => {
    // MnemoCode TS 0.1.0's recovery vectors: its Original Seedshift codes end with "addict".
    const encoded = encodeMnemoCode(zeroMnemonic, "seedshift-legacy", "english", dates);
    expect(encoded.payload).toMatch(
      /^wool abuse actual wool abuse actual wool abuse actual wool abuse \w+$/u,
    );
    expect(encoded.originalLastWord).toBe("addict");
    expect(validateMnemonic(encoded.payload, wordlist)).toBe(true);
  });
});
