import { HDKey } from "@scure/bip32";
import { bytesToHex } from "@ckd/core/crypto.js";
import { describe, expect, it } from "vitest";
import { decodeDescriptor, DescriptorDecoder, DescriptorError } from "../src/descriptor.js";
import { expression, treeLeaves } from "../src/descriptor-policy.js";

describe("descriptor policy admission and reusable ownership", () => {
  it("keeps the published BIP380 raw descriptor output on repeated interpretation", () => {
    const decoder = new DescriptorDecoder("raw(deadbeef)#89f8spxm");
    const first = decoder.decode();
    const second = decoder.decode();
    expect(first.checksum).toBe("valid · 89f8spxm");
    expect(first.compiledOutput?.rows).toContainEqual({ label: "scriptPubKey", value: "deadbeef" });
    expect(second).toEqual(first);
    expect(second.pathCards).not.toBe(first.pathCards);
    Object.defineProperty(first.pathCards[0], "availability", { value: "synthetic mutation" });
    expect(second.pathCards[0]?.availability).toBe("Not summarized; review the symbolic policy");
  });

  it.each([null, [], new Date(0), { unoffered: true }])(
    "refuses malformed options without falling back to a network: case %#",
    (options) => {
      expect(() => DescriptorDecoder.selection(options)).toThrow(
        expect.objectContaining({ code: "descriptor.options" }),
      );
    },
  );

  it("uses the shared network and integer admission before derivation", () => {
    expect(
      DescriptorDecoder.selection({
        chain: "bitcoin",
        network: "regtest",
        multipathChoice: "1",
        wildcardIndex: "7",
      }),
    ).toEqual({
      chain: "bitcoin",
      network: "regtest",
      multipathChoice: 1,
      wildcardIndex: 7,
    });
    expect(() => DescriptorDecoder.selection({ chain: "dash", network: "regtest" })).toThrow(
      expect.objectContaining({ code: "INVALID_NETWORK" }),
    );
    expect(() => DescriptorDecoder.selection({ multipathChoice: 2 })).toThrow();
    expect(() => DescriptorDecoder.selection({ wildcardIndex: 2147483648 })).toThrow();
  });

  it("refuses a SegWit descriptor on Dash with a reason that fits both editions (R63 L-3)", () => {
    const G = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
    expect(() => new DescriptorDecoder(`wpkh(${G})`, { chain: "dash" })).toThrow(
      expect.objectContaining({
        code: "descriptor.legacy",
        message:
          "Dash descriptors are limited to legacy pk(), pkh(), sh(), multi(), sortedmulti(), addr(), raw(), and supported legacy Script/Miniscript fragments. SegWit, Taproot, and MuSig2 are unavailable on Dash.",
      }),
    );
  });

  it("refuses oversized raw text before whitespace preprocessing", () => {
    expect(() => new DescriptorDecoder(" ".repeat(65537))).toThrow(
      expect.objectContaining({ code: "descriptor.input" }),
    );
    const failure = new DescriptorError("root");
    expect(failure.message).toBe("Unsupported top-level descriptor.");
  });

  it("bounds recursive expression and tree analysis with a coded refusal", () => {
    expect(() => expression(`${"wsh(".repeat(130)}1${")".repeat(130)}`)).toThrow(
      expect.objectContaining({ code: "descriptor.policy.depth" }),
    );
    let tree = "0";
    for (let depth = 0; depth < 130; depth += 1) tree = `{0,${tree}}`;
    expect(() => treeLeaves(tree)).toThrow(
      expect.objectContaining({ code: "descriptor.policy.depth" }),
    );
  });
});

