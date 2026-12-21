// What the Inspector reads from a PSBT: its official and documented vectors, its fields by chain,
// MuSig2's BIP-373 fields, and the address forms of an output script.
import { describe, expect, it } from "vitest";
import { bytesToHex, hexToBytes, sha256 } from "@ckd/core/crypto.js";
import {
  describeScript,
  pairName,
  pairSummary,
  parsePsbt,
  parsedTransactionId,
  validateMusigPsbtFields,
} from "../src/psbt.js";
import { decodeScript } from "../src/script.js";
import { DASH_CORE_BIP67_VECTORS } from "./psbt-fixtures.js";

const BIP174_CREATOR =
  "70736274ff01009a020000000258e87a21b56daf0c23be8e7070456c336f7cbaa5c8757924f545887bb2abdd750000000000ffffffff838d0427d0ec650a68aa46bb0b098aea4422c071b2ca78352a077959d07cea1d0100000000ffffffff0270aaf00800000000160014d85c2b71d0060b09c9886aeb815e50991dda124d00e1f5050000000016001400aea9a2e5f0f876a588df5546e8742d1d87008f000000000000000000";
const WITNESS_PREVIOUS_TX_PSBT =
  "cHNidP8BAHUCAAAAAQZB8bKqHgj6j1e86DcczS5N9qCOeeHVqdHmTRgvmaSEAAAAAAD+////AtPf9QUAAAAAGXapFNDFmQPFusKGh2DpD9UhpGZap2UgiKwA4fUFAAAAABepFDVF5uM7gyxHBQ8k0+65PJwDlIvHh7MuEwAAAQB8AQAAAAABARERERERERERERERERERERERERERERERERERERERERERAQAAAAD/////AgDC6wsAAAAAGXapFNDFmQPFusKGh2DpD9UhpGZap2UgiKxy/vhOLAAAABepFDVF5uM7gyxHBQ8k0+65PJwDlIvHhwIBAQECAAAAAAAAAA==";
const NON_WITNESS_UTXO_PSBT =
  "cHNidP8BAHUCAAAAAQZB8bKqHgj6j1e86DcczS5N9qCOeeHVqdHmTRgvmaSEAAAAAAD+////AtPf9QUAAAAAGXapFNDFmQPFusKGh2DpD9UhpGZap2UgiKwA4fUFAAAAABepFDVF5uM7gyxHBQ8k0+65PJwDlIvHh7MuEwAAAQB1AQAAAAEREREREREREREREREREREREREREREREREREREREREREQEAAAAA/////wIAwusLAAAAABl2qRTQxZkDxbrChodg6Q/VIaRmWqdlIIiscv74TiwAAAAXqRQ1RebjO4MsRwUPJNPuuTycA5SLx4cAAAAAAAAA";
const DASH_CORE_DOCS_PSBT =
  "cHNidP8BAEICAAAAAXgRxzbShUlivVFKgoLyhk0RCCYLZKCYTl/tYRd+yGImAAAAAAD/////AQAAAAAAAAAABmoEAAECAwAAAAAAAAA=";

describe("Bitcoin regtest address rendering", () => {
  it("uses bcrt for witness addresses while retaining testnet Base58 versions", () => {
    expect(
      describeScript(
        hexToBytes("0014d85c2b71d0060b09c9886aeb815e50991dda124d"),
        "bitcoin",
        "regtest",
      ),
    ).toEqual({
      type: "P2WPKH",
      address: "bcrt1qmpwzkuwsqc9snjvgdt4czhjsnywa5yjdqpxskv",
      otherForm: null,
      witness: { version: 0, program: hexToBytes("d85c2b71d0060b09c9886aeb815e50991dda124d") },
      tokens: null,
    });
  });
});

