// The values the Dash providers give are admitted whole: a proven count only as an unsigned
// 64-bit integer (AUD-036-FUN002), and a not-found answer only as its documented body
// (AUD-035-FUN003).
import { describe, expect, it } from "vitest";
import { isExactRecord } from "@ckd/core/records.js";
import { provenCount } from "../src/proven-count.js";

describe("provenCount", () => {
  it("keeps zero, safe integers and values above 2^53 exact", () => {
    expect(provenCount(0n, "balance")).toBe(0n);
    expect(provenCount(7, "revision")).toBe(7n);
    expect(provenCount(2n ** 53n + 1n, "balance")).toBe(2n ** 53n + 1n);
    expect(provenCount(2n ** 64n - 1n, "nonce")).toBe(2n ** 64n - 1n);
  });

  it.each([-1n, -2n, 2n ** 64n, -1, 1.5, "1", null, undefined, Number.MAX_SAFE_INTEGER + 2])(
    "refuses %s",
    (value) => {
      expect(() => provenCount(value, "Identity balance")).toThrow(
        "DAPI returned an invalid Identity balance.",
      );
    },
  );
});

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
