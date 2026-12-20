import { describe as group, expect, it, vi } from "vitest";
import type { MhfeCandidate, MhfeSealed } from "@ckd/recovery-mhfe-wasm/core/client.js";
import type { MhfePasswordReview } from "@ckd/recovery-mhfe-wasm/passwords/passwords.js";
import { MhfeError } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import {
  CHECK_STAGES,
  ENCRYPT_STAGES,
  REKEY_STAGES,
  StageProgress,
  candidateSummary,
  clearOnFirstProgress,
  describe,
  keepLine,
  listed,
  readBackDiffers,
  reviewAnswers,
  reviewNeedsChoice,
  reviewOutcome,
  sealedNotes,
  timeRange,
  walletCheckOdds,
} from "../src/ui/recovery-mhfe-status.js";
import { JobClock, TickingLine } from "../src/ui/recovery-progress.js";
import { MhfeRunStopped } from "../src/ui/recovery-mhfe-run.js";

const FULL_SUITE_ID = "MHFE-BIP39-256-EXPERIMENTAL-3";
/** Rounds of one pass through the cipher, as the package's parameters() give them. */
const STAGE_ROUNDS = 12;

function sealed(overrides: Partial<MhfeSealed>): MhfeSealed {
  return {
    container: "public test container",
    suiteId: FULL_SUITE_ID,
    containerFingerprint: "00000000",
    builtInCheck: true,
    otherLengths: [],
    repairWords: null,
    repairProfile: null,
    keep: [{ item: "containerWords", words: 24 }, { item: "password" }],
    ...overrides,
  };
}

function candidate(status: MhfeCandidate["status"], words: MhfeCandidate["words"]): MhfeCandidate {
  return {
    words,
    verified: status === "verified",
    status,
    phrase: "public test phrase",
    suiteId: FULL_SUITE_ID,
    fingerprintWithoutPassphrase: "73c5da0a",
    walletCheck: null,
    statedWords: null,
    otherLengths: [],
  };
}

function review(overrides: Partial<MhfePasswordReview>): MhfePasswordReview {
  return {
    profile: "MHFE-PASSWORD-CHECK-1",
    reading: "notThisShape",
    correction: null,
    correctionText: null,
    offersCorrection: false,
    repairsFirst: false,
    repairs: [],
    ...overrides,
  };
}

