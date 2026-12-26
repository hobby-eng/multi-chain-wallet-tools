import { bytesToHex, secp256k1 } from "@ckd/core/crypto.js";
import { describe, expect, it } from "vitest";
import { buildPolicy } from "../src/policy.js";
import { customPolicy, type CustomContext } from "./custom-policy.js";

// Public keys only: k·G of secp256k1 for small k, as compressed keys and, in Tapscript, x-only.
const publicKey = (k: number): string => {
  const secret = new Uint8Array(32);
  new DataView(secret.buffer).setUint32(28, k);
  return bytesToHex(secp256k1.getPublicKey(secret, true));
};
const keys = (context: CustomContext, first: number, count: number): string[] =>
  Array.from({ length: count }, (_, index) => {
    const key = publicKey(first + index);
    return context === "tapscript" ? key.slice(2) : key;
  });
const HASH = "11".repeat(32);

const refusal = (reason: string): string =>
  `Bitcoin Core refuses this Miniscript policy: ${reason}. Nothing was built.`;

// Bitcoin Core 32.1 refuses each of these in wsh() and tr() (descriptor.cpp: IsSane and
// IsNotSatisfiable); the pinned compiler builds a script for every one.
const REFUSED: readonly [string, (key: string, other: string) => string, string][] = [
  [
    "a bare key check",
    (key) => `pk_k(${key})`,
    "its top level is not a complete Miniscript expression (type B)",
  ],
  [
    "a bare key hash check",
    (key) => `pk_h(${key})`,
    "its top level is not a complete Miniscript expression (type B)",
  ],
  ["a hash-only lock", () => `sha256(${HASH})`, "a spending path needs no signature"],
  ["a timelock alone", () => "older(144)", "a spending path needs no signature"],
  ["a repeated key", (key) => `or_d(pk(${key}),pk(${key}))`, "a public key appears more than once"],
  [
    "a repeated key in a threshold",
    (key) => `thresh(1,pk(${key}),s:pk(${key}))`,
    "a public key appears more than once",
  ],
  [
    "height and time locks in one path",
    (key) => `and_v(v:pk(${key}),and_v(v:after(100),after(500000001)))`,
    "one spending path mixes block-height and time locks",
  ],
  [
    "a malleable path",
    (key) => `and_v(v:pk(${key}),or_d(sha256(${HASH}),older(1)))`,
    "a third party could change a valid witness (malleable)",
  ],
  ["an unsatisfiable policy", (key) => `and_v(v:pk(${key}),0)`, "no witness can satisfy it"],
];

describe("custom Miniscript that Bitcoin Core refuses is refused, never built with a warning", () => {
  for (const context of ["p2wsh", "tapscript"] as const) {
    for (const [name, policy, reason] of REFUSED) {
      it(`refuses ${name} in ${context}`, () => {
        const [key = "", other = ""] = keys(context, 1, 2);
        expect(() => customPolicy(context, policy(key, other))).toThrow(refusal(reason));
      });
    }
  }
});

describe.each(["p2wsh", "tapscript"] as const)("the letter case of a key in %s", (context) => {
  const [key = "", other = ""] = keys(context, 1, 2);
  const upper = key.toUpperCase();

  it("does not make a repeated key two keys (AUD-046-FUN001)", () => {
    // Bitcoin Core 32.1's getdescriptorinfo refuses the wsh() and the tr() of both spellings.
    for (const second of [key, upper])
      expect(() => customPolicy(context, `or_d(pk(${key}),pk(${second}))`)).toThrow(
        refusal("a public key appears more than once"),
      );
  });

  it("changes neither the script nor the text of a policy with distinct keys", () => {
    const lower = customPolicy(context, `or_d(pk(${key}),pk(${other}))`);
    const mixed = customPolicy(context, `or_d(pk(${upper}),pk(${other}))`);
    expect(mixed.address).toBe(lower.address);
    expect(mixed.redeemScript).toEqual(lower.redeemScript);
    expect(mixed.miniscript).toBe(`or_d(pk(${upper}),pk(${other}))`);
    expect(mixed.descriptor).toContain(upper);
  });
});

