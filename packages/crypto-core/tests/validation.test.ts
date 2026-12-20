import { describe, expect, it } from "vitest";
import { IntegerInput, parseConcurrency, parseInteger } from "../src/validation.js";

describe("shared numeric validation", () => {
  it("accepts bounded values and rejects unsafe/negative values", () => {
    expect(parseInteger("0", "Account")).toBe(0);
    expect(parseInteger("4", "Account", 1)).toBe(4);
    expect(parseConcurrency("5")).toBe(5);
    expect(() => parseInteger("-1", "Account")).toThrow(/at least 0/iu);
    expect(() => parseInteger("1.5", "Account")).toThrow(/whole number/iu);
    expect(() => parseConcurrency("0")).toThrow(/1 to 5/iu);
    expect(() => parseConcurrency("6")).toThrow(/1 to 5/iu);
  });
});

it.each(["", " ", "\t\n"])("refuses missing numeric text %j instead of zero", (value) => {
  expect(() => parseInteger(value, "Account")).toThrow();
});

it.each(["0x10", "0b10", "0o10"])("refuses a non-decimal integer encoding %s", (value) => {
  expect(() => parseInteger(value, "Account")).toThrow();
});

it.each([
  ["1.0", 1],
  ["1e3", 1000],
  ["001", 1],
  [" +1 ", 1],
] as const)("keeps decimal native notation %s", (value, expected) => {
  expect(parseInteger(value, "Count")).toBe(expected);
});

it("bounds raw numeric text before conversion", () => {
  expect(parseInteger("0".repeat(64), "Count")).toBe(0);
  expect(() => parseInteger("0".repeat(65), "Count")).toThrow(
    expect.objectContaining({ code: "input.integer.text-size" }),
  );
});

it.each([NaN, Infinity, -1])("refuses an invalid upper bound %s", (maximum) => {
  expect(() => parseInteger("0", "Count", 0, maximum)).toThrow(
    expect.objectContaining({ code: "input.integer.invalid" }),
  );
});

// A double rounds each of these to a whole number; none of them is one (AUD-038-FUN002).
it.each([
  "1.0000000000000000001",
  "0.99999999999999999999",
  "1.5e0",
  "15e-1",
  "9007199254740993",
  "9007199254740992",
  "1e16",
  "1e99999999999999999999",
])("refuses %s, which is no safe whole number", (value) => {
  expect(() => parseInteger(value, "Account", 0, 10)).toThrow(
    expect.objectContaining({ code: "input.integer.invalid" }),
  );
  expect(IntegerInput.wholeNumber(value)).toBeNaN();
});

it.each([
  ["2.0", 2],
  ["2.", 2],
  ["0.7e1", 7],
  ["700e-2", 7],
  ["-0", 0],
  ["0e99999999999999999999", 0],
  ["-3", -3],
  ["9007199254740991", 9007199254740991],
  ["9.007199254740991e15", 9007199254740991],
] as const)("reads %s exactly as %d", (value, expected) => {
  expect(IntegerInput.wholeNumber(value)).toBe(expected);
});

it.each(["", " ", ".", "e1", "+", "1e", "1..0", "0x10", "1_000"])(
  "reads no whole number from %j",
  (value) => {
    expect(IntegerInput.wholeNumber(value)).toBeNaN();
  },
);
