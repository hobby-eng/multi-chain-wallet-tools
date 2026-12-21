// Public BIP39 and MnemoCode fixtures only.
import { describe, expect, it } from "vitest";
import { loadMnemoCode } from "../src/mnemocode-module.js";
import {
  MnemoCodeReEncoding,
  MnemoCodeReEncodingDraft,
  MnemoCodeReEncodingError,
  type ReEncodingInput,
} from "../src/mnemocode-reencoding.js";
import { ENCODED_FORMATS, encodeMnemoCode } from "../src/mnemocode.js";
import { matchedBy } from "../src/mnemocode-wallet.js";

const PUBLIC_PHRASE = `${"abandon ".repeat(11)}about`;
const DATE = "23-09-2026";
// checksum-valid-seedshift-12 in MnemoCode's published mnemocode-v1.json.
const MASKED_NUMBERS = "2027 10 24 2027 10 24 2027 10 24 2027 10 377";
const OLD: ReEncodingInput = {
  input: MASKED_NUMBERS,
  mode: "seedshift",
  format: "indexes",
  dates: DATE,
};
const FINGERPRINT = {
  evidence: { kind: "master-fingerprint", value: "73c5da0a", network: "mainnet" },
  passphrase: "",
} as const;

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
await loadMnemoCode();

describe("MnemoCode re-encoding confirmation", () => {
  it("reproduces the published old backup, and gives the phrase only once confirmed", () => {
    using session = MnemoCodeReEncoding.of(OLD);
    expect(session.phrase).toBe(PUBLIC_PHRASE);
    expect(() => session.confirmedPhrase()).toThrow();
    session.confirmByPerson();
    expect(session.confirmation).toBe("person");
    expect(session.confirmedPhrase()).toBe(PUBLIC_PHRASE);
  });

  it.each(ENCODED_FORMATS)("reads an MNC1 %s record by its own mode and form", (format) => {
    const encoded = encodeMnemoCode(PUBLIC_PHRASE, "seedshift", format, DATE);
    using session = MnemoCodeReEncoding.of({
      ...OLD,
      input: encoded.record,
      mode: "direct",
      format: "auto",
    });
    expect(session.phrase).toBe(PUBLIC_PHRASE);
  });

  it("ignores hidden old dates for a Direct record", () => {
    const record = encodeMnemoCode(PUBLIC_PHRASE, "direct", "unicode", undefined).record;
    using session = MnemoCodeReEncoding.of({ ...OLD, input: record, dates: "not a date" });
    expect(session.phrase).toBe(PUBLIC_PHRASE);
  });

  it("confirms by the wallet only where it matches, keeping a fingerprint's warning", () => {
    using wrong = MnemoCodeReEncoding.of({ ...OLD, dates: "24-09-2026" });
    expect(wrong.phrase).not.toBe(PUBLIC_PHRASE);
    expect(wrong.confirmByWallet(FINGERPRINT).matched).toBe(false);
    expect(wrong.confirmation).toBeUndefined();
    using right = MnemoCodeReEncoding.of(OLD);
    const match = right.confirmByWallet(FINGERPRINT);
    expect(match.matched).toBe(true);
    expect(match.warning).toMatch(/fingerprint/u);
    expect(right.confirmation).toBe("wallet");
    expect(right.confirmationLine(FINGERPRINT)).not.toBe("");
    expect(right.confirmedPhrase()).toBe(PUBLIC_PHRASE);
  });

  it("refuses every use once wiped, and a draft opens fresh sessions until it is wiped", () => {
    const draft = new MnemoCodeReEncodingDraft(OLD);
    const session = draft.open();
    session.wipe();
    expect(() => session.phrase).toThrow(MnemoCodeReEncodingError);
    using again = draft.open();
    expect(again.phrase).toBe(PUBLIC_PHRASE);
    draft.wipe();
    expect(() => draft.open()).toThrow();
  });
  it("confirms a phrase that shares restored as it is, the dates not applied twice", () => {
    // Shares give back the original phrase, their Seedshift removed with the dates already.
    using draft = MnemoCodeReEncodingDraft.ofRestoredPhrase(PUBLIC_PHRASE);
    using session = draft.open();
    expect(session.phrase).toBe(PUBLIC_PHRASE);
    expect(() => session.confirmedPhrase()).toThrow();
    session.confirmByPerson();
    expect(session.confirmedPhrase()).toBe(PUBLIC_PHRASE);
    // A text that is no phrase is refused as MnemoCode refuses it.
    using wrong = MnemoCodeReEncodingDraft.ofRestoredPhrase("abandon zoo");
    expect(() => wrong.open()).toThrow();
  });

  it("reads codes that end with repair words, and says what they put right", () => {
    const codes = encodeMnemoCode(PUBLIC_PHRASE, "seedshift", "indexes", DATE, 3).repair!.codes;
    const damaged = codes.split(" ");
    damaged[2] = "?";
    using session = MnemoCodeReEncoding.of({
      ...OLD,
      input: damaged.join(" "),
      layout: { repair: 3 },
    });
    expect(session.phrase).toBe(PUBLIC_PHRASE);
    expect(session.repair?.filled).toEqual([3]);
  });
});

describe("the words MnemoCode says of a confirmation", () => {
  it("names every kind of wallet evidence by one of the three ways MnemoCode takes", () => {
    const kinds = [
      "address",
      "compressed-public-key",
      "wif",
      "master-xpub",
      "account-xpub",
      "master-fingerprint",
    ] as const;
    expect(kinds.map(matchedBy)).toEqual(["address", "key", "key", "key", "key", "fingerprint"]);
  });

  it("gives the Original Seedshift's phrase of the word Encode named, and refuses another word", () => {
    const encoded = encodeMnemoCode(PUBLIC_PHRASE, "seedshift-legacy", "english", DATE);
    const old = {
      input: encoded.payload,
      mode: "seedshift-legacy",
      format: "english",
      dates: DATE,
    } as const;
    using session = MnemoCodeReEncoding.of({ ...old, lastWord: encoded.originalLastWord ?? "" });
    expect(session.phrase).toBe(PUBLIC_PHRASE);
    expect(() => MnemoCodeReEncoding.of({ ...old, lastWord: "zoo" })).toThrow();
  });
});
