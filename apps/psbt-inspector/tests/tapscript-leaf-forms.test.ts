import { describe, expect, it } from "vitest";
import { bytesToHex } from "@ckd/core/crypto.js";
import { buildCustomMiniscriptPolicy } from "../src/custom-miniscript.js";
import { decodeDescriptor } from "../src/descriptor.js";
import { buildPolicy } from "../src/policy.js";

// BIP341's unspendable internal key H and the x-only generator.
const NUMS = "50929b74c1a04954b78b4b6035e97a5e078a5a0f28ec96d547bfee9ace803ac0";
const K = "79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
// The addresses are Bitcoin Core 32.1's deriveaddresses on regtest for tr(NUMS,pk(K)) and
// tr(NUMS,pkh(K)) (AUD-041 boundary run). The scriptPubKeys are those addresses' witness programs,
// the checksums BIP380's, and the pkh() leaf holds HASH160 of the x-only K, all three from an
// independent Python run of the BIPs' reference code.
const CORE = {
  pk: {
    leaf: `20${K}ac`,
    scriptPubKey: "512089b13f1de2d5bc700695813283363c8c3464dd9597994c072ca5e4df022c3947",
    address: "bcrt1p3xcn780z6k78qp54syegxd3u3s6xfhv4j7v5cpev5hjd7q3v89rs2pwhcg",
    descriptor: `tr(${NUMS},pk(${K}))#5k3qptkd`,
  },
  pkh: {
    leaf: "76a914f678d9b79045452c8c64e9309d0f0046056e26c588ac",
    scriptPubKey: "51201856a4ca0e36c0eaeeb7621361e043eb8ff0805ab9768922f0e200bb3db3978f",
    address: "bcrt1prpt2fjswxmqw4m4hvgfkrczraw8lpqz6h9mgjghsugqtk0dnj78seujszn",
    descriptor: `tr(${NUMS},pkh(${K}))#jfxx3df4`,
  },
} as const;
const FRAGMENTS = ["pk", "pkh"] as const;

describe("a Tapscript leaf gets the output Bitcoin Core derives for it (AUD-041-FUN003)", () => {
  it.each(FRAGMENTS)("builds the custom %s(K) leaf with Core's script and address", (fragment) => {
    const expected = CORE[fragment];
    const policy = buildCustomMiniscriptPolicy(`${fragment}(${K})`, "tapscript", "regtest");
    expect(bytesToHex(policy.script)).toBe(expected.leaf);
    expect(bytesToHex(policy.scriptPubKey)).toBe(expected.scriptPubKey);
    expect(policy.address).toBe(expected.address);
    expect(policy.descriptor).toBe(expected.descriptor);
  });

  it.each(FRAGMENTS)("builds %s(K) the same way through the policy builder", (fragment) => {
    const policy = buildPolicy({
      chain: "bitcoin",
      network: "regtest",
      required: 1,
      publicKeys: [],
      lockKind: "none",
      lockValue: 0,
      bitcoinWrapper: "p2tr",
      mode: "custom-miniscript",
      customMiniscript: `${fragment}(${K})`,
      customContext: "tapscript",
    });
    expect(policy.address).toBe(CORE[fragment].address);
    expect(policy.descriptor).toBe(CORE[fragment].descriptor);
  });

  it.each(FRAGMENTS)("decodes the built descriptor of %s(K) to the same output", (fragment) => {
    const expected = CORE[fragment];
    const decoded = decodeDescriptor(expected.descriptor, { network: "regtest" });
    const row = (label: string) =>
      decoded.compiledOutput?.rows.find((entry) => entry.label === label)?.value;
    expect(row("scriptPubKey")).toBe(expected.scriptPubKey);
    expect(row("Address")).toBe(expected.address);
  });

  it.each([
    // A compressed key has no place in Tapscript.
    [`pkh(02${K})`, /Invalid public key for the selected Miniscript context/u],
    // A point that is not on the curve.
    [`pkh(${"ff".repeat(32)})`, /public key/iu],
    // pk_h() alone leaves a key on the stack: not a complete expression.
    [`pk_h(${K})`, /type B/u],
    // One key twice, which Bitcoin Core's Miniscript refuses.
    [`and_v(v:pkh(${K}),pkh(${K}))`, /more than once/u],
    // No signature on its only path.
    ["older(144)", /no signature/u],
    // CHECKMULTISIG is disabled in Tapscript.
    [`multi(1,${K})`, /./u],
  ])("still refuses the invalid leaf %s before it builds an address", (leaf, reason) => {
    expect(() => buildCustomMiniscriptPolicy(leaf, "tapscript", "regtest")).toThrow(reason);
  });
});
