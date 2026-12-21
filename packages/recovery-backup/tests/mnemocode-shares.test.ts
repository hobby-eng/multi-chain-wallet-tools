import { describe, expect, it } from "vitest";
import { loadMnemoCode } from "../src/mnemocode-module.js";
import { mnemocodeCode, type MnemoCodeBinding } from "../src/mnemocode-engine.js";
import {
  MnemoCodeShareJobs,
  splitShares,
  typedShares,
  type RestoreOutcome,
} from "../src/mnemocode-shares.js";
import { LAST_WORD_REFUSALS, SHARE_REFUSALS, sharesGiveNoPhrase } from "../src/mnemocode-facts.js";

// Public BIP39 test phrases, MnemoCode's published date example and synthetic passphrases only.
const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const FINGERPRINT = "73c5da0a";
const DATES = "23-09-2026";
const ignore = (): void => undefined;

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
const binding: MnemoCodeBinding = await loadMnemoCode();
const jobs = new MnemoCodeShareJobs(binding);

function phrases(outcome: RestoreOutcome): string[] {
  if (outcome.kind !== "phrases") throw new Error(`Expected phrases, got ${outcome.kind}.`);
  return outcome.phrases.map((phrase) => phrase.mnemonic);
}

describe("MnemoCode shares in the Deriver", () => {
  it("splits a phrase into checked shares, with UR records for the cards, and restores it from two", () => {
    const split = splitShares({
      phrase: PHRASE,
      mode: "direct",
      dates: undefined,
      threshold: 2,
      count: 3,
      form: "words",
    });
    expect(split.shares).toHaveLength(3);
    expect(split.records.every((record) => record.startsWith("ur:sskr/"))).toBe(true);
    expect(split.keepingNote("files")).toMatch(/2 of the 3 shares/u);
    const restored = jobs.restore(
      {
        answer: `${split.shares[0]}\n${split.shares[2]}`,
        mode: "direct",
        dates: undefined,
        confirmed: false,
      },
      ignore,
    );
    expect(phrases(restored)).toEqual([PHRASE]);
  });

  it("reads the shares of one answer by line or by ;", () => {
    expect(typedShares(" a ;b\n\nc ")).toEqual(["a", "b", "c"]);
  });

  it("repairs an unreadable element with the shares together, and says what it filled in", () => {
    const { shares } = splitShares({
      phrase: PHRASE,
      mode: "direct",
      dates: undefined,
      threshold: 2,
      count: 3,
      form: "words",
    });
    const damaged = shares[0]!.split(" ");
    damaged[5] = "?";
    const restored = jobs.restore(
      {
        answer: [damaged.join(" "), shares[1]].join("\n"),
        mode: "direct",
        dates: undefined,
        confirmed: false,
      },
      ignore,
    );
    expect(phrases(restored)).toEqual([PHRASE]);
    if (restored.kind === "phrases")
      expect(restored.phrases[0]?.repairs.join(" ")).toMatch(/Share 1: element 6/u);
    const repaired = jobs.repair(
      {
        answer: [damaged.join(" "), shares[1]].join("\n"),
        mode: "direct",
        dates: undefined,
        confirmed: false,
      },
      ignore,
    );
    expect(repaired.kind).toBe("shares");
    if (repaired.kind === "shares") {
      expect(repaired.shares.map((share) => share.text)).toContain(shares[0]);
      expect(repaired.shares.every((share) => share.record.startsWith("ur:sskr/"))).toBe(true);
    }
  });

  it("restores a Seedshift phrase with whole dates, and searches a forgotten digit with the wallet", () => {
    const { shares } = splitShares({
      phrase: PHRASE,
      mode: "seedshift",
      dates: DATES,
      threshold: 2,
      count: 3,
      form: "ur",
    });
    const answer = shares.slice(0, 2).join("\n");
    expect(
      phrases(jobs.restore({ answer, mode: "seedshift", dates: DATES, confirmed: false }, ignore)),
    ).toEqual([PHRASE]);
    // Without a wallet, every guessed date gives a valid phrase: MnemoCode asks for one.
    expect(
      jobs.restore({ answer, mode: "seedshift", dates: "2?-09-2026", confirmed: false }, ignore)
        .kind,
    ).toBe("trouble");
    const found = jobs.restore(
      {
        answer,
        mode: "seedshift",
        dates: "2?-09-2026",
        confirmed: false,
        wallet: {
          evidence: { kind: "master-fingerprint", value: FINGERPRINT, network: "mainnet" },
          passphrase: "",
        },
      },
      ignore,
    );
    expect(phrases(found)).toEqual([PHRASE]);
    if (found.kind === "phrases") expect(found.warnings.join(" ")).toMatch(/fingerprint/u);
  });

  it("stores the restored phrase in a candidate list to the Scanner's key", () => {
    const { shares } = splitShares({
      phrase: PHRASE,
      mode: "direct",
      dates: undefined,
      threshold: 2,
      count: 3,
      form: "words",
    });
    using session = binding.SessionIdentity.create();
    const restored = jobs.restore(
      {
        answer: shares.slice(0, 2).join("\n"),
        mode: "direct",
        dates: undefined,
        confirmed: false,
        list: { kind: "key", recipient: session.recipient },
        listPassphrase: "TREZOR",
      },
      ignore,
    );
    if (restored.kind !== "phrases" || restored.list === undefined)
      throw new Error("No list was written.");
    using opened = binding.OpenedCandidateList.read(session.decrypt(restored.list.bytes));
    expect([opened.phrase(0), opened.passphrase(0)]).toEqual([PHRASE, "TREZOR"]);
  });

  it("refuses too few shares", () => {
    const { shares } = splitShares({
      phrase: PHRASE,
      mode: "direct",
      dates: undefined,
      threshold: 2,
      count: 3,
      form: "words",
    });
    const outcome = jobs.restore(
      { answer: shares[0]!, mode: "direct", dates: undefined, confirmed: false },
      ignore,
    );
    expect(outcome.kind).toBe("trouble");
  });
});

