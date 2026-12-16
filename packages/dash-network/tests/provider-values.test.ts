// The values the Dash providers give are admitted whole: a not-found answer only as its
// documented body (AUD-035-FUN003).
import { describe, expect, it } from "vitest";
import { isExactRecord } from "@ckd/core/records.js";

describe("isExactRecord", () => {
  it("admits the documented body alone", () => {
    expect(isExactRecord({ error: "Address not found" }, { error: "Address not found" })).toBe(
      true,
    );
    expect(isExactRecord(JSON.parse('{"message":"not found"}'), { message: "not found" })).toBe(
      true,
    );
  });

  it.each([
    { error: "Address not found", message: "Route GET:/missing not found" },
    { error: "Address not found", statusCode: 404 },
    { error: "Not found" },
    {},
    [],
    null,
    "Address not found",
    Object.assign(Object.create({ inherited: true }), { error: "Address not found" }),
  ])("refuses %j", (value) => {
    expect(isExactRecord(value, { error: "Address not found" })).toBe(false);
  });
});
