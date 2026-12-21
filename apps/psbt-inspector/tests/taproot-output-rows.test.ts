import { describe, expect, it } from "vitest";
import { decodeDescriptor } from "../src/descriptor.js";
import vectors from "./independent-audit/official-vectors.json";
import { BIP390_XPUBS } from "./psbt-fixtures.js";

// The x-only generator as a witness program: BIP350's published address for it.
const GX = "79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const GX_ADDRESS = "bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0";
// BIP380 checksums from an independent Python run of the BIP's reference code.
const RAWTR = `rawtr(${GX})#xsjqcczm`;
const RAW = `raw(5120${GX})#23683acn`;
const OUTPUT_ROWS = [
  "Compiled script",
  "scriptPubKey",
  "Output type",
  "Address",
  "Witness version",
  "Witness program",
  "Script size",
] as const;

type Decoded = ReturnType<typeof decodeDescriptor>;
const rows = (decoded: Decoded): Record<string, string | undefined> =>
  Object.fromEntries(
    OUTPUT_ROWS.map((label) => [
      label,
      decoded.compiledOutput?.rows.find((row) => row.label === label)?.value,
    ]),
  );
const row = (decoded: Decoded, label: string): string | undefined =>
  decoded.compiledOutput?.rows.find((entry) => entry.label === label)?.value;

describe("a Taproot output gets the classifier's rows like any other (AUD-041-UI007)", () => {
  it("gives rawtr(K) the size, version, program and script that raw(5120K) gets", () => {
    const expected = {
      "Compiled script": `5120${GX}`,
      scriptPubKey: `5120${GX}`,
      "Output type": "P2TR",
      Address: GX_ADDRESS,
      "Witness version": "1",
      "Witness program": GX,
      "Script size": "34 bytes",
    };
    const rawtr = decodeDescriptor(RAWTR);
    const raw = decodeDescriptor(RAW);
    expect(rows(rawtr)).toEqual(expected);
    expect(rows(raw)).toEqual(expected);
    expect(rawtr.compiledOutput?.asm).toBe(raw.compiledOutput?.asm);
    expect(row(rawtr, "Descriptor of this output")).toBe(RAWTR);
  });

  it.each([0, 1])("gives tr() of BIP341 wallet vector %i its published output", (index) => {
    const vector = vectors.bip341[index]!;
    const { internalPubkey, scriptTree } = vector.given;
    if (Array.isArray(scriptTree)) throw new Error("Vectors 0 and 1 hold at most one leaf.");
    // Vector 1's one leaf is <key> OP_CHECKSIG, the script of pk(key).
    const leaf = scriptTree === null ? "" : `,pk(${scriptTree.script.slice(2, -2)})`;
    const decoded = decodeDescriptor(`tr(${internalPubkey}${leaf})`);
    const program = vector.expected.scriptPubKey.slice(4);
    expect(rows(decoded)).toEqual({
      "Compiled script": vector.expected.scriptPubKey,
      scriptPubKey: vector.expected.scriptPubKey,
      "Output type": "P2TR",
      Address: vector.expected.bip350Address,
      "Witness version": "1",
      "Witness program": program,
      "Script size": "34 bytes",
    });
    expect(row(decoded, "Descriptor of this output")).toBe(
      index === 0
        ? `tr(${internalPubkey})#zd5eym6u`
        : `tr(${internalPubkey},pk(d85a959b0290bf19bb89ed43c916be835475d013da4b362117393e25a48229b8))#3w24npnx`,
    );
  });

  it("writes the output's descriptor with the x-only keys derived at the index shown", () => {
    const [A, B] = BIP390_XPUBS;
    const decoded = decodeDescriptor(`tr(${A}/0/*,pk(${B}/1/*))`, { wildcardIndex: 3 });
    // A/0/3 and B/1/3 from Scure BIP32, x-only; the checksum from BIP380's reference code.
    expect(row(decoded, "Descriptor of this output")).toBe(
      "tr(0388e3b11435eaf9acb5f61d7a9f4b7a0556056757d4a51cda7a0ac821d8b204,pk(ca816a6a4fd85577aa30f1ef5f46edf06946872c9d24bbb42f2eeec1465a43bd))#fntjypq2",
    );
  });
});
