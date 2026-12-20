import { describe, expect, it } from "vitest";
import { decodeDescriptor } from "../src/descriptor.js";
import { HASHLOCK_KINDS, type HashlockKind } from "../src/descriptor-fragments.js";
import { buildPolicy, policyHex, type PolicyRequest } from "../src/policy.js";

// Public keys only: G and 2G of secp256k1, and BIP341's unspendable NUMS point H as the internal
// key of a single-leaf Taproot output.
const KEY = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const SECOND_KEY = "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5";
const NUMS = "50929b74c1a04954b78b4b6035e97a5e078a5a0f28ec96d547bfee9ace803ac0";

type Context = "p2wsh" | "tapscript";

// Written out here rather than read from the source, so that a changed width fails these tests.
const DIGEST_BYTES: Readonly<Record<HashlockKind, number>> = {
  sha256: 32,
  hash256: 32,
  ripemd160: 20,
  hash160: 20,
};
const HASH_OPCODE: Readonly<Record<HashlockKind, string>> = {
  sha256: "a8",
  hash256: "aa",
  ripemd160: "a6",
  hash160: "a9",
};

// Bitcoin Core 32.1's getdescriptorinfo checksum and deriveaddresses address of
// and_v(v:pk(G),<hash>(11…11)) on mainnet, from the AUD-039 reference run.
const CORE_OUTPUTS: Readonly<Record<Context, Readonly<Record<HashlockKind, [string, string]>>>> = {
  p2wsh: {
    sha256: ["vv3lcjda", "bc1q3en95m30jnerfn79a95ndsmcfccy6j800jlwhwghp8xzh5ut64wswsd0ym"],
    hash256: ["j9lyd49c", "bc1qhqzahszszv4xul48xuse6w566yx0qamyv05h6mldcsujrak8tctslu75sc"],
    ripemd160: ["f4jjc6m4", "bc1q85r0clh6ugqdum0tmkk8cl7elljk65q26eu6pyf993g2qkzvmfwqexjgd7"],
    hash160: ["h4qdfkxe", "bc1qtzdzhkrq3qrf5jxu9fth30sgpng949yqumy7yanqfkhtlhc8n73qqtcy8k"],
  },
  tapscript: {
    sha256: ["u7a5vft5", "bc1pjgy3jy7r94s85wer9xngmz67afk8qx892dfad4xu5sljqrmsufas5k8mcu"],
    hash256: ["h9z3llnw", "bc1ppe0sf9003xahj3l6pv8xrmmd70a9tl7l08vuwh4uww2lrfdjjj5sdkwmma"],
    ripemd160: ["yft5k2je", "bc1pc62wy4xenzmkfny5l6v0d0hrxacx4xzw5f8eqq0l2s9gm6f8hfhsx2awft"],
    hash160: ["fr6y0rh4", "bc1p7dhhhkh96a2sgpgftmm20nttsh6ydljy7cmd5wxrsfr2e0s369rshnmejg"],
  },
};

const contextKey = (context: Context, key = KEY): string =>
  context === "tapscript" ? key.slice(2) : key;

function customPolicy(context: Context, miniscript: string): ReturnType<typeof buildPolicy> {
  return buildPolicy({
    chain: "bitcoin",
    network: "mainnet",
    required: 1,
    publicKeys: [],
    lockKind: "none",
    lockValue: 0,
    bitcoinWrapper: context === "tapscript" ? "p2tr" : "p2wsh",
    mode: "custom-miniscript",
    customMiniscript: miniscript,
    customContext: context,
  });
}

const refusal = (kind: HashlockKind): string =>
  `Invalid hashlock: ${kind}() requires exactly ${DIGEST_BYTES[kind]} digest bytes encoded as hexadecimal.`;

describe("a required hashlock of every width in P2WSH and single-leaf Tapscript (AUD-039-FUN001)", () => {
  for (const context of ["p2wsh", "tapscript"] as const) {
    for (const kind of HASHLOCK_KINDS) {
      for (const shift of [-1, 0, 1]) {
        const bytes = DIGEST_BYTES[kind] + shift;
        const key = contextKey(context);
        const digest = "11".repeat(bytes);
        const body = `and_v(v:pk(${key}),${kind}(${digest}))`;
        if (shift !== 0) {
          it(`refuses ${kind} with ${bytes} digest bytes in ${context}`, () => {
            expect(() => customPolicy(context, body)).toThrow(refusal(kind));
          });
          continue;
        }
        it(`builds ${kind} with ${bytes} digest bytes in ${context} as Bitcoin Core does`, () => {
          const policy = customPolicy(context, body);
          const [checksum, address] = CORE_OUTPUTS[context][kind];
          const payload = context === "tapscript" ? `tr(${NUMS},${body})` : `wsh(${body})`;
          expect(policy.descriptor).toBe(`${payload}#${checksum}`);
          expect(policy.address).toBe(address);
          // <key> CHECKSIGVERIFY SIZE <32> EQUALVERIFY <hash> <digest> EQUAL
          const keyPush = (key.length / 2).toString(16);
          expect(policyHex(policy).redeemScript).toBe(
            `${keyPush}${key}ad82012088${HASH_OPCODE[kind]}${bytes.toString(16)}${digest}87`,
          );
          const decoded = decodeDescriptor(policy.descriptor, { network: "mainnet" });
          const read = decoded.compiledOutput?.rows.find((row) => row.label === "Address");
          expect(read?.value).toBe(address);
        });
      }
    }
  }
});

