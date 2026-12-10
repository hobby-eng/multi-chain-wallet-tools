import { describe, expect, it } from "vitest";
import { ShareSetChoice } from "../src/mnemocode-share-set.js";

describe("the share set of MnemoCode's split", () => {
  it("takes 2 to 16 shares, of which 2 or more and no more than all restore the phrase", () => {
    expect(ShareSetChoice.typed("2", "2")).toMatchObject({ threshold: 2, count: 2 });
    expect(ShareSetChoice.typed(" 16 ", "16")).toMatchObject({ threshold: 16, count: 16 });
    expect(ShareSetChoice.of(3, 5).label).toBe("3 of 5");
    expect(ShareSetChoice.of(3, 5).note).toBe("5 shares, any 3 restore it");
  });

  it("refuses a count outside 2 to 16 and a threshold outside 2 to the count", () => {
    expect(() => ShareSetChoice.typed("2", "17")).toThrow("Choose 2 to 16 shares.");
    expect(() => ShareSetChoice.typed("2", "1")).toThrow("Choose 2 to 16 shares.");
    expect(() => ShareSetChoice.typed("1", "3")).toThrow(
      "Type a number from 2 to 3, the number of shares.",
    );
    expect(() => ShareSetChoice.typed("4", "3")).toThrow(
      "Type a number from 2 to 3, the number of shares.",
    );
  });

  // Number() would read these as whole numbers; a typed set is digits only.
  it.each([
    ["2.0", "3"],
    ["1e1", "16"],
    ["2", "0x3"],
    ["2.5", "3"],
    ["", "3"],
  ])("refuses %s of %s, which are not whole numbers as typed", (threshold, count) => {
    expect(() => ShareSetChoice.typed(threshold, count)).toThrow(RangeError);
  });

  it("offers MnemoCode's usual sets first, each one it takes", () => {
    expect(ShareSetChoice.PRESETS.map((set) => set.label)).toEqual([
      "2 of 3",
      "2 of 4",
      "3 of 4",
      "3 of 5",
      "4 of 6",
      "5 of 7",
    ]);
    for (const set of ShareSetChoice.PRESETS)
      expect(ShareSetChoice.of(set.threshold, set.count)).toEqual(set);
  });
});
