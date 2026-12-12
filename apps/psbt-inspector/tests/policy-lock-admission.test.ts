import { describe, expect, it } from "vitest";
import { PolicyLock } from "../src/policy-lock.js";
import { CONSENSUS_LIMITS, RelativeSequence } from "../src/consensus-limits.js";
import { buildPolicy } from "../src/policy.js";

// Public secp256k1 generator multiples G and 2G.
const PRIMARY = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const RECOVERY = "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5";

describe("Policy lock kind admission", () => {
  it("preserves a stable shared refusal when relative-time rounding exceeds BIP68", () => {
    const maximum = CONSENSUS_LIMITS.bip68SequenceMask * RelativeSequence.secondsPerUnit;
    expect(new PolicyLock("relative-time", maximum).fragment).toBe("older(4259839)");
    expect(() => new PolicyLock("relative-time", maximum + 1)).toThrow(
      expect.objectContaining({ code: "sequence.time.range" }),
    );
  });
  it.each(["unknown", "relative_time", null, undefined, 42, {}])(
    "refuses an unsupported lock kind before compiling it: case %#",
    (kind) => {
      expect(() => Reflect.construct(PolicyLock, [kind, 512])).toThrow(
        expect.objectContaining({ code: "policy.lock.kind" }),
      );
      expect(() => PolicyLock.normalizeInputValue(kind, 1, "minutes")).toThrow(
        expect.objectContaining({ code: "policy.lock.kind" }),
      );
    },
  );
  it("preserves every supported fragment and the relative-time rounding rule", () => {
    expect(new PolicyLock("none", 0).fragment).toBe("");
    expect(new PolicyLock("height", 100).fragment).toBe("after(100)");
    expect(new PolicyLock("time", 500000000).fragment).toBe("after(500000000)");
    expect(new PolicyLock("relative-blocks", 144).fragment).toBe("older(144)");
    expect(new PolicyLock("relative-time", 513).fragment).toBe("older(4194306)");
    expect(PolicyLock.normalizeInputValue("relative-time", 1, "minutes")).toBe(60);
  });

  it.each(["height", "time", "relative-blocks", "relative-time"] as const)(
    "refuses a %s lock of 0, which would impose no delay (R63 L-1)",
    (lockKind) => {
      expect(() => new PolicyLock(lockKind, 0)).toThrow(
        expect.objectContaining({
          code: "policy.lock.zero",
          message: "A lock of 0 imposes no delay; enter at least 1.",
        }),
      );
      expect(() =>
        buildPolicy({
          chain: "bitcoin",
          network: "mainnet",
          mode: "delayed-recovery",
          required: 1,
          publicKeys: [PRIMARY],
          recoveryPublicKeys: [RECOVERY],
          lockKind,
          lockValue: 0,
          bitcoinWrapper: "p2wsh",
        }),
      ).toThrow("A lock of 0 imposes no delay; enter at least 1.");
    },
  );
  it("keeps the shortest relative-time lock: 1 second rounds up to one 512-second unit", () => {
    const lock = new PolicyLock("relative-time", 1);
    expect(lock.fragment).toBe("older(4194305)");
    expect(lock.requirement).toBe(
      "Relative delay of 512 seconds (1 × 512-second units) via BIP68/BIP112 sequence",
    );
  });
});
