// The startup known answers of the page's own password of random characters
// (@ckd/core/character-password.js), which the MHFE panel makes in Encode, Change password and the
// Password tab, in microseconds: four passwords drawn from fixed public bytes, whose results were
// worked out by hand; five shortest lengths of 64 bits for three sets of kinds, with look-alikes and
// without, and one strength, from the closed forms below; and a length the recipe must refuse. No real password is drawn from these
// bytes. Built with mhfe.
import type { CryptoSelfTestReport } from "@ckd/self-test-types";
import type { CharacterClass } from "@ckd/core/character-password-values.js";
import { CharacterPasswordRecipe } from "@ckd/core/character-password.js";
import { errorCode } from "@ckd/core/refusal.js";
import { expectText, fixedBytes, now } from "./self-test-helpers.js";

/**
 * Ten digits: 255, 250 and 251 lie above the last whole set of ten bytes and are dropped; 249 and
 * 13 count by their remainder, 9 and 3.
 */
const DROPPED_BYTES = [
  255, 250, 3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9, 3, 2, 249, 13, 251, 4,
] as const;
const DROPPED_PASSWORD = "31415926535897932934";
/**
 * a–z then 0–9: the first thirteen bytes give letters only and the next thirteen digits only, so
 * each is drawn again; the third has both. A draw that kept the kinds an earlier draw saw would stop
 * at the digits, "0123456789012".
 */
const REDRAWN_BYTES = [
  // Letters only.
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
  // Digits only.
  26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 26, 27, 28,
  // Both.
  26, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
] as const;
const REDRAWN_PASSWORD = "0bcdefghijklm";
/** Digits without look-alikes are the eight from 2 to 9, so every byte counts by its remainder. */
const UNCONFUSED_BYTES = Array.from({ length: 22 }, (_, index) => index);
const UNCONFUSED_PASSWORD = "2345678923456789234567";
/**
 * Every kind without look-alikes: the 86 characters run a–z, A–Z, 0–9, then the symbols, so bytes
 * 0 to 56 spell mhfe's own 57 characters in that order, then three symbols from the start and four
 * from the end; a look-alike left in, or another one left out, shifts them.
 */
const ALPHABET_BYTES = [
  ...Array.from({ length: 60 }, (_, index) => index),
  // The last four symbols.
  82,
  83,
  84,
  85,
] as const;
const ALPHABET_PASSWORD = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!#$_{}~";
/**
 * The shortest length of at least 64 bits for some sets of kinds, with look-alikes or without:
 * 10^19 < 2^64 <= 10^20 for digits; 8^22 = 2^66 > 2^64 > 8^21 for digits without look-alikes;
 * 36^13 - 26^13 - 10^13 >= 2^64 > 36^12 - 26^12 - 10^12 for a–z and 0–9; and for all 94
 * characters, and the 86 without look-alikes, the passwords of 10 and 11 that hold every kind,
 * counted by inclusion and exclusion, reach 2^64 where those one shorter do not.
 */
const SHORTEST: readonly (readonly [readonly CharacterClass[], boolean, number])[] = [
  [["digits"], false, 20],
  [["digits"], true, 22],
  [["lower", "digits"], false, 13],
  [["lower", "upper", "digits", "symbols"], false, 10],
  [["lower", "upper", "digits", "symbols"], true, 11],
];
const EVERY_KIND: readonly CharacterClass[] = ["lower", "upper", "digits", "symbols"];
/**
 * The strength of sixteen characters of every kind: log2 of the 16-character passwords of the 94
 * characters that hold every kind, 30583281110353122281067034705920 by inclusion and exclusion.
 */
const SIXTEEN_BITS = "104.5925";

/**
 * The password `recipe` draws from `bytes`, wiped once it is compared, or "no password" when the
 * draw is refused, which the comparison then reports under its own name.
 */
function drawn(recipe: CharacterPasswordRecipe, bytes: readonly number[]): string {
  try {
    using password = recipe.make(fixedBytes(bytes));
    return password.value;
  } catch {
    return "no password";
  }
}

/** The code `attempt` is refused with, or "accepted". */
function refusal(attempt: () => unknown): string {
  try {
    attempt();
    return "accepted";
  } catch (error) {
    return errorCode(error) ?? "uncoded";
  }
}

/** Throws, naming the rule, when one of the known answers differs. */
export function runCharacterPasswordSelfTest(): CryptoSelfTestReport {
  const started = now();
  expectText(
    "Random characters: bytes above the last whole alphabet dropped",
    drawn(new CharacterPasswordRecipe(["digits"], 20), DROPPED_BYTES),
    DROPPED_PASSWORD,
  );
  expectText(
    "Random characters: a password missing a kind drawn again",
    drawn(new CharacterPasswordRecipe(["lower", "digits"], 13), REDRAWN_BYTES),
    REDRAWN_PASSWORD,
  );
  expectText(
    "Random characters: look-alikes left out",
    drawn(new CharacterPasswordRecipe(["digits"], 22, { avoidLookAlikes: true }), UNCONFUSED_BYTES),
    UNCONFUSED_PASSWORD,
  );
  expectText(
    "Random characters: the alphabet without look-alikes",
    drawn(new CharacterPasswordRecipe(EVERY_KIND, 64, { avoidLookAlikes: true }), ALPHABET_BYTES),
    ALPHABET_PASSWORD,
  );
  for (const [classes, avoidLookAlikes, shortest] of SHORTEST)
    expectText(
      `Random characters: shortest length of ${classes.join(", ")}${avoidLookAlikes ? " without look-alikes" : ""}`,
      String(CharacterPasswordRecipe.lengths(classes, { avoidLookAlikes })[0]),
      String(shortest),
    );
  expectText(
    "Random characters: strength of sixteen of every kind",
    new CharacterPasswordRecipe(EVERY_KIND, 16).bits.toFixed(4),
    SIXTEEN_BITS,
  );
  expectText(
    "Random characters: a length below the floor refused",
    refusal(() => new CharacterPasswordRecipe(["digits"], 19)),
    "core.character-password.length",
  );
  return {
    passed: true,
    checks: [
      "Random characters: unbiased draws, look-alikes left out and a redraw for a missing kind",
      "Random characters: shortest lengths of 64 bits and strength",
      "Random characters: refusal of a length under 64 bits",
    ],
    durationMs: Math.round(now() - started),
  };
}