describe("a braced Taproot tree shows every leaf and its keys (AUD-039-UI002)", () => {
  // Public account keys only, from the ranged examples of the other descriptor tests.
  const XPUB_A =
    "xpub6ERApfZwUNrhLCkDtcHTcxd75RbzS1ed54G1LkBUHQVHQKqhMkhgbmJbZRkrgZw4koxb5JaHWkY4ALHY2grBGRjaDMzQLcgJvLJuZZvRcEL";
  const XPUB_B =
    "xpub68NZiKmJWnxxS6aaHmn81bvJeTESw724CRDs6HbuccFQN9Ku14VQrADWgqbhhTHBaohPX4CjNLf9fq9MYo6oDaPPLPxSb7gwQN3ih19Zm4Y";
  const child = (xpub: string, ...path: number[]): string =>
    bytesToHex(
      path.reduce((node, index) => node.deriveChild(index), HDKey.fromExtendedKey(xpub)).publicKey!,
    );
  const value = (decoded: ReturnType<typeof decodeDescriptor>, label: string): string[] =>
    decoded.rows.filter((row) => row.label.endsWith(label)).map((row) => row.value);

  it("reads both branches of the two-leaf example", () => {
    const decoded = decodeDescriptor(
      `tr(${XPUB_A}/0/*,{multi_a(2,[deadbeef/87h/0h/0h]${XPUB_A}/0/*,[feedface/87h/0h/0h]${XPUB_A}/0/*),and_v(v:multi_a(2,[deadbeef]${XPUB_A}/1/*,[feedface]${XPUB_A}/1/*,[01020304]${XPUB_A}/0/*),older(4194339))})`,
    );
    expect(decoded.policyTree).toEqual([
      "tr",
      "└─ Taproot branch: either subtree",
      "   ├─ multi_a: 2-of-2 keys",
      "   └─ AND (and_v)",
      "      ├─ v:multi_a: 2-of-3 keys",
      "      └─ relative lock: 4194339 = 35 × 512 seconds = 17920 seconds (4:58:40)",
    ]);
    expect(value(decoded, "master fingerprint")).toEqual([
      "Not supplied",
      "deadbeef",
      "feedface",
      "deadbeef",
      "feedface",
      "01020304",
    ]);
    expect(value(decoded, "descriptor suffix")).toEqual([
      "/0/*",
      "/0/*",
      "/0/*",
      "/1/*",
      "/1/*",
      "/0/*",
    ]);
  });

  it("reads a nested tree at the selected index", () => {
    const decoded = decodeDescriptor(
      `tr(${XPUB_A}/0/*,{pk([deadbeef/86h/0h/0h]${XPUB_A}/2/*),{pk([feedface/86h/0h/0h]${XPUB_B}/0/*),pk([01020304]${XPUB_B}/1/*)}})`,
      { wildcardIndex: 3 },
    );
    expect(decoded.policyTree).toEqual([
      "tr",
      "└─ Taproot branch: either subtree",
      "   ├─ pk: deadbeef · xpub6ERA…ZvRcEL · /2/*",
      "   └─ Taproot branch: either subtree",
      "      ├─ pk: feedface · xpub68NZ…19Zm4Y · /0/*",
      "      └─ pk: 01020304 · xpub68NZ…19Zm4Y · /1/*",
    ]);
    expect(value(decoded, "master fingerprint")).toEqual([
      "Not supplied",
      "deadbeef",
      "feedface",
      "01020304",
    ]);
    expect(value(decoded, "derived public key")).toEqual([
      child(XPUB_A, 0, 3),
      child(XPUB_A, 2, 3),
      child(XPUB_B, 0, 3),
      child(XPUB_B, 1, 3),
    ]);
    expect(decoded.spendingPaths).toHaveLength(4);
  });

  it("refuses a branch without two children or deeper than consensus allows", () => {
    expect(() => expression(`tr(${XPUB_A}/0/*,{pk(${XPUB_B}/0/*)})`)).toThrow(
      "Taproot tree requires exactly two children per branch.",
    );
    const deep = `${"{pk(A),".repeat(129)}pk(B)${"}".repeat(129)}`;
    expect(() => expression(`tr(${XPUB_A}/0/*,${deep})`)).toThrow(
      "The descriptor expression exceeds the supported analysis depth.",
    );
  });
});