group("MHFE panel texts", () => {
  it("empties the password fields once, when the operation reports its first progress", () => {
    const password = { value: "public test password" } as HTMLInputElement;
    const repeat = { value: "public test password" } as HTMLInputElement;
    const clear = clearOnFirstProgress(password, repeat);
    expect(password.value).toBe("public test password");
    clear();
    expect([password.value, repeat.value]).toEqual(["", ""]);
    password.value = "typed again";
    clear();
    expect(password.value).toBe("typed again");
  });

  it("says that an error in the page stopped the operation, and uses the tool's texts", () => {
    const cause = new Error("progress element missing");
    // The error as the package gives it: its constructor stores the page's error as `cause`.
    const error = new MhfeError("CALLBACK_FAILED", "callback failed", { cause });
    expect(describe(error, "fallback")).toContain(
      "Stopped because this page failed to show the progress (progress element missing)",
    );
    expect(describe(new MhfeRunStopped(), "fallback")).toContain("Stopped.");
    // The library's sentence, with the page's next step as `mhfe` adds one to a refused answer.
    expect(
      describe(
        new MhfeError("PASSWORDS_DIFFER", "The password and its repetition differ"),
        "fallback",
      ),
    ).toBe("The password and its repetition differ. Please type them again.");
    expect(describe(new MhfeError("EMPTY_PASSWORD", "The password is empty"), "fallback")).toBe(
      "The password is empty.",
    );
    // A message that ends a sentence already keeps its own full stop.
    expect(describe(new MhfeError("BUSY", "Another operation is still running."), "x")).toBe(
      "Another operation is still running. Wait for it, or press Cancel where it runs.",
    );
  });

  it("joins a list and gives a time as the command-line tool does", () => {
    expect(listed([])).toBe("");
    expect(listed([3])).toBe("3");
    expect(listed([3, 17])).toBe("3 and 17");
    expect(listed(["a", "b", "c"])).toBe("a, b, and c");
    expect(timeRange(60, 120)).toBe("1 to 2 minutes");
    expect(walletCheckOdds(16)).toBe("65,536");
  });

  it("estimates the first round's time left from the expected stage time, then from the rounds", () => {
    let now = 0;
    const encrypt = new StageProgress(ENCRYPT_STAGES, STAGE_ROUNDS, new JobClock(() => now));
    encrypt.expectStage(330);
    now = 14_000;
    expect(encrypt.line({ stage: "encrypt", round: 1, rounds: 24 })).toBe(
      "Encrypting · round 1 of 12 · 14 s elapsed · about 5 min 16 s left",
    );
    // Past the expected time, nothing is guessed until a round has been measured.
    now = 400_000;
    expect(encrypt.line({ stage: "encrypt", round: 1, rounds: 24 })).toBe(
      "Encrypting · round 1 of 12 · 6 min 40 s elapsed",
    );
    now = 440_000;
    expect(encrypt.line({ stage: "encrypt", round: 2, rounds: 24 })).toBe(
      "Encrypting · round 2 of 12 · 7 min 20 s elapsed · about 1 h 20 min left",
    );
  });

  it("counts the rounds of each stage on its own and names the stage", () => {
    let now = 0;
    const clock = new JobClock(() => now);
    const encrypt = new StageProgress(ENCRYPT_STAGES, STAGE_ROUNDS, clock);
    expect(encrypt.line({ stage: "encrypt", round: 1, rounds: 24 })).toBe(
      "Encrypting · round 1 of 12 · 0 s elapsed",
    );
    now = 66_000;
    // Eleven rounds took 66 s, so the last round of the encryption takes about 6 s more; the
    // check's 12 rounds are not counted until the check starts.
    expect(encrypt.line({ stage: "encrypt", round: 12, rounds: 24 })).toBe(
      "Encrypting · round 12 of 12 · 1 min 6 s elapsed · about 6 s left",
    );
    expect(encrypt.line({ stage: "check", round: 13, rounds: 24 })).toBe(
      "Checking the container · round 1 of 12 · 1 min 6 s elapsed · about 1 min 6 s left",
    );
    expect(encrypt.line({ stage: "check", round: 13, rounds: 24 })).toMatch(
      /^Checking the container · round 1 of 12 · /u,
    );
    expect(encrypt.elapsed()).toBe("1 min 6 s");
    expect(
      new StageProgress(REKEY_STAGES, STAGE_ROUNDS, clock).line({
        stage: "encrypt",
        round: 25,
        rounds: 36,
      }),
    ).toMatch(/^Encrypting the new container · round 1 of 12 · /u);
    expect(
      new StageProgress(CHECK_STAGES, STAGE_ROUNDS, clock).line({
        stage: "compare",
        round: 12,
        rounds: 12,
      }),
    ).toBe("Comparing with your wallet · 1 min 6 s elapsed");
  });

  it("keeps the elapsed time of a shown line running between rounds, until something else writes", () => {
    vi.useFakeTimers();
    try {
      let now = 0;
      const progress = new StageProgress(ENCRYPT_STAGES, STAGE_ROUNDS, new JobClock(() => now));
      const status = { textContent: "", isConnected: true } as unknown as HTMLElement;
      progress.show(status, { stage: "encrypt", round: 1, rounds: 24 }, " Note.");
      expect(status.textContent).toBe("Encrypting · round 1 of 12 · 0 s elapsed Note.");
      now = 3_000;
      vi.advanceTimersByTime(1_000);
      expect(status.textContent).toBe("Encrypting · round 1 of 12 · 3 s elapsed Note.");
      // The completion line is not overwritten, and the redrawing stops.
      status.textContent = "Encryption complete in 3 s.";
      now = 9_000;
      vi.advanceTimersByTime(3_000);
      expect(status.textContent).toBe("Encryption complete in 3 s.");
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("estimates a count job's time left from its rate once there is a measure, and keeps it running", () => {
    vi.useFakeTimers();
    try {
      let now = 0;
      const clock = new JobClock(() => now);
      // Before a step is done, and before 3 seconds have given the rate a measure: estimating.
      expect(clock.times(0, 16_191)).toBe("0 s elapsed · estimating…");
      now = 2_000;
      expect(clock.times(256, 16_191)).toBe("2 s elapsed · estimating…");
      now = 12_000;
      // 256 in 12 s: the 15,935 left take about 12 minutes 26 seconds.
      expect(clock.times(256, 16_191)).toBe("12 s elapsed · about 12 min 26 s left");
      // The same line redrawn each second between reports, as a slow batch gives none.
      const line = new TickingLine();
      const status = { textContent: "", isConnected: true } as unknown as HTMLElement;
      line.show(status, () => `Compared 256 of 16,191 · ${clock.times(256, 16_191)}`);
      expect(status.textContent).toBe(
        "Compared 256 of 16,191 · 12 s elapsed · about 12 min 26 s left",
      );
      now = 13_000;
      vi.advanceTimersByTime(1_000);
      expect(status.textContent).toBe(
        "Compared 256 of 16,191 · 13 s elapsed · about 13 min 29 s left",
      );
      status.textContent = "Found.";
      vi.advanceTimersByTime(1_000);
      expect(status.textContent).toBe("Found.");
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("says what to keep from the package's list", () => {
    expect(keepLine(sealed({}).keep)).toBe(
      "Nothing else needs to be kept: the 24 words and the password are enough.",
    );
    expect(
      keepLine([
        { item: "containerWords", words: 24 },
        { item: "password" },
        { item: "repairWords" },
        { item: "passphrase" },
        { item: "pim", value: 3 },
      ]),
    ).toBe(
      "Keep: the 24 words, the password, the repair words apart from the container phrase, the BIP39 passphrase, and PIM 3.",
    );
  });

  it("names any BIP39 passphrase of the wallet where the page did not ask (mhfe encrypt's words)", () => {
    expect(
      keepLine([
        { item: "containerWords", words: 24 },
        { item: "password" },
        { item: "passphraseIfAny" },
      ]),
    ).toBe("Keep: the 24 words, the password, and any BIP39 passphrase of the wallet.");
    expect(
      keepLine([
        { item: "containerWords", words: 24 },
        { item: "password" },
        { item: "passphraseIfAny" },
        { item: "repairWords" },
      ]),
    ).toBe(
      "Keep: the 24 words, the password, any BIP39 passphrase of the wallet, and the repair words apart from the container phrase.",
    );
  });

  it("names the wallet's BIP39 passphrase whenever the package lists it", () => {
    // A rekey of a wallet with a passphrase, new PIM 0, with and without repair words (AUD-022-API004).
    const withoutRepairWords = keepLine([
      { item: "containerWords", words: 24 },
      { item: "password" },
      { item: "passphrase" },
    ]);
    expect(withoutRepairWords).toBe("Keep: the 24 words, the password, and the BIP39 passphrase.");
    expect(withoutRepairWords).not.toContain("Nothing else needs to be kept");
    expect(
      keepLine([
        { item: "containerWords", words: 24 },
        { item: "password" },
        { item: "repairWords" },
        { item: "passphrase" },
      ]),
    ).toBe(
      "Keep: the 24 words, the password, the repair words apart from the container phrase, and the BIP39 passphrase.",
    );
  });

  it("explains a container without a built-in check, a PIM and a word count", () => {
    const same = sealedNotes(sealed({ builtInCheck: false }), true).join(" ");
    expect(same).toContain("This container has no built-in check");
    // The word count to note comes from the package's list of what to keep.
    const full = sealedNotes(
      sealed({
        builtInCheck: false,
        otherLengths: [21],
        keep: [
          { item: "containerWords", words: 24 },
          { item: "pim", value: 2 },
          { item: "wordCount", words: 12 },
        ],
      }),
      false,
    ).join(" ");
    expect(full).toContain("PIM 2");
    expect(full).toContain("your phrase has 12 words");
    expect(full).toContain("A 24-word phrase has no built-in check");
    expect(full).toContain("not from the screen");
  });

  it("says that the wallet check can still verify a 24-word phrase (AUD-039-UI003)", () => {
    const unless = "not verified unless it passes the wallet check";
    // A 24-word phrase in a 24-word container, and one in a container as long as itself.
    expect(sealedNotes(sealed({ builtInCheck: false }), false).join(" ")).toContain(unless);
    expect(sealedNotes(sealed({ builtInCheck: false }), true).join(" ")).toContain(unless);
    // A shorter phrase in a container as long as itself has no wallet check to pass.
    const short = sealedNotes(
      sealed({
        builtInCheck: false,
        keep: [{ item: "containerWords", words: 12 }, { item: "password" }],
      }),
      true,
    ).join(" ");
    expect(short).toContain("recovery shows the phrase as not verified. A wrong password");
    expect(short).not.toContain(unless);
    expect(sealedNotes(sealed({}), false).join(" ")).not.toContain("not verified");
  });

  it("gives every status of a recovered phrase its verdict", () => {
    expect(candidateSummary(candidate("verified", 12))).toMatchObject({ verified: true });
    expect(candidateSummary(candidate("noBuiltInCheck", 12)).text).toMatch(
      /^Not verified: this container keeps/u,
    );
    expect(candidateSummary(candidate("readAs24", 24))).toEqual({
      verified: false,
      text: "Not verified: a 24-word phrase has no built-in check. Compare it with your wallet.",
      hint: "If your original seed phrase has 12 to 21 words, a wrong password or setting gives this too.",
    });
    expect(candidateSummary(candidate("readAs24Chosen", 24)).text).toContain("as you chose");
  });

  it("asks about a check word only when the review needs an answer", () => {
    expect(reviewNeedsChoice(review({}))).toBe(false);
    expect(reviewNeedsChoice(review({ reading: "fits" }))).toBe(false);
    expect(reviewNeedsChoice(review({ reading: "fits", correction: "capitals" }))).toBe(true);
    expect(reviewNeedsChoice(review({ reading: "restorable" }))).toBe(true);
  });

  it("orders the answers of a review as the package says, the password as typed among them", () => {
    const restorable = review({
      reading: "restorable",
      repairsFirst: true,
      repairs: [{ position: 3, word: "abandon", typed: null }],
    });
    const answers = reviewAnswers(restorable);
    expect(answers.map((answer) => answer.label)).toEqual([
      "Word 3: abandon",
      "Use the password as typed",
      "Type the password again",
    ]);
    expect(answers[0]?.repair).toEqual({ repair: 3 });
    expect(reviewOutcome(restorable, { repair: 3 })).toBe(
      "Password: word 3 repaired by its check word.",
    );
    const corrected = review({
      reading: "fits",
      correction: "extraSpaces",
      correctionText: "public test words",
      offersCorrection: true,
    });
    expect(reviewAnswers(corrected).map((answer) => answer.repair)).toEqual([
      "asTyped",
      "typeAgain",
      "corrected",
    ]);
    expect(reviewOutcome(corrected, "corrected")).toBe(
      "Password: extra spaces removed; its check word fits.",
    );
  });

  it("shows the words read back only when they differ from the entry", () => {
    const read = "abandon ability able about";
    expect(readBackDiffers("  Abandon  ability\nable ABOUT ", read)).toBe(false);
    // Words shortened to their first four letters are written out by the reader.
    expect(readBackDiffers("aban abil able abou", read)).toBe(true);
  });
});

group("MHFE refusals with the page's next step", () => {
  it("asks for a secret longer than any answer mhfe reads to be typed again", () => {
    // The refusal as MHFE 0.8.0's runtime words it (secretTooLong in runtime/runtime.js).
    const refusal = new MhfeError(
      "SECRET_TOO_LONG",
      "The password is longer than 8192 bytes; no valid answer is that long.",
    );
    expect(describe(refusal, "fallback")).toBe(
      "The password is longer than 8192 bytes; no valid answer is that long. Please type it again.",
    );
  });
});