describe("Original Seedshift shares in the Deriver", () => {
  // MnemoCode TS 0.1.0's recovery vectors end the Original Seedshift codes of PHRASE and DATES with
  // "addict", the word Encode names to remember.
  const split = () =>
    splitShares({
      phrase: PHRASE,
      mode: "seedshift-legacy",
      dates: DATES,
      threshold: 2,
      count: 3,
      form: "words",
    });

  it("names the word to remember when the phrase is split", () => {
    expect(split().originalLastWord).toBe("addict");
    expect(
      splitShares({
        phrase: PHRASE,
        mode: "seedshift",
        dates: DATES,
        threshold: 2,
        count: 3,
        form: "words",
      }).originalLastWord,
    ).toBeUndefined();
  });

  it("restores the phrase exactly with the word, and one or two phrases with it among them without", () => {
    const { shares } = split();
    const request = {
      answer: `${shares[0]}\n${shares[1]}`,
      mode: "seedshift-legacy",
      dates: DATES,
      confirmed: false,
    } as const;
    expect(phrases(jobs.restore({ ...request, lastWord: "addict" }, ignore))).toEqual([PHRASE]);
    const without = phrases(jobs.restore(request, ignore));
    expect(without.length).toBeLessThanOrEqual(2);
    expect(without).toContain(PHRASE);
    // A word that does not fit rules out every phrase; one that is no single word is refused.
    expect(jobs.restore({ ...request, lastWord: "zoo" }, ignore)).toMatchObject({
      kind: "trouble",
      code: "core.share-restore.last-word-fits-no-phrase",
      message: sharesGiveNoPhrase(
        "core.share-restore.last-word-fits-no-phrase",
        "seedshift-legacy",
      ),
    });
    // With a wallet, MnemoCode's message that no phrase matches it stays.
    const withWallet = jobs.restore(
      {
        ...request,
        lastWord: "zoo",
        wallet: {
          evidence: { kind: "master-fingerprint", value: FINGERPRINT, network: "mainnet" },
          passphrase: "",
        },
      },
      ignore,
    );
    expect(withWallet).toMatchObject({ kind: "trouble", message: /wallet given/u });
    expect(withWallet).not.toHaveProperty("code");
    let refusal: unknown;
    try {
      jobs.restore({ ...request, lastWord: "two words" }, ignore);
    } catch (cause) {
      refusal = cause;
    }
    expect(mnemocodeCode(refusal)).toBe("core.re-encoding.no-such-last-word");
    expect((refusal as Error).message).toBe(
      LAST_WORD_REFUSALS["core.re-encoding.no-such-last-word"],
    );
    // A mode that names no last word leaves a word given aside.
    const masked = splitShares({
      phrase: PHRASE,
      mode: "seedshift",
      dates: DATES,
      threshold: 2,
      count: 3,
      form: "words",
    }).shares;
    const seedshift = {
      answer: `${masked[0]}\n${masked[1]}`,
      mode: "seedshift",
      dates: DATES,
      confirmed: false,
      lastWord: "zoo",
    } as const;
    expect(phrases(jobs.restore(seedshift, ignore))).toEqual([PHRASE]);
  });

  it("names the fields to check where the shares and dates give no valid phrase", () => {
    const { shares } = split();
    // Other dates than the shares were masked with: neither phrase of the codes has a valid checksum.
    const request = {
      answer: `${shares[0]}\n${shares[1]}`,
      mode: "seedshift-legacy",
      dates: "11-11-2011",
      confirmed: false,
    } as const;
    const message = sharesGiveNoPhrase("core.share-restore.no-valid-phrase", "seedshift-legacy");
    expect(jobs.restore(request, ignore)).toMatchObject({
      kind: "trouble",
      code: "core.share-restore.no-valid-phrase",
      message,
    });
    expect(message).toBe(
      "These shares and dates give no seed phrase with a valid checksum: check the Seedshift dates, the shares (change one, or add more) and whether Seedshift was used.",
    );
    expect(sharesGiveNoPhrase("core.share-restore.no-valid-phrase", "direct")).toBe(
      "These shares give no seed phrase with a valid checksum: check the shares (change one, or add more) and whether Seedshift was used.",
    );
    expect(
      sharesGiveNoPhrase("core.share-restore.last-word-fits-no-phrase", "seedshift-legacy"),
    ).toBe(
      "That last word fits no seed phrase of these shares and dates: check it against the word Encode named, then the Seedshift dates, the shares (change one, or add more) and whether Seedshift was used.",
    );
    expect(sharesGiveNoPhrase(undefined, "seedshift-legacy")).toBeUndefined();
  });
});

describe("shares of a set that keeps no digest", () => {
  it("are refused a joint repair of marked shares, and each is repaired alone", () => {
    // One group of one share, which restores the phrase alone: the set keeps no digest.
    using split = binding.SplitShares.splitGroups(PHRASE, 1, Uint32Array.of(1, 1), "words");
    const [share] = split.shares();
    const marked = share!.split(" ");
    marked[10] = "?";
    const answer = marked.join(" ");
    const restored = jobs.restore(
      { answer, mode: "direct", dates: undefined, confirmed: false },
      ignore,
    );
    expect(restored).toMatchObject({
      kind: "trouble",
      code: "sskr.share-input.no-digest",
      message: SHARE_REFUSALS["sskr.share-input.no-digest"],
    });
    // MnemoCode's share repair writes it again alone, by its own checksum, and says so.
    const repaired = jobs.repair(
      { answer, mode: "direct", dates: undefined, confirmed: false },
      ignore,
    );
    expect(repaired.kind).toBe("shares");
    if (repaired.kind === "shares") expect(repaired.shares.map((one) => one.text)).toEqual([share]);
    expect(repaired.lines.join(" ")).toMatch(/keeps no digest/u);
  });
});