describe("the resource limits of a P2WSH policy", () => {
  /** and_v() of `count` 20-of-20 multisigs, each over its own 20 keys. */
  const multisigs = (count: number): string => {
    const parts = Array.from(
      { length: count },
      (_, index) => `multi(20,${keys("p2wsh", 1 + index * 20, 20).join(",")})`,
    );
    return parts.reduceRight((tail, part) => `and_v(v:${part},${tail})`);
  };
  /** thresh(n) of n distinct keys: 3n - 1 opcodes, n witness items. */
  const threshold = (first: number, count: number): string => {
    const [head = "", ...rest] = keys("p2wsh", first, count);
    return `thresh(${count},pk(${head}),${rest.map((key) => `s:pk(${key})`).join(",")})`;
  };

  it("refuses a witness script over 3,600 bytes", () => {
    expect(() => customPolicy("p2wsh", multisigs(6))).toThrow(
      refusal("its witness script has 4,110 bytes, over the limit of 3,600"),
    );
  });

  it("refuses more than 100 witness items", () => {
    expect(() => customPolicy("p2wsh", multisigs(5))).toThrow(
      refusal("a satisfying witness needs 105 items, over the limit of 100"),
    );
    expect(customPolicy("p2wsh", multisigs(4)).address).toMatch(/^bc1q/u);
  });

  it("counts every opcode of the script, run or not, up to 201", () => {
    expect(customPolicy("p2wsh", threshold(1, 67)).address).toMatch(/^bc1q/u);
    expect(() => customPolicy("p2wsh", threshold(1, 68))).toThrow(
      refusal("a satisfaction can run 203 opcodes, over the limit of 201"),
    );
  });

  it("adds the keys a CHECKMULTISIG on the satisfying path runs", () => {
    const multisig = `multi(20,${keys("p2wsh", 101, 20).join(",")})`;
    expect(customPolicy("p2wsh", `and_v(v:${multisig},${threshold(1, 60)})`).address).toMatch(
      /^bc1q/u,
    );
    expect(() => customPolicy("p2wsh", `and_v(v:${multisig},${threshold(1, 61)})`)).toThrow(
      refusal("a satisfaction can run 203 opcodes, over the limit of 201"),
    );
  });
});

describe("the stack limit of a Tapscript policy", () => {
  it("refuses a satisfying witness of more than 1,000 items", () => {
    const wide = (count: number): string =>
      `and_v(v:multi_a(1,${keys("tapscript", 1, 999).join(",")}),multi_a(1,${keys("tapscript", 1000, count).join(",")}))`;
    expect(customPolicy("tapscript", wide(1)).address).toMatch(/^bc1p/u);
    expect(() => customPolicy("tapscript", wide(2))).toThrow(
      refusal("a satisfying witness needs 1,001 stack items, over the limit of 1,000"),
    );
  });
});

describe("a Bitcoin P2WSH or Taproot preset follows the same rules", () => {
  for (const bitcoinWrapper of ["p2wsh", "p2tr"] as const) {
    it(`refuses a recovery key that repeats a primary key in ${bitcoinWrapper}`, () => {
      const [primary = "", second = ""] = keys("p2wsh", 1, 2);
      const request = (recovery: string) =>
        buildPolicy({
          chain: "bitcoin",
          network: "mainnet",
          required: 1,
          publicKeys: [primary, second],
          lockKind: "relative-blocks",
          lockValue: 144,
          bitcoinWrapper,
          mode: "delayed-recovery",
          recoveryPublicKeys: [recovery],
        });
      expect(request(publicKey(3)).address).toMatch(/^bc1/u);
      expect(() => request(primary)).toThrow(refusal("a public key appears more than once"));
    });
  }

  it("keeps the two-branch decaying form over Legacy P2SH, which Bitcoin Core does not read as Miniscript", () => {
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "mainnet",
      required: 2,
      publicKeys: keys("p2wsh", 1, 3),
      lockKind: "relative-blocks",
      lockValue: 144,
      bitcoinWrapper: "p2sh",
      mode: "decaying-multisig",
      recoveryRequired: 1,
    });
    expect(policy.miniscriptAnalysis).toContain("duplicate keys detected");
    expect(policy.descriptor).toMatch(/^raw\(/u);
  });
});
