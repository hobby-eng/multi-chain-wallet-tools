// The policy builder's human texts against the fragments it compiles. Public secp256k1 generator
// multiples G to 5G only; the expected fragments follow BIP68 (a time lock sets bit 22 and counts
// 512-second units, rounded up), not the builder's own encoding.
import { describe, expect, it } from "vitest";
import { buildPolicy, type PolicyRequest } from "../src/policy.js";

const G1 = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const G2 = "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5";
const G3 = "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9";
const G4 = "02e493dbf1c10d80f3581e4904930b1404cc6c13900ee0758474fa94abe8c4cd13";
const G5 = "022f8bde4d1a07209355b4a7250a5c5128e88b84bddc619ab7cba8d569b240efe4";

/** A Bitcoin P2WSH 2-of-3 of G, 2G and 3G in supplied order, changed by `changes`. */
function policy(changes: Partial<PolicyRequest>) {
  return buildPolicy({
    chain: "bitcoin",
    network: "mainnet",
    required: 2,
    publicKeys: [G1, G2, G3],
    keyOrder: "supplied",
    lockKind: "none",
    lockValue: 0,
    bitcoinWrapper: "p2wsh",
    ...changes,
  });
}

describe("the policy expression names each lock as its fragment does (AUD-041-UI004)", () => {
  it.each([
    ["relative-blocks", 1, "older(1)", "older(1 block,2-of-3)", "Relative delay of 1 block via"],
    ["relative-blocks", 2, "older(2)", "older(2 blocks,2-of-3)", "Relative delay of 2 blocks via"],
    [
      "relative-time",
      511,
      "older(4194305)",
      "older(512 seconds,2-of-3)",
      "Relative delay of 512 seconds (1 × 512-second units) via",
    ],
    [
      "relative-time",
      512,
      "older(4194305)",
      "older(512 seconds,2-of-3)",
      "Relative delay of 512 seconds (1 × 512-second units) via",
    ],
    [
      "relative-time",
      513,
      "older(4194306)",
      "older(1024 seconds,2-of-3)",
      "Relative delay of 1024 seconds (2 × 512-second units) via",
    ],
    ["height", 25, "after(25)", "after(block height 25,2-of-3)", "Absolute block height ≥ 25;"],
    [
      "time",
      1_500_000_000,
      "after(1500000000)",
      "after(Unix time 1500000000,2-of-3)",
      "Absolute median-time-past locktime ≥ 1500000000;",
    ],
  ] as const)("a %s lock of %i", (lockKind, lockValue, fragment, expression, requirement) => {
    const built = policy({ lockKind, lockValue });
    expect(built.miniscript).toBe(`and_v(v:${fragment},multi(2,${G1},${G2},${G3}))`);
    expect(built.policyExpression).toBe(expression);
    expect(built.spendingRequirement.startsWith(requirement), built.spendingRequirement).toBe(true);
  });

  it("names the locks of every preset with their kind and effective units", () => {
    const relative513 = { lockKind: "relative-time", lockValue: 513 } as const;
    const cases: readonly (readonly [Partial<PolicyRequest>, string, readonly string[]])[] = [
      [
        { ...relative513, mode: "decaying-multisig", recoveryRequired: 1 },
        "or(2-of-3,older(1024 seconds,decayed:1-of-3))",
        ["older(4194306)"],
      ],
      [
        {
          ...relative513,
          mode: "expanding-multisig",
          recoveryPublicKeys: [G4],
          recoveryRequired: 2,
        },
        "or(2-of-3,older(1024 seconds,expanded:2-of-4))",
        ["older(4194306)"],
      ],
      [
        { lockKind: "height", lockValue: 25, mode: "delayed-recovery", recoveryPublicKeys: [G4] },
        "or(2-of-3,after(block height 25,recovery-key))",
        ["after(25)"],
      ],
      [
        {
          lockKind: "relative-blocks",
          lockValue: 2,
          mode: "backup-committee",
          recoveryPublicKeys: [G4, G5],
          recoveryRequired: 1,
        },
        "or(primary:2-of-3,older(2 blocks,backup:1-of-2))",
        ["older(2)"],
      ],
      [
        {
          lockKind: "relative-blocks",
          lockValue: 144,
          mode: "htlc",
          recoveryPublicKeys: [G4, G5],
          recoveryRequired: 1,
          hashKind: "sha256",
          hashDigest: "11".repeat(32),
        },
        `htlc(primary:2-of-3+sha256:${"11".repeat(32)},fallback:older(144 blocks,1-of-2))`,
        ["older(144)"],
      ],
      [
        {
          lockKind: "relative-blocks",
          lockValue: 2,
          secondLockKind: "time",
          secondLockValue: 1_500_000_000,
          mode: "escalating-recovery",
          recoveryPublicKeys: [G4],
          recoveryRequired: 1,
          emergencyPublicKeys: [G5],
          emergencyRequired: 1,
        },
        "or(2-of-3,older(2 blocks,recovery:1-of-1),after(Unix time 1500000000,emergency:1-of-1))",
        ["older(2)", "after(1500000000)"],
      ],
      [
        {
          ...relative513,
          secondLockKind: "height",
          secondLockValue: 40,
          mode: "staged-recovery",
          required: 1,
          publicKeys: [G1],
          recoveryPublicKeys: [G4],
          emergencyPublicKeys: [G5],
        },
        "or(primary-key,older(1024 seconds,first-recovery-key),after(block height 40,second-recovery-key))",
        ["older(4194306)", "after(40)"],
      ],
    ];
    for (const [changes, expression, fragments] of cases) {
      const built = policy(changes);
      expect(built.policyExpression, changes.mode).toBe(expression);
      for (const fragment of fragments) expect(built.miniscript, changes.mode).toContain(fragment);
    }
  });
});

