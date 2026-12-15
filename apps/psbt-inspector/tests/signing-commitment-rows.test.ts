import { describe, expect, it } from "vitest";
import { analyzeSighash, commitmentRows } from "../src/signing-commitments.js";

describe("what a signature commits is said once where it is one answer", () => {
  it("gives one Commitments row while no sighash is chosen", () => {
    expect(commitmentRows(analyzeSighash(null, "segwit-v0"))).toEqual([
      ["Commitments", "Unknown until a sighash type is selected"],
    ]);
  });

  it("keeps the legacy sighash's own answer on the input amount apart", () => {
    expect(commitmentRows(analyzeSighash(null, "legacy"))).toEqual([
      ["Commitments", "Unknown until a sighash type is selected"],
      ["Current input amount", "Not committed by legacy sighash"],
    ]);
  });

  it("keeps a row for each commitment of a known sighash", () => {
    const all = analyzeSighash(0x01, "segwit-v0");
    expect(commitmentRows(all).map(([label]) => label)).toEqual([
      "Current input",
      "Other inputs",
      "Other input sequences",
      "Outputs",
      "Current input amount",
    ]);
  });
});
