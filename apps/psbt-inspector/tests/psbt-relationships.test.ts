import { describe, expect, it } from "vitest";
import { keyAggregate } from "@scure/btc-signer/musig2.js";
import { bytesToHex, hexToBytes, secp256k1, sha256 } from "@ckd/core/crypto.js";
import { parsePsbt, validateMusigPsbtFields, type PsbtPair } from "../src/psbt.js";
import type { PsbtChain, PsbtVerificationCheck } from "../src/psbt-types.js";
import vectors from "./independent-audit/official-vectors.json";

const G = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const H = "02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5";
const J = bytesToHex(
  secp256k1.getPublicKey(
    Uint8Array.from({ length: 32 }, (_, index) => (index === 31 ? 3 : 0)),
    true,
  ),
);
const magic = Buffer.from("70736274ff", "hex");

function u32(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
}
function compact(value: number): Buffer {
  if (value < 0xfd) return Buffer.from([value]);
  if (value <= 0xffff) return Buffer.from([0xfd, value & 0xff, value >>> 8]);
  throw new Error("Test helper only supports uint16 CompactSize values.");
}
function keyValue(key: Buffer, value: Buffer): Buffer {
  return Buffer.concat([compact(key.length), key, compact(value.length), value]);
}
function field(type: number, value: Buffer, keyData = Buffer.alloc(0)): Buffer {
  const encodedType =
    type < 0xfd ? Buffer.from([type]) : Buffer.from([0xfd, type & 0xff, type >>> 8]);
  return keyValue(Buffer.concat([encodedType, keyData]), value);
}
function map(fields: readonly Buffer[]): Buffer {
  return Buffer.concat([...fields, Buffer.from([0])]);
}
const tx = Buffer.concat([
  u32(2),
  Buffer.from([1]),
  Buffer.alloc(32),
  u32(0),
  Buffer.from([0]),
  u32(0xffffffff),
  Buffer.from([1]),
  Buffer.from("8403000000000000", "hex"),
  Buffer.from([1, 0x51]),
  u32(0),
]);
function v0(inputFields: readonly Buffer[]): string {
  return Buffer.concat([magic, map([field(0, tx)]), map(inputFields), map([])]).toString("base64");
}
function v2(
  outputAmount: Buffer,
  inputFields: readonly Buffer[] = [],
  globalFields: readonly Buffer[] = [],
): string {
  return Buffer.concat([
    magic,
    map([
      field(0xfb, u32(2)),
      field(2, u32(2)),
      field(4, Buffer.from([1])),
      field(5, Buffer.from([1])),
      ...globalFields,
    ]),
    map([field(14, Buffer.alloc(32)), field(15, u32(0)), ...inputFields]),
    map([field(3, outputAmount), field(4, Buffer.from([0x51]))]),
  ]).toString("base64");
}
function participantPair(aggregate: string, participants: readonly string[]): PsbtPair {
  return { type: 0x1an, keyData: hexToBytes(aggregate), value: hexToBytes(participants.join("")) };
}

