import { describe, expect, it } from "vitest";
import { assertValidMnemonic } from "@ckd/core/bip39.js";
import { createRecoverySeedInputs } from "../src/seed-scan-input.js";
import { typedCandidates, type TypedSeedFields } from "../src/typed-candidates.js";

// The public BIP39 example phrase with its published passphrase.
const PHRASE = `${"abandon ".repeat(11)}about`;
const PASSPHRASE = "TREZOR";

const fields = (typed: Partial<TypedSeedFields>): TypedSeedFields => ({
  singleMnemonic: "",
  singlePassphrase: "",
  batchMnemonics: "",
  batchPassphrases: "",
  ...typed,
});

// The same phrase as a person may paste it into the Single box.
const SINGLE_FORMS = {
  "a leading blank line": `\n${PHRASE}`,
  "a leading Windows blank line": `\r\n${PHRASE}`,
  "a phrase wrapped over two lines": PHRASE.replace("abandon about", "abandon\nabout"),
  "a phrase wrapped with Windows line ends": PHRASE.replace("abandon about", "abandon\r\nabout"),
  "blank lines around the phrase": `\n\n${PHRASE}\n\n`,
} as const;

describe("the Single box on both scan routes (AUD-039-FUN003)", () => {
  for (const [form, singleMnemonic] of Object.entries(SINGLE_FORMS)) {
    it(`reads ${form} as one wallet with its passphrase`, () => {
      const typed = fields({ singleMnemonic, singlePassphrase: PASSPHRASE });
      const candidates = typedCandidates(typed, "single");
      expect(candidates).toHaveLength(1);
      expect(candidates[0]!.passphrase).toBe(PASSPHRASE);
      expect(assertValidMnemonic(candidates[0]!.mnemonic)).toBe(PHRASE);
      const [seed, ...rest] = createRecoverySeedInputs(typed, "single", assertValidMnemonic);
      expect(rest).toHaveLength(0);
      expect(seed).toMatchObject({ mnemonic: PHRASE, passphrase: PASSPHRASE });
    });
  }

  it("leaves an empty Single box without a candidate and refuses it on the one-coin route", () => {
    const typed = fields({ singleMnemonic: "\n \r\n", singlePassphrase: PASSPHRASE });
    expect(typedCandidates(typed, "single")).toEqual([]);
    expect(() => createRecoverySeedInputs(typed, "single", assertValidMnemonic)).toThrow(
      /^Enter exactly/u,
    );
  });
});

describe("the Batch boxes pair lines on both scan routes", () => {
  // Line 1 is blank, line 3 is blank and line 5 has no passphrase line at all.
  const typed = fields({
    batchMnemonics: `\n${PHRASE}\r\n \n${PHRASE}\n${PHRASE}`,
    batchPassphrases: "unused\r\nfirst\r\nunused\nsecond",
  });

  it("keeps each passphrase on its phrase's line and skips the blank records", () => {
    expect(
      typedCandidates(typed, "batch").map(({ id, label, passphrase }) => [id, label, passphrase]),
    ).toEqual([
      ["candidate-2", "Candidate · source line 2", "first"],
      ["candidate-4", "Candidate · source line 4", "second"],
      ["candidate-5", "Candidate · source line 5", ""],
    ]);
    expect(
      createRecoverySeedInputs(typed, "batch", assertValidMnemonic).map(
        ({ id, label, mnemonic, passphrase }) => [id, label, mnemonic === PHRASE, passphrase],
      ),
    ).toEqual([
      ["seed-1", "Seed phrase #1 · source line 2", true, "first"],
      ["seed-2", "Seed phrase #2 · source line 4", true, "second"],
      ["seed-3", "Seed phrase #3 · source line 5", true, ""],
    ]);
  });

  it("refuses a Batch box of blank lines only", () => {
    const blank = fields({ batchMnemonics: "\n \r\n", batchPassphrases: "orphan" });
    expect(typedCandidates(blank, "batch")).toEqual([]);
    expect(() => createRecoverySeedInputs(blank, "batch", assertValidMnemonic)).toThrow(
      "Enter at least one BIP39 seed phrase in batch mode.",
    );
  });
});
