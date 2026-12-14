// The page's own password of random characters: the lengths offered per set of kinds, its
// strength, its refusals, unbiased draws with every kind ticked present, and the owner of the
// result. Deterministic sources stand in for the browser's generator through make()'s parameter.
import { describe, expect, it } from "vitest";
import {
  CHARACTER_CLASSES,
  LOOK_ALIKES,
  type CharacterClass,
} from "../src/character-password-values.js";
import { CharacterPasswordRecipe } from "../src/character-password.js";

const ALL: readonly CharacterClass[] = ["lower", "upper", "digits", "symbols"];

/**
 * The shortest length of at least 64 bits for each set of kinds, and bits at chosen lengths, from
 * an independent count: exact integers, by inclusion and exclusion over the passwords that hold
 * every kind (a Python script, not this module's floating-point formula).
 */
const SHORTEST: readonly (readonly [readonly CharacterClass[], number])[] = [
  [["lower"], 14],
  [["upper"], 14],
  [["lower", "upper"], 12],
  [["digits"], 20],
  [["lower", "digits"], 13],
  [["upper", "digits"], 13],
  [["lower", "upper", "digits"], 11],
  [["symbols"], 13],
  [["lower", "symbols"], 11],
  [["upper", "symbols"], 11],
  [["lower", "upper", "symbols"], 11],
  [["digits", "symbols"], 12],
  [["lower", "digits", "symbols"], 11],
  [["upper", "digits", "symbols"], 11],
  [["lower", "upper", "digits", "symbols"], 10],
];
/** The same without look-alikes: 25 small and 24 capital letters, 8 digits and 29 symbols. */
const SHORTEST_WITHOUT_LOOK_ALIKES: readonly (readonly [readonly CharacterClass[], number])[] = [
  [["lower"], 14],
  [["upper"], 14],
  [["lower", "upper"], 12],
  [["digits"], 22],
  [["lower", "digits"], 13],
  [["upper", "digits"], 13],
  [["lower", "upper", "digits"], 12],
  [["symbols"], 14],
  [["lower", "symbols"], 12],
  [["upper", "symbols"], 12],
  [["lower", "upper", "symbols"], 11],
  [["digits", "symbols"], 13],
  [["lower", "digits", "symbols"], 11],
  [["upper", "digits", "symbols"], 11],
  [["lower", "upper", "digits", "symbols"], 11],
];
/** mhfe's own random characters (mhfe src/new_password.rs, CHARACTERS). */
const MHFE_CHARACTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** A source that hands out `bytes` in turn, in batches of the size asked, then zeros. */
function scripted(bytes: readonly number[]): { source: (length: number) => Uint8Array } {
  let next = 0;
  return {
    source: (length) =>
      Uint8Array.from({ length }, () => {
        const byte = bytes[next] ?? 0;
        next += 1;
        return byte;
      }),
  };
}

/** A repeatable stream (xorshift32, Marsaglia 2003), one byte a step; never a real password. */
function stream(seed = 0x9e3779b9): (length: number) => Uint8Array {
  let state = seed >>> 0;
  return (length) =>
    Uint8Array.from({ length }, () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      state >>>= 0;
      return state & 255;
    });
}

function allCharacters(kind: CharacterClass): string {
  return CHARACTER_CLASSES.find(({ id }) => id === kind)?.characters ?? "";
}

