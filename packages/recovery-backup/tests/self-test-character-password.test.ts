// The startup known answers of the page's random-character passwords: they pass on the generator
// as built, and each fails on the fault it is there to catch.
import { afterEach, describe, expect, it, vi } from "vitest";
import { CharacterPasswordRecipe } from "@ckd/core/character-password.js";
import { SecretValue } from "@ckd/core/secret-value.js";
import { runCharacterPasswordSelfTest } from "../src/self-test-character-password.js";

afterEach(() => {
  vi.restoreAllMocks();
});

const failed = (label: string): string => `Recovery self-test failed: Random characters: ${label}.`;

describe("the startup known answers of random-character passwords", () => {
  it("pass and name their three checks", () => {
    const report = runCharacterPasswordSelfTest();
    expect(report.passed).toBe(true);
    expect(report.checks).toEqual([
      "Random characters: unbiased draws, look-alikes left out and a redraw for a missing kind",
      "Random characters: shortest lengths of 64 bits and strength",
      "Random characters: refusal of a length under 64 bits",
    ]);
  });

  it("fail when a draw differs from the one worked out by hand", () => {
    // Fault: a build or runtime that maps a byte to another character, which no input can cause.
    vi.spyOn(CharacterPasswordRecipe.prototype, "make").mockImplementation(() =>
      SecretValue.text("00000000000000000000"),
    );
    expect(() => runCharacterPasswordSelfTest()).toThrow(
      failed("bytes above the last whole alphabet dropped"),
    );
  });

  it("fail under their own name when a draw is refused", () => {
    // Fault: a build or runtime whose draw never holds every kind, which no input can cause.
    vi.spyOn(CharacterPasswordRecipe.prototype, "make").mockImplementation(() => {
      throw new Error("The random generator gave no usable password. Try again.");
    });
    expect(() => runCharacterPasswordSelfTest()).toThrow(
      failed("bytes above the last whole alphabet dropped"),
    );
  });

  it("fail when a length under 64 bits is offered", () => {
    // Fault: a build or runtime that offers lengths below the floor, which no input can cause.
    vi.spyOn(CharacterPasswordRecipe, "lengths").mockReturnValue(
      Array.from({ length: 64 }, (_, index) => index + 1),
    );
    expect(() => runCharacterPasswordSelfTest()).toThrow(failed("shortest length of digits"));
  });

  it("fail when a length under 64 bits is accepted", () => {
    // Fault: a build or runtime whose recipe takes a length it does not list first, which no input
    // can cause: every list is right, and 19 digits is accepted at the end of its list.
    const lengths = CharacterPasswordRecipe.lengths.bind(CharacterPasswordRecipe);
    vi.spyOn(CharacterPasswordRecipe, "lengths").mockImplementation((classes, options) => [
      ...lengths(classes, options),
      19,
    ]);
    expect(() => runCharacterPasswordSelfTest()).toThrow(
      failed("a length below the floor refused"),
    );
  });
});
