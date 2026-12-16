// Choices that each exist but contradict one another are refused before anything is built
// (AUD-037-API007).
import { describe, expect, it } from "vitest";
import { admitPolicyChoices } from "../src/policy-choices.js";

describe("admitPolicyChoices", () => {
  it("admits a custom Miniscript only with the output its context names", () => {
    expect(() =>
      admitPolicyChoices({
        mode: "custom-miniscript",
        customContext: "p2wsh",
        bitcoinWrapper: "p2wsh",
      }),
    ).not.toThrow();
    expect(() =>
      admitPolicyChoices({ mode: "custom-miniscript", bitcoinWrapper: "p2wsh" }),
    ).not.toThrow();
    expect(() =>
      admitPolicyChoices({
        mode: "custom-miniscript",
        customContext: "tapscript",
        bitcoinWrapper: "p2tr",
      }),
    ).not.toThrow();
    for (const [customContext, bitcoinWrapper] of [
      ["p2wsh", "p2tr"],
      ["p2wsh", "p2sh"],
      ["tapscript", "p2wsh"],
      ["tapscript", "p2sh"],
      ["tapscript", "p2tr-musig2"],
    ] as const)
      expect(() =>
        admitPolicyChoices({ mode: "custom-miniscript", customContext, bitcoinWrapper }),
      ).toThrow(/disagree/u);
  });

  it("admits MuSig2 with the sorted key order or none, never the supplied one", () => {
    for (const keyOrder of ["bip67", undefined])
      expect(() =>
        admitPolicyChoices({ mode: "locked-multisig", keyOrder, bitcoinWrapper: "p2tr-musig2" }),
      ).not.toThrow();
    expect(() =>
      admitPolicyChoices({
        mode: "locked-multisig",
        keyOrder: "supplied",
        bitcoinWrapper: "p2tr-musig2",
      }),
    ).toThrow(/KeySort/u);
    // The supplied order stays a choice of every other output.
    expect(() =>
      admitPolicyChoices({ mode: "locked-multisig", keyOrder: "supplied", bitcoinWrapper: "p2tr" }),
    ).not.toThrow();
  });
});