describe("a password of random characters made by the page", () => {
  it("offers every length from the shortest of 64 bits up to 64 for each set of kinds", () => {
    for (const [table, avoidLookAlikes] of [
      [SHORTEST, false],
      [SHORTEST_WITHOUT_LOOK_ALIKES, true],
    ] as const)
      for (const [classes, shortest] of table)
        expect(CharacterPasswordRecipe.lengths(classes, { avoidLookAlikes })).toEqual(
          Array.from({ length: 65 - shortest }, (_, index) => shortest + index),
        );
  });

  it("leaves out look-alikes, giving mhfe's own characters for a–z, A–Z and 0–9", () => {
    expect(LOOK_ALIKES).toBe('0O1lI|`"');
    // Digits, then capitals, then small letters: the drawn index runs through the alphabet.
    const recipe = new CharacterPasswordRecipe(["digits", "upper", "lower"], 57, {
      avoidLookAlikes: true,
    });
    expect(recipe.classes).toEqual(["lower", "upper", "digits"]);
    expect(recipe.avoidsLookAlikes).toBe(true);
    using password = recipe.make(scripted(Array.from({ length: 57 }, (_, index) => index)).source);
    expect(password.value.split("").sort().join("")).toBe(
      MHFE_CHARACTERS.split("").sort().join(""),
    );
    expect(new CharacterPasswordRecipe(ALL, 16, { avoidLookAlikes: true }).bits).toBeCloseTo(
      102.463,
      4,
    );
  });

  it("knows the symbols as the 32 punctuation characters of printable ASCII", () => {
    expect(allCharacters("symbols")).toBe("!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~");
    const printable = Array.from({ length: 0x7e - 0x21 + 1 }, (_, index) =>
      String.fromCharCode(0x21 + index),
    ).join("");
    expect(
      CHARACTER_CLASSES.map(({ characters: set }) => set)
        .join("")
        .split("")
        .sort(),
    ).toEqual(printable.split("").sort());
  });

  it("counts the strength of the passwords that hold every kind ticked", () => {
    expect(new CharacterPasswordRecipe(["digits"], 20).bits).toBeCloseTo(66.4386, 4);
    expect(new CharacterPasswordRecipe(["lower", "digits"], 13).bits).toBeCloseTo(67.1879, 4);
    expect(new CharacterPasswordRecipe(ALL, 16).bits).toBeCloseTo(104.5925, 4);
    expect(new CharacterPasswordRecipe(ALL, 20).bits).toBeCloseTo(130.9259, 4);
    expect(new CharacterPasswordRecipe(["symbols", "lower"], 11).classes).toEqual([
      "lower",
      "symbols",
    ]);
  });

  it("refuses no kind at all, and a length below the floor, above 64 or not whole", () => {
    expect(() => new CharacterPasswordRecipe([], 16)).toThrow(
      expect.objectContaining({ code: "core.character-password.classes" }),
    );
    expect(() => CharacterPasswordRecipe.lengths([])).toThrow(
      "Choose at least one kind of character.",
    );
    for (const length of [19, 65, 20.5, Number.NaN, 0])
      expect(() => new CharacterPasswordRecipe(["digits"], length)).toThrow(
        "Choose a length from 20 to 64 characters for these characters.",
      );
    expect(() => new CharacterPasswordRecipe(ALL, 9)).toThrow(
      expect.objectContaining({ code: "core.character-password.length" }),
    );
    // Without look-alikes, 20 and 21 of the eight digits give 60 and 63 bits: refused.
    for (const length of [20, 21])
      expect(
        () => new CharacterPasswordRecipe(["digits"], length, { avoidLookAlikes: true }),
      ).toThrow("Choose a length from 22 to 64 characters for these characters.");
  });

  it("drops the bytes above the last whole alphabet and maps the others by their remainder", () => {
    // For ten digits every byte from 250 up is dropped: 250 values give each digit 25.
    const { source } = scripted([
      255, 250, 3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9, 3, 2, 249, 13, 251, 4,
    ]);
    using password = new CharacterPasswordRecipe(["digits"], 20).make(source);
    expect(password.value).toBe("31415926535897932934");
  });

  it("draws the whole password again when a kind ticked is missing", () => {
    // a–z then 0–9: indexes 0 to 12 give letters only, so the next thirteen are drawn.
    const letters = Array.from({ length: 13 }, (_, index) => index);
    const { source } = scripted([...letters, 26, ...letters.slice(1)]);
    using password = new CharacterPasswordRecipe(["lower", "digits"], 13).make(source);
    expect(password.value).toBe("0bcdefghijklm");
  });

  it("refuses a source that never gives a usable byte, and wipes every byte it drew", () => {
    const drawn: Uint8Array[] = [];
    const source = (length: number): Uint8Array => {
      const bytes = new Uint8Array(length).fill(255);
      drawn.push(bytes);
      return bytes;
    };
    expect(() => new CharacterPasswordRecipe(["digits"], 20).make(source)).toThrow(
      expect.objectContaining({ code: "core.character-password.random" }),
    );
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.every((bytes) => bytes.every((byte) => byte === 0))).toBe(true);
  });

  it("hands the password to an owner that wipes it, and wipes the bytes drawn", () => {
    const drawn: Uint8Array[] = [];
    const next = stream();
    const password = new CharacterPasswordRecipe(ALL, 16).make((length) => {
      const bytes = next(length);
      drawn.push(bytes);
      return bytes;
    });
    expect(password.value).toHaveLength(16);
    expect(drawn.every((bytes) => bytes.every((byte) => byte === 0))).toBe(true);
    password.wipe();
    expect(() => password.value).toThrow("wiped");
  });

  it("uses the browser's generator when no source is given", () => {
    using password = new CharacterPasswordRecipe(["digits"], 20).make();
    expect(password.value).toMatch(/^[0-9]{20}$/u);
  });

  it.each([
    { classes: ALL, length: 16, avoidLookAlikes: false },
    { classes: ["digits", "symbols"] as const, length: 12, avoidLookAlikes: false },
    { classes: ["upper"] as const, length: 14, avoidLookAlikes: false },
    { classes: ALL, length: 16, avoidLookAlikes: true },
  ])(
    "holds every kind ticked and draws each character of a kind equally often ($classes, look-alikes avoided: $avoidLookAlikes)",
    ({ classes, length, avoidLookAlikes }) => {
      const recipe = new CharacterPasswordRecipe(classes, length, { avoidLookAlikes });
      const characters = (kind: CharacterClass): string =>
        allCharacters(kind)
          .split("")
          .filter((character) => !avoidLookAlikes || !LOOK_ALIKES.includes(character))
          .join("");
      const counts = new Map<string, number>();
      const next = stream();
      const passwords = 4000;
      for (let made = 0; made < passwords; made += 1) {
        using password = recipe.make(next);
        const text = password.value;
        expect(text).toHaveLength(length);
        for (const kind of classes)
          expect(text.split("").some((character) => characters(kind).includes(character))).toBe(
            true,
          );
        for (const character of text.split(""))
          counts.set(character, (counts.get(character) ?? 0) + 1);
      }
      for (const kind of classes) {
        const set = characters(kind);
        const total = set
          .split("")
          .reduce((sum, character) => sum + (counts.get(character) ?? 0), 0);
        // Within a kind every character is equally likely: each count stays within five standard
        // deviations of an equal share of the kind's total.
        const share = 1 / set.length;
        const spread = 5 * Math.sqrt(total * share * (1 - share));
        for (const character of set.split(""))
          expect(Math.abs((counts.get(character) ?? 0) - total * share)).toBeLessThan(spread);
      }
      // No character outside the kinds ticked.
      const allowed = classes.map(characters).join("");
      expect([...counts.keys()].every((character) => allowed.includes(character))).toBe(true);
    },
  );
});