describe("PSBT parsing", () => {
  it("names and explains BIP-373 MuSig2 PSBT fields", () => {
    const aggregate = Uint8Array.from(Buffer.from(DASH_CORE_BIP67_VECTORS[0].keys[0], "hex"));
    const participants = Uint8Array.from([...aggregate, ...aggregate]);
    expect(pairName("input", 0x1an)).toBe("MuSig2 participant public keys");
    expect(pairName("input", 0x1bn)).toBe("MuSig2 public nonce");
    expect(pairName("input", 0x1cn)).toBe("MuSig2 partial signature");
    expect(pairName("output", 0x08n)).toBe("MuSig2 participant public keys");
    expect(
      pairSummary("input", { type: 0x1an, keyData: aggregate, value: participants }),
    ).toContain("2 compressed participant");
    expect(() =>
      validateMusigPsbtFields(
        [{ type: 0x1an, keyData: aggregate.slice(1), value: participants }],
        "input",
      ),
    ).toThrow(/33-byte compressed/u);
    expect(() =>
      validateMusigPsbtFields(
        [{ type: 0x1bn, keyData: participants, value: new Uint8Array(65) }],
        "input",
      ),
    ).toThrow(/exactly 66 bytes/u);
    expect(() =>
      validateMusigPsbtFields(
        [{ type: 0x1cn, keyData: participants, value: new Uint8Array(31) }],
        "input",
      ),
    ).toThrow(/exactly 32 bytes/u);
  });

  it("decodes the BIP174 creator vector and its outputs", () => {
    const parsed = parsePsbt(BIP174_CREATOR, "bitcoin");
    expect(parsed.version).toBe(0);
    expect(parsed.inputs).toHaveLength(2);
    expect(parsed.outputs).toHaveLength(2);
    expect(parsed.outputValues).toEqual([149_990_000n, 100_000_000n]);
    expect(parsed.fee).toBeNull();
    expect(parsed.transaction?.raw).toHaveLength(154);
    expect(parsedTransactionId(parsed.transaction!)).toBe(
      "82efd652d7ab1197f01a5f4d9a30cb4c68bb79ab6fec58dfa1bf112291d1617b",
    );
    const output = parsed.transaction?.outputs[0];
    expect(output).toBeDefined();
    expect(describeScript(output!.script, "bitcoin", "mainnet")).toMatchObject({
      type: "P2WPKH",
      address: "bc1qmpwzkuwsqc9snjvgdt4czhjsnywa5yjdgwyw6k",
    });

    expect(
      decodeScript(bytesToHex(output!.script), "bitcoin", "mainnet", "script-pubkey").asm,
    ).toBe("OP_0 d85c2b71d0060b09c9886aeb815e50991dda124d");
  });

  it("reports the txid rather than the wtxid for a witness-serialized previous transaction", () => {
    const parsed = parsePsbt(WITNESS_PREVIOUS_TX_PSBT, "bitcoin");
    const previous = parsed.inputUtxos[0]?.previousTransaction;
    expect(previous?.hasWitness).toBe(true);
    expect(parsedTransactionId(previous!)).toBe(
      "84a4992f184de6d1a9d5e1798ea0f64d2ecd1c37e8bc578ffa081eaab2f14106",
    );
    // The double SHA-256 of the witness serialization is the wtxid, which the page does not show.
    expect(bytesToHex(sha256(sha256(previous!.raw)).reverse())).toBe(
      "cbfc00f18e0fb2e37b410b25b13e5c6c89cd602074d53e397d8b99f8b085314e",
    );
  });

  it.each(["bitcoin", "dash"] as const)(
    "retains a decoded non-witness UTXO for complete %s transaction display",
    (chain) => {
      const parsed = parsePsbt(NON_WITNESS_UTXO_PSBT, chain);
      expect(parsed.fee).toBe(301n);
      expect(parsed.inputUtxos).toHaveLength(1);
      expect(parsed.inputUtxos[0]?.binding).toBe("non-witness");
      const previous = parsed.inputUtxos[0]?.previousTransaction;
      expect(previous).not.toBeNull();
      expect(previous?.inputs).toHaveLength(1);
      expect(previous?.outputs.map(({ value }) => value)).toEqual([200_000_000n, 190_303_501_938n]);
      expect(parsedTransactionId(previous!)).toBe(
        "84a4992f184de6d1a9d5e1798ea0f64d2ecd1c37e8bc578ffa081eaab2f14106",
      );
      const descriptions = previous!.outputs.map(({ script }) =>
        describeScript(script, chain, "mainnet"),
      );
      expect(descriptions.map(({ type }) => type)).toEqual(["P2PKH", "P2SH"]);
      expect(descriptions[0]?.address).toMatch(chain === "bitcoin" ? /^1/u : /^X/u);
      expect(descriptions[1]?.address).toMatch(chain === "bitcoin" ? /^3/u : /^7/u);
    },
  );

  it("separates a BIP32 master fingerprint from its derivation path", () => {
    expect(
      pairSummary("input", {
        type: 0x06n,
        keyData: new Uint8Array(33),
        value: hexToBytes("b4a6ba67000000800000008004000080"),
      }),
    ).toBe("Master fingerprint b4a6ba67 · path m/0'/0'/4'");
  });

  it("rejects the same key twice in one map", () => {
    expect(() => parsePsbt("70736274ff010001000100010000", "bitcoin")).toThrow(
      /Duplicate PSBT key/u,
    );
  });

  it("decodes the Dash Core documentation PSBT with the Dash header layout", () => {
    const parsed = parsePsbt(DASH_CORE_DOCS_PSBT, "dash");
    expect(parsed.version).toBe(0);
    expect(parsed.transaction).toMatchObject({ version: 2, dashType: 0, lockTime: 0 });
    expect(parsed.inputs).toHaveLength(1);
    expect(parsed.outputs).toHaveLength(1);
  });

  it("marks witness, v2, Taproot, and MuSig2 fields unsupported for Dash", () => {
    expect(pairName("global", 0x04n, "dash")).toBe("Unknown / passthrough Dash field · type 0x04");
    expect(pairName("input", 0x01n, "dash")).toBe("Unknown / passthrough Dash field · type 0x01");
    expect(pairName("input", 0x05n, "dash")).toBe("Unknown / passthrough Dash field · type 0x05");
    expect(pairName("input", 0x1an, "dash")).toBe("Unknown / passthrough Dash field · type 0x1a");
    expect(pairName("output", 0x01n, "dash")).toBe("Unknown / passthrough Dash field · type 0x01");
    expect(pairName("output", 0x08n, "dash")).toBe("Unknown / passthrough Dash field · type 0x08");
  });

  it("rejects a non-empty scriptSig in a PSBT v0 unsigned transaction", () => {
    const invalid = BIP174_CREATOR.replace("01009a", "01009b").replace(
      "dd750000000000ffffffff",
      "dd75000000000151ffffffff",
    );
    expect(() => parsePsbt(invalid, "bitcoin")).toThrow(/empty scriptSig/u);
  });
});
