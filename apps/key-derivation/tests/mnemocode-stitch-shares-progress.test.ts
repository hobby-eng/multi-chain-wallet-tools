import { expect, it } from "vitest";
import { stitchSharesLine } from "../src/ui/recovery-mnemocode-stitch-shares.js";

it("says how many share patterns are written, and for how long the job has run", () => {
  expect(stitchSharesLine({ made: 0, total: 16 }, "4 s")).toBe(
    "Making the share patterns · 16 laid out, writing their PDFs · 4 s elapsed",
  );
  expect(stitchSharesLine({ made: 3, total: 16 }, "1 min 2 s")).toBe(
    "Making the share patterns · 3 of 16 PDFs written · 1 min 2 s elapsed",
  );
});