describe("a nested hashlock is checked wherever it sits", () => {
  const nested: readonly [Context, HashlockKind, (digest: string) => string][] = [
    [
      "p2wsh",
      "hash256",
      (digest) =>
        `andor(pk(${KEY}),or_i(sha256(${"22".repeat(32)}),hash256(${digest})),and_v(v:pk(${SECOND_KEY}),older(144)))`,
    ],
    [
      "p2wsh",
      "ripemd160",
      (digest) => `thresh(2,pk(${KEY}),s:pk(${SECOND_KEY}),a:ripemd160(${digest}))`,
    ],
    [
      "tapscript",
      "hash160",
      (digest) =>
        `or_d(pk(${contextKey("tapscript")}),and_v(v:pk(${contextKey("tapscript", SECOND_KEY)}),hash160(${digest})))`,
    ],
    [
      "tapscript",
      "sha256",
      (digest) =>
        `thresh(1,pk(${contextKey("tapscript")}),a:thresh(1,sha256(${digest}),a:pk(${contextKey("tapscript", SECOND_KEY)})))`,
    ],
  ];
  for (const [context, kind, miniscript] of nested) {
    it(`refuses a short or long ${kind} digest inside ${context} and builds the exact one`, () => {
      const bytes = DIGEST_BYTES[kind];
      expect(customPolicy(context, miniscript("33".repeat(bytes))).address).toMatch(/^bc1/u);
      for (const width of [bytes - 1, bytes + 1])
        expect(() => customPolicy(context, miniscript("33".repeat(width)))).toThrow(refusal(kind));
    });
  }

  it("refuses a wrong digest in one leaf of a Taproot tree the reader compiles", () => {
    const leaf = (digest: string): string =>
      `tr(${NUMS},{pk(${contextKey("tapscript")}),and_v(v:pk(${contextKey("tapscript", SECOND_KEY)}),hash160(${digest}))})`;
    expect(decodeDescriptor(leaf("44".repeat(20))).compiledOutput).not.toBeNull();
    for (const width of [19, 21])
      expect(() => decodeDescriptor(leaf("44".repeat(width)))).toThrow(refusal("hash160"));
  });

  for (const wrapper of ["p2wsh", "p2sh", "p2tr"] as const) {
    it(`refuses an HTLC preset digest of another width in ${wrapper}`, () => {
      for (const kind of HASHLOCK_KINDS) {
        const request = (digest: string): PolicyRequest => ({
          chain: "bitcoin",
          network: "testnet",
          required: 1,
          publicKeys: [KEY],
          lockKind: "relative-blocks",
          lockValue: 144,
          bitcoinWrapper: wrapper,
          mode: "htlc",
          recoveryPublicKeys: [SECOND_KEY],
          recoveryRequired: 1,
          hashKind: kind,
          hashDigest: digest,
        });
        const bytes = DIGEST_BYTES[kind];
        expect(buildPolicy(request("55".repeat(bytes))).miniscript).toContain(
          `${kind}(${"55".repeat(bytes)})`,
        );
        for (const width of [bytes - 1, bytes + 1])
          expect(() => buildPolicy(request("55".repeat(width)))).toThrow(refusal(kind));
      }
    });
  }

  it("refuses an HTLC hashlock kind the builder does not offer", () => {
    expect(() =>
      buildPolicy({
        chain: "bitcoin",
        network: "testnet",
        required: 1,
        publicKeys: [KEY],
        lockKind: "relative-blocks",
        lockValue: 144,
        bitcoinWrapper: "p2wsh",
        mode: "htlc",
        recoveryPublicKeys: [SECOND_KEY],
        // A value the menu does not offer, on purpose.
        hashKind: "md5" as HashlockKind,
        hashDigest: "55".repeat(16),
      }),
    ).toThrow("The hashlock kind is not one the policy builder offers.");
  });
});

describe("timelocks and thresholds in a number form Bitcoin Core refuses", () => {
  it.each([
    ["older", `and_v(v:pk(${KEY}),older(+5))`],
    ["older", `and_v(v:pk(${KEY}),older(1e3))`],
    ["after", `and_v(v:pk(${KEY}),after(0x10))`],
    ["thresh", `thresh(1.0,pk(${KEY}),s:pk(${SECOND_KEY}))`],
    ["multi", `multi(+1,${KEY},${SECOND_KEY})`],
  ])("refuses %s in %s", (name, miniscript) => {
    expect(() => customPolicy("p2wsh", miniscript)).toThrow(
      `Invalid ${name}() argument: write its number in decimal digits only, as Bitcoin Core reads it.`,
    );
  });

  it("refuses a Tapscript multi_a threshold in another form", () => {
    expect(() =>
      customPolicy(
        "tapscript",
        `multi_a(1e0,${contextKey("tapscript")},${contextKey("tapscript", SECOND_KEY)})`,
      ),
    ).toThrow(/Invalid multi_a\(\) argument/u);
  });

  it("reads leading zeros as Bitcoin Core does", () => {
    const padded = customPolicy("p2wsh", `and_v(v:pk(${KEY}),older(0144))`);
    const plain = customPolicy("p2wsh", `and_v(v:pk(${KEY}),older(144))`);
    expect(policyHex(padded).redeemScript).toBe(policyHex(plain).redeemScript);
  });
});