// These fixtures originated as the independent audit's p5 adversarial probe.
// They are permanent regressions now, with direct assertions instead of log-only observations.
describe("PSBT cross-field relationship regressions", () => {
  it("checks BIP327 KeyAgg while retaining valid repeated participant keys", () => {
    const participants = [G, H];
    const aggregate = bytesToHex(
      keyAggregate(participants.map(hexToBytes)).aggPublicKey.toBytes(true),
    );
    expect(() =>
      validateMusigPsbtFields([participantPair(aggregate, participants)], "input"),
    ).not.toThrow();
    expect(() => validateMusigPsbtFields([participantPair(G, participants)], "input")).toThrow(
      /does not match KeyAgg/u,
    );

    const repeated = [G, G];
    const repeatedAggregate = bytesToHex(
      keyAggregate(repeated.map(hexToBytes)).aggPublicKey.toBytes(true),
    );
    expect(() =>
      validateMusigPsbtFields([participantPair(repeatedAggregate, repeated)], "input"),
    ).not.toThrow();
  });

  it("rejects a MuSig2 nonce or partial signature linked to a foreign participant when its aggregate list is supplied", () => {
    const participants = [G, H];
    const aggregate = bytesToHex(
      keyAggregate(participants.map(hexToBytes)).aggPublicKey.toBytes(true),
    );
    const list = participantPair(aggregate, participants);
    const referenceKey = hexToBytes(`${J}${aggregate}`);
    const nonce: PsbtPair = { type: 0x1bn, keyData: referenceKey, value: hexToBytes(`${G}${H}`) };
    const partial: PsbtPair = {
      type: 0x1cn,
      keyData: referenceKey,
      value: Uint8Array.from({ length: 32 }, (_, index) => (index === 31 ? 1 : 0)),
    };
    expect(() => validateMusigPsbtFields([list, nonce], "input")).toThrow(/participant is absent/u);
    expect(() => validateMusigPsbtFields([list, partial], "input")).toThrow(
      /participant is absent/u,
    );
  });

  it("rejects key-origin paths deeper than the one-byte BIP32 depth field can represent", () => {
    expect(() =>
      parsePsbt(
        v0([
          field(6, Buffer.concat([Buffer.alloc(4), Buffer.alloc(4 * 256)]), Buffer.from(G, "hex")),
        ]),
        "bitcoin",
      ),
    ).toThrow(/255-level/u);
  });

  it("marks a control block whose internal key disagrees with PSBT_IN_TAP_INTERNAL_KEY", () => {
    const parsed = parsePsbt(
      v0([
        field(23, Buffer.from(G.slice(2), "hex")),
        field(
          21,
          Buffer.from([0x51, 0xc0]),
          Buffer.concat([Buffer.from([0xc0]), Buffer.from(H.slice(2), "hex")]),
        ),
      ]),
      "bitcoin",
    );
    expect(parsed.inputVerification.flat()).toContainEqual(
      expect.objectContaining({
        relationship: "Taproot control-block internal key",
        status: "failed",
      }),
    );
  });

  it("rejects a non-DER ECDSA partial signature", () => {
    expect(() =>
      parsePsbt(v0([field(2, Buffer.from([0xff]), Buffer.from(G, "hex"))]), "bitcoin"),
    ).toThrow(/strict-DER/u);
  });

  it("rejects individual and total amounts above Bitcoin MAX_MONEY", () => {
    expect(() => parsePsbt(v2(Buffer.from("0000000000000080", "hex")), "bitcoin")).toThrow(
      /MAX_MONEY/u,
    );
  });

  it("decodes outputs that exceed the supplied inputs and fails the fee check", () => {
    // The unsigned transaction pays 900 sat; the witness UTXO supplies 800 sat.
    const p2wpkh = Buffer.concat([Buffer.from([0, 20]), Buffer.alloc(20, 0x11)]);
    const utxo = Buffer.concat([Buffer.from("2003000000000000", "hex"), compact(22), p2wpkh]);
    const parsed = parsePsbt(v0([field(1, utxo)]), "bitcoin");
    expect(parsed.fee).toBe(-100n);
    expect(parsed.globalVerification).toContainEqual({
      relationship: "Supplied inputs cover the outputs",
      status: "failed",
      detail:
        "The outputs exceed the supplied input values by 100 sat, so this transaction cannot be valid as it stands.",
    });
    const covered = parsePsbt(
      v0([field(1, Buffer.concat([Buffer.from("8403000000000000", "hex"), compact(22), p2wpkh]))]),
      "bitcoin",
    );
    expect(covered.fee).toBe(0n);
    expect(covered.globalVerification[0]?.status).toBe("verified");
  });

  describe("an input total above MAX_MONEY fails the fee check (AUD-035-FUN002)", () => {
    const MAX_MONEY = 2_100_000_000_000_000n;
    const p2wpkh = Buffer.concat([Buffer.from([0, 20]), Buffer.alloc(20, 0x11)]);
    const amount = (value: bigint): Buffer => {
      const bytes = Buffer.alloc(8);
      bytes.writeBigUInt64LE(value);
      return bytes;
    };
    const witnessUtxo = (value: bigint): Buffer =>
      field(1, Buffer.concat([amount(value), compact(22), p2wpkh]));
    // An unsigned transaction with two inputs and one 900-sat output.
    const twoInputs = Buffer.concat([
      u32(2),
      Buffer.from([2]),
      ...[0, 1].flatMap((index) => [
        Buffer.alloc(32, index),
        u32(0),
        Buffer.from([0]),
        u32(0xffffffff),
      ]),
      Buffer.from([1]),
      amount(900n),
      Buffer.from([1, 0x51]),
      u32(0),
    ]);
    const psbt = (first: bigint, second: bigint): string =>
      Buffer.concat([
        magic,
        map([field(0, twoInputs)]),
        map([witnessUtxo(first)]),
        map([witnessUtxo(second)]),
        map([]),
      ]).toString("base64");

    it("fails two inputs that are each MAX_MONEY", () => {
      const parsed = parsePsbt(psbt(MAX_MONEY, MAX_MONEY), "bitcoin");
      expect(parsed.fee).toBe(2n * MAX_MONEY - 900n);
      expect(parsed.globalVerification[0]).toEqual({
        relationship: "Supplied inputs cover the outputs",
        status: "failed",
        detail: `The supplied input values total ${2n * MAX_MONEY} sat, more than Bitcoin's MAX_MONEY of ${MAX_MONEY}, so this transaction cannot be valid.`,
      });
    });

    it("fails a total one over MAX_MONEY and verifies one at it", () => {
      expect(parsePsbt(psbt(MAX_MONEY, 1n), "bitcoin").globalVerification[0]?.status).toBe(
        "failed",
      );
      expect(parsePsbt(psbt(MAX_MONEY - 1n, 1n), "bitcoin").globalVerification[0]?.status).toBe(
        "verified",
      );
    });

    it("still refuses a single input above MAX_MONEY", () => {
      expect(() => parsePsbt(psbt(MAX_MONEY + 1n, 0n), "bitcoin")).toThrow(/MAX_MONEY/u);
    });
  });

  describe("the amounts of a supplied previous transaction (AUD-046-FUN003)", () => {
    const SIBLING = "Other amounts of the previous transaction";
    const output = (value: bigint): Buffer => {
      const amount = Buffer.alloc(8);
      amount.writeBigUInt64LE(value);
      return Buffer.concat([amount, Buffer.from([1, 0x51])]);
    };
    const transaction = (txid: Uint8Array, values: readonly bigint[]): Buffer =>
      Buffer.concat([
        u32(2),
        Buffer.from([1]),
        txid,
        u32(0),
        Buffer.from([0]),
        u32(0xffffffff),
        compact(values.length),
        ...values.map(output),
        u32(0),
      ]);
    /** The checks of an input that spends output 0 of a transaction paying `values`. */
    const checks = (
      chain: PsbtChain,
      values: readonly bigint[],
    ): readonly PsbtVerificationCheck[] => {
      const previous = transaction(Buffer.alloc(32), values);
      const unsigned = transaction(sha256(sha256(previous)), [900n]);
      const psbt = Buffer.concat([
        magic,
        map([field(0, unsigned)]),
        map([field(0, previous)]),
        map([]),
      ]);
      return parsePsbt(psbt.toString("base64"), chain).inputVerification[0] ?? [];
    };

    it.each([
      ["bitcoin", 21_000_000n],
      ["dash", 21_000_000n],
      ["litecoin", 84_000_000n],
      ["dogecoin", 10_000_000_000n],
    ] as const)("fails an unspent output above %s's supply, not one at it", (chain, supply) => {
      const limit = supply * 100_000_000n;
      expect(checks(chain, [1000n, limit]).map(({ relationship }) => relationship)).not.toContain(
        SIBLING,
      );
      const failed = checks(chain, [1000n, limit, limit + 1n]).find(
        ({ relationship }) => relationship === SIBLING,
      );
      expect(failed?.status).toBe("failed");
      expect(failed?.detail).toMatch(/^Previous transaction output 2 holds more than /u);
      expect(() => checks(chain, [limit + 1n])).toThrow(/MAX_MONEY/u);
    });

    it("says that the framing check covers this transaction's amounts", () => {
      expect(checks("bitcoin", [1000n])[0]).toMatchObject({
        relationship: "PSBT framing and field schema",
        detail:
          "Canonical lengths, unique keys, known field encodings and the ranges of the amounts this transaction spends and pays passed.",
      });
    });
  });

  it("marks official structurally valid but mismatched BIP174 scripts as failed relationships", () => {
    for (const name of [
      "redeemScript with non-witness UTXO does not match the scriptPubKey",
      "redeemScript with witness UTXO does not match the scriptPubKey",
      "witnessScript with witness UTXO does not match the redeemScript",
    ]) {
      const fixture = vectors.psbt["0174"].find((row) => row.name === name);
      expect(fixture, name).toBeDefined();
      const parsed = parsePsbt(fixture!.base64, "bitcoin");
      expect(parsed.inputVerification.flat()).toContainEqual(
        expect.objectContaining({
          relationship: "Redeem/witness script commitments",
          status: "failed",
        }),
      );
    }
  });

  it("marks mixed BIP370 locktime units failed without rejecting a valid PSBT container", () => {
    const fixture = vectors.psbt["0370"].find((row) =>
      row.name.includes(
        "Input 1 has PSBT_IN_REQUIRED_HEIGHT_LOCKTIME of 10000, Input 2 has PSBT_IN_REQUIRED_TIME_LOCKTIME",
      ),
    );
    expect(fixture).toBeDefined();
    const parsed = parsePsbt(fixture!.base64, "bitcoin");
    expect(parsed.inputVerification.flat()).toContainEqual(
      expect.objectContaining({
        relationship: "PSBT v2 locktime requirements",
        status: "failed",
      }),
    );
  });

  it("preserves unknown transaction-modifiable flag bits and labels them not verified", () => {
    const parsed = parsePsbt(v2(Buffer.alloc(8), [], [field(6, Buffer.from([0xf8]))]), "bitcoin");
    expect(parsed.globalVerification).toContainEqual(
      expect.objectContaining({
        relationship: "PSBT transaction-modifiable flags",
        status: "not-verified",
      }),
    );
  });
});
