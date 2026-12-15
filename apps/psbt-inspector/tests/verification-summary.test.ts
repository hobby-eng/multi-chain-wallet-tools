import { describe, expect, it } from "vitest";
import { summarizeChecks } from "../src/verification-summary.js";

const check = (
  relationship: string,
  status: "verified" | "not-verified" | "failed" | "not-applicable",
) => ({ relationship, status, detail: `${relationship} detail` }) as const;

describe("a block of checks shows what applies and names the rest once", () => {
  it("keeps the checks that apply and lists the others by name", () => {
    const summary = summarizeChecks([
      check("PSBT framing and field schema", "verified"),
      check("Hash preimages", "not-applicable"),
      check("UTXO binding", "verified"),
      check("MuSig2 participant aggregation", "not-applicable"),
    ]);
    expect(summary.shown.map(({ relationship }) => relationship)).toEqual([
      "PSBT framing and field schema",
      "UTXO binding",
    ]);
    expect(summary.notApplicable).toEqual(["Hash preimages", "MuSig2 participant aggregation"]);
    expect(summary.needsLook).toBe(false);
    expect(summary.counts).toBe("2 verified · 2 not applicable");
  });

  it("needs a look only when a check failed, as signatures are never verified offline", () => {
    expect(summarizeChecks([check("Cryptographic signatures", "not-verified")]).needsLook).toBe(
      false,
    );
    const failed = summarizeChecks([check("UTXO binding", "failed")]);
    expect(failed.needsLook).toBe(true);
    expect(failed.counts).toBe("1 failed");
  });
});
