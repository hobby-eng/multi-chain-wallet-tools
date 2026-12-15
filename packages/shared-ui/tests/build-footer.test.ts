import { describe, expect, it } from "vitest";
import { buildFooterText } from "../src/build-footer.js";

describe("the build line of a tool's footer", () => {
  it("names the version, the release date and the fingerprint's first sixteen digits", () => {
    expect(
      buildFooterText({
        version: "0.2.0",
        releaseDate: "2026-10-01",
        fingerprint: "81d903680a0919b227d8f672caa8b1921adf2e38418de8232160f90792336608",
      }),
    ).toBe("Build 0.2.0 · 2026-10-01 · 81d903680a0919b2…");
  });
});
