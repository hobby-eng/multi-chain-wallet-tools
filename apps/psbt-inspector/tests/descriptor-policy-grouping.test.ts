import { describe, expect, it } from "vitest";
import { decodeDescriptor } from "../src/descriptor.js";

// The generator G and 2·G as two fixed public keys (secp256k1's published base point).
const A = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const B = "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5";
const SIGN_A = "one signature from 0279be66…f81798, fingerprint not supplied, derivation fixed key";
const SIGN_B = "one signature from 02c6047f…709ee5, fingerprint not supplied, derivation fixed key";
const DELAY = "relative timelock 144 = 144 blocks after confirmation of the spent UTXO";

/** The delay is common to both keys; reversed, the keys swap places in the OR. */
const COMMON_DELAY = `wsh(and_v(v:older(144),or_i(pk(${A}),pk(${B}))))`;
const COMMON_DELAY_REVERSED = `wsh(and_v(v:older(144),or_i(pk(${B}),pk(${A}))))`;
/** Only A waits; reversed, the immediate B comes first. */
const DELAYED_A = `wsh(or_i(and_v(v:older(144),pk(${A})),pk(${B})))`;
const DELAYED_A_REVERSED = `wsh(or_i(pk(${B}),and_v(v:older(144),pk(${A}))))`;
/** Only B waits. */
const DELAYED_B = `wsh(or_i(and_v(v:older(144),pk(${B})),pk(${A})))`;

const cards = (descriptor: string) =>
  decodeDescriptor(descriptor).pathCards.map(({ availability, requirement, keys }) => ({
    availability,
    requirement,
    keys,
  }));

describe("the spending summary keeps the grouping of AND and OR (AUD-041-UI001)", () => {
  it("says the delay is common to both keys", () => {
    expect(decodeDescriptor(COMMON_DELAY).spendingPaths).toEqual([
      `Script path: wsh wrapper: ${DELAY} AND (${SIGN_A} OR ${SIGN_B}).`,
    ]);
    expect(decodeDescriptor(COMMON_DELAY_REVERSED).spendingPaths).toEqual([
      `Script path: wsh wrapper: ${DELAY} AND (${SIGN_B} OR ${SIGN_A}).`,
    ]);
  });

  it("says which alternative waits when only one does", () => {
    expect(decodeDescriptor(DELAYED_A).spendingPaths).toEqual([
      `Script path: wsh wrapper: (${DELAY} AND ${SIGN_A}) OR ${SIGN_B}.`,
    ]);
    expect(decodeDescriptor(DELAYED_A_REVERSED).spendingPaths).toEqual([
      `Script path: wsh wrapper: ${SIGN_B} OR (${DELAY} AND ${SIGN_A}).`,
    ]);
    expect(decodeDescriptor(DELAYED_B).spendingPaths).toEqual([
      `Script path: wsh wrapper: (${DELAY} AND ${SIGN_B}) OR ${SIGN_A}.`,
    ]);
  });

  it("gives each path card its own availability and key", () => {
    const after = "After relative 144 = 144 blocks";
    const keyA = ["0279be66…f81798 · fixed key"];
    const keyB = ["02c6047f…709ee5 · fixed key"];
    expect(cards(COMMON_DELAY)).toEqual([
      { availability: after, requirement: `${DELAY} AND ${SIGN_A}`, keys: keyA },
      { availability: after, requirement: `${DELAY} AND ${SIGN_B}`, keys: keyB },
    ]);
    expect(cards(DELAYED_A)).toEqual([
      { availability: after, requirement: `${DELAY} AND ${SIGN_A}`, keys: keyA },
      { availability: "Immediate", requirement: SIGN_B, keys: keyB },
    ]);
    expect(cards(DELAYED_A_REVERSED)).toEqual([
      { availability: "Immediate", requirement: SIGN_B, keys: keyB },
      { availability: after, requirement: `${DELAY} AND ${SIGN_A}`, keys: keyA },
    ]);
  });

  it("keeps a threshold inside another condition in parentheses", () => {
    const decoded = decodeDescriptor(
      `wsh(and_v(v:pk(${A}),thresh(1,pk(${B}),s:pk(02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9))))`,
    );
    expect(decoded.spendingPaths[0]).toContain(
      `${SIGN_A} AND (satisfy exactly 1 of these conditions; provide dissatisfaction witnesses for the others: ${SIGN_B}; `,
    );
  });
});

describe("the policy tree shows the depth of every condition (AUD-041-UI001)", () => {
  it("draws the common delay above both keys", () => {
    expect(decodeDescriptor(COMMON_DELAY).policyTree).toEqual([
      "wsh wrapper",
      "└─ AND (and_v)",
      "   ├─ relative lock: 144 = 144 blocks",
      "   └─ OR (or_i)",
      "      ├─ pk: 0279be66…f81798 · fixed key",
      "      └─ pk: 02c6047f…709ee5 · fixed key",
    ]);
  });

  it("draws the delay inside A's alternative only", () => {
    expect(decodeDescriptor(DELAYED_A).policyTree).toEqual([
      "wsh wrapper",
      "└─ OR (or_i)",
      "   ├─ AND (and_v)",
      "   │  ├─ relative lock: 144 = 144 blocks",
      "   │  └─ pk: 0279be66…f81798 · fixed key",
      "   └─ pk: 02c6047f…709ee5 · fixed key",
    ]);
  });
});
