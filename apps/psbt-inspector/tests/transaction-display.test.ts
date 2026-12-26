import { describe, expect, it } from "vitest";
import { hexToBytes } from "@ckd/core/crypto.js";
import {
  describeOpReturn,
  describePreviousScriptSig,
  feeRateText,
} from "../src/transaction-display.js";

const P2PKH_SCRIPT_SIG =
  "47304402204fe4fc488c955f286c52c848ec7950b40ec476e1b434c6add686b474bdde09a902206222d291fd9da341408aa8a4720f5a6959997715a1ddf8187e75277b6bfcae7e012103c67d86944315838aea7ec80d390b5d09b91b62483370d4979da5ccf7a7df77a9";

describe.each(["bitcoin", "dash"] as const)("%s transaction display details", (chain) => {
  it("labels a standard previous P2PKH signature without treating it as the current PSBT signature", () => {
    const result = describePreviousScriptSig(P2PKH_SCRIPT_SIG, chain, "mainnet");
    expect(result.signature).toBe(
      "304402204fe4fc488c955f286c52c848ec7950b40ec476e1b434c6add686b474bdde09a902206222d291fd9da341408aa8a4720f5a6959997715a1ddf8187e75277b6bfcae7e01",
    );
    expect(result.signatureHash).toBe("SIGHASH_ALL");
    expect(result.publicKey).toBe(
      "03c67d86944315838aea7ec80d390b5d09b91b62483370d4979da5ccf7a7df77a9",
    );
    expect(result.raw).toBe(P2PKH_SCRIPT_SIG);
  });

  it("decodes a single-push OP_RETURN payload", () => {
    expect(describeOpReturn(hexToBytes("6a0400010203"), chain, "mainnet")).toEqual({
      payloadHex: "00010203",
      payloadSize: 4,
      pushCount: 1,
    });
  });

  it("concatenates multiple OP_RETURN pushes while preserving the push count", () => {
    expect(describeOpReturn(hexToBytes("6a020001020203"), chain, "mainnet")).toEqual({
      payloadHex: "00010203",
      payloadSize: 4,
      pushCount: 2,
    });
  });
});

describe("the payload of an OP_RETURN output with an empty push (AUD-046-UI005)", () => {
  const payload = (hex: string) => describeOpReturn(hexToBytes(hex), "bitcoin", "mainnet");

  it("counts OP_0 as the empty push it is", () => {
    const expected = { payloadHex: "4142", payloadSize: 2, pushCount: 2 };
    expect(payload("6a00024142")).toEqual(expected);
    expect(payload("6a4c00024142")).toEqual(expected);
    expect(payload("6a00")).toEqual({ payloadHex: "", payloadSize: 0, pushCount: 1 });
  });

  it("names no payload where another opcode follows", () => {
    for (const hex of ["6a024142ac", "6a5102" + "4142", "6a0000ac"])
      expect(payload(hex)).toBeNull();
  });
});

describe("the signature of a previous P2PKH input is named by its strict DER form (AUD-046-UI007)", () => {
  const KEY = P2PKH_SCRIPT_SIG.slice(-66);
  const push = (hex: string): string => (hex.length / 2).toString(16).padStart(2, "0") + hex;
  /** DER of an R and an S of the given lengths, each a positive minimal integer, and SIGHASH_ALL. */
  const der = (r: number, s: number): string => {
    const body = `02${push("11".repeat(r))}02${push("11".repeat(s))}`;
    return `30${push(body)}01`;
  };
  const read = (signature: string) =>
    describePreviousScriptSig(push(signature) + push(KEY), "bitcoin", "mainnet");

  it("names signatures of 9 to 73 bytes, their sighash byte included", () => {
    for (const [r, s, bytes] of [
      [1, 1, 9],
      [32, 33, 72],
      [33, 33, 73],
    ] as const) {
      const signature = der(r, s);
      expect(signature.length / 2).toBe(bytes);
      expect(read(signature)).toMatchObject({
        signature,
        signatureHash: "SIGHASH_ALL",
        publicKey: KEY,
      });
    }
  });

  it("keeps any other push raw", () => {
    const wrongTag = der(32, 32).replace(/^30(..)02/u, "30$103");
    for (const other of ["3000000000000001", der(33, 34), wrongTag]) {
      const result = read(other);
      expect(result).toMatchObject({ signature: null, signatureHash: null, publicKey: null });
      expect(result.pushes).toEqual([other, KEY]);
    }
  });
});

it("rounds a fee rate in integers, also past 2^53 (AUD-046-UI008)", () => {
  expect(feeRateText(85_000_000_000_000_001n, 85)).toBe("1000000000000000.01");
  expect(feeRateText(85_000_000_000_000_000n, 85)).toBe("1000000000000000.00");
  expect(feeRateText(3_000_000_000_000_000_001n, 300)).toBe("10000000000000000.00");
  expect(feeRateText(3_000_000_000_000_000_002n, 300)).toBe("10000000000000000.01");
  expect(feeRateText(301n, 226)).toBe("1.33");
  expect(feeRateText(0n, 85)).toBe("0.00");
});

it("does not enrich a non-OP_RETURN output", () => {
  expect(
    describeOpReturn(
      hexToBytes("76a914000000000000000000000000000000000000000088ac"),
      "bitcoin",
      "mainnet",
    ),
  ).toBeNull();
});

it("keeps malformed previous scriptSig data visible instead of failing inspection", () => {
  const result = describePreviousScriptSig("4c05aa", "bitcoin", "mainnet");
  expect(result.signature).toBeNull();
  expect(result.raw).toBe("4c05aa");
  expect(result.asm).toMatch(/^Unable to decode scriptSig:/u);
});

it("reads an OP_RETURN output above the 10,000 bytes that limit an executed script", () => {
  // 6a 4d 204e: OP_RETURN OP_PUSHDATA2 of 20,000 bytes. MAX_SCRIPT_SIZE binds the scripts a node
  // executes; an output script is read up to the transaction reader's limit.
  const script = hexToBytes("6a4d204e" + "ab".repeat(20_000));
  const details = describeOpReturn(script, "bitcoin", "mainnet");
  expect(details?.payloadSize).toBe(20_000);
  expect(details?.pushCount).toBe(1);
});