describe("the key order names the fragments the policy compiles to (AUD-041-UI005)", () => {
  const after25 = { lockKind: "height", lockValue: 25, keyOrder: "bip67" } as const;
  /** The key order the requirement states, after its "; key order is ". */
  const keyOrder = (built: { readonly spendingRequirement: string }): string =>
    built.spendingRequirement.split("; key order is ")[1] ?? "";

  it("says thresh() for a decaying or expanding Taproot policy, and multi_a() for a plain one", () => {
    const plain = policy({ bitcoinWrapper: "p2tr", keyOrder: "bip67" });
    expect(plain.miniscript.startsWith("multi_a(2,")).toBe(true);
    expect(keyOrder(plain)).toBe("lexicographically sorted x-only keys committed to multi_a()");

    // The audit's case: 2-of-3 that decays to one signature after height 25.
    const decaying = policy({
      ...after25,
      bitcoinWrapper: "p2tr",
      mode: "decaying-multisig",
      recoveryRequired: 1,
    });
    expect(decaying.miniscript.startsWith("thresh(2,pk(")).toBe(true);
    expect(decaying.miniscript).not.toContain("multi_a");
    expect(keyOrder(decaying)).toBe(
      "lexicographically sorted x-only keys, each in its own pk() of thresh()",
    );

    const expanding = policy({
      ...after25,
      bitcoinWrapper: "p2tr",
      mode: "expanding-multisig",
      recoveryPublicKeys: [G4],
      recoveryRequired: 2,
    });
    expect(expanding.miniscript.startsWith("thresh(2,pk(")).toBe(true);
    expect(expanding.miniscript).toContain(`anl:and_v(v:pk(${G4.slice(2)}),after(25))`);
    expect(keyOrder(expanding)).toBe(
      "lexicographically sorted x-only keys, the primary keys before the added ones, each in its own pk() of thresh()",
    );
  });

  it("names multi() or thresh() where a P2WSH or P2SH policy has no sortedmulti()", () => {
    const standard = policy({ keyOrder: "bip67" });
    expect(standard.descriptor).toMatch(/^wsh\(sortedmulti\(2,/u);
    expect(keyOrder(standard)).toBe("BIP67 lexicographic sortedmulti");

    const locked = policy(after25);
    expect(locked.descriptor).toMatch(/^wsh\(and_v\(v:after\(25\),multi\(2,/u);
    expect(keyOrder(locked)).toBe("BIP67 lexicographically sorted keys committed to multi()");

    const decaying = policy({ ...after25, mode: "decaying-multisig", recoveryRequired: 1 });
    expect(decaying.miniscript.startsWith("thresh(2,pk(")).toBe(true);
    expect(keyOrder(decaying)).toBe(
      "BIP67 lexicographically sorted keys, each in its own pk() of thresh()",
    );
    const supplied = policy({ ...after25, keyOrder: "supplied", mode: "decaying-multisig" });
    expect(keyOrder(supplied)).toBe("keys exactly as entered, each in its own pk() of thresh()");

    // Dash P2SH keeps both branches as multi() over the same keys.
    const dash = policy({
      ...after25,
      chain: "dash",
      network: "testnet",
      bitcoinWrapper: "p2sh",
      mode: "decaying-multisig",
      recoveryRequired: 1,
    });
    expect(dash.miniscript.startsWith("or_i(multi(2,")).toBe(true);
    expect(keyOrder(dash)).toBe("BIP67 lexicographically sorted keys committed to multi()");
  });

  it("says each branch holds one key where the policy has no key list", () => {
    const staged = policy({
      ...after25,
      secondLockKind: "height",
      secondLockValue: 40,
      mode: "staged-recovery",
      required: 1,
      publicKeys: [G1],
      recoveryPublicKeys: [G4],
      emergencyPublicKeys: [G5],
    });
    expect(staged.miniscript).not.toMatch(/multi|thresh/u);
    expect(keyOrder(staged)).toBe("one key in each branch, so no key order applies");
  });
});
