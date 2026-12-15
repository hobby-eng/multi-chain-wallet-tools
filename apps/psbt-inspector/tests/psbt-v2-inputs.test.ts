import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { inputOutpoints, parsePsbt } from "../src/psbt.js";
import { pairSummary } from "../src/psbt-presentation.js";
import { v2UnsignedTransaction } from "../src/psbt-v2-transaction.js";
import { parsedTransactionId } from "../src/transaction.js";

// Bitcoin Core's rpc_psbt.json (tests/upstream): valid[37] is BIP370's PSBT v2 with both
// required locks, valid[8] a v0 PSBT with two global xpubs. Expected values are Bitcoin Core
// 32.1's decodepsbt of the same PSBTs.
const { valid } = JSON.parse(
  readFileSync(new URL("./upstream/bitcoin-core-rpc-psbt.json", import.meta.url), "utf8"),
) as { valid: string[] };
const V2 = valid[37] ?? "";
const GLOBAL_XPUBS = valid[8] ?? "";
const PREVIOUS_TXID = "c85f81844094f9f0eec1e41f8d63e0a99e9f73dc725d7319871c9c4121d90a0b";

/**
 * valid[35], BIP370's PSBT v2 with a non-witness UTXO, with `change` applied to the bytes of one of
 * its input records: the record's key (01, type, value length) is found in the raw bytes.
 */
function alteredV2(type: number, change: (value: Uint8Array) => void): string {
  const bytes = Uint8Array.from(Buffer.from(valid[35] ?? "", "base64"));
  const length = type === 0x0e ? 32 : 4;
  const at = bytes.findIndex(
    (byte, index) => byte === 1 && bytes[index + 1] === type && bytes[index + 2] === length,
  );
  change(bytes.subarray(at + 3, at + 3 + length));
  return Buffer.from(bytes).toString("base64");
}

describe("a PSBT v2 shows each input's previous output as a v0 PSBT does", () => {
  it("reads the outpoint in display byte order with its sequence", () => {
    expect(inputOutpoints(parsePsbt(V2, "bitcoin"))).toEqual([
      { txid: PREVIOUS_TXID, vout: 0, sequence: 4294967294 },
    ]);
  });

  it("reads a v0 PSBT's outpoints from its unsigned transaction, as decodepsbt does", () => {
    expect(inputOutpoints(parsePsbt(GLOBAL_XPUBS, "bitcoin"))).toEqual([
      {
        txid: "7612ec6d382ddf730922f610da7a5dd5bf658633dcd31bfe99586cc22866fc9d",
        vout: 1,
        sequence: 4294967295,
      },
    ]);
  });

  it("interprets the v2 input records of the raw maps", () => {
    const [input] = parsePsbt(V2, "bitcoin").inputs;
    const summary = (type: bigint): string | null =>
      pairSummary(
        "input",
        input?.find((pair) => pair.type === type) ?? {
          type,
          keyData: new Uint8Array(),
          value: new Uint8Array(),
        },
        "bitcoin",
      );
    expect(summary(0x0en)).toBe(`Transaction ID ${PREVIOUS_TXID}`);
    expect(summary(0x0fn)).toBe("Output index 0");
    expect(summary(0x10n)).toBe("0xfffffffe (4294967294)");
    expect(summary(0x11n)).toBe("Unix time 1657048460");
    expect(summary(0x12n)).toBe("Block height 10000");
  });
});

describe("a global extended public key is shown in its Base58 form", () => {
  it("gives each xpub record its tpub, as decodepsbt does", () => {
    const xpubs = parsePsbt(GLOBAL_XPUBS, "bitcoin").global.filter(({ type }) => type === 0x01n);
    expect(xpubs.map((pair) => pairSummary("global", pair, "bitcoin"))).toEqual([
      "tpubDBkJeJo2X94Yq3RVz65DoUgyLUkaDrkfyrn2VcgyCRSKCRonvKvCF2FpYDGJWDkdRHBajXJGpc63GnumUt63ySvqCu2XaTRGVTKMYGuFk9H · Master fingerprint d90c6a4f · path m/174'/0'",
      "tpubDBkJeJo2X94YsvtBEU1eKoibEWiNv51nW5iHhs6VZp59jsE6nen8KZMFyGHuGbCvqjRqirgeMcfpVBkttpUUT6brm4duzSGoZeTbhqCNUu6 · Master fingerprint d90c6a4f · path m/174'/1'",
    ]);
  });
});

describe("a PSBT v2 input's non-witness UTXO is bound to its outpoint", () => {
  it("accepts valid[35] as it is", () => {
    expect(() => parsePsbt(valid[35] ?? "", "bitcoin")).not.toThrow();
  });

  it("refuses the transaction when the outpoint's txid names another one", () => {
    const psbt = alteredV2(0x0e, (txid) => {
      txid[0] = (txid[0] ?? 0) ^ 1;
    });
    expect(() => parsePsbt(psbt, "bitcoin")).toThrow(
      "Non-witness UTXO transaction ID does not match the referenced input.",
    );
  });

  it("refuses an output index the transaction does not have", () => {
    const psbt = alteredV2(0x0f, (index) => index.set([99, 0, 0, 0]));
    expect(() => parsePsbt(psbt, "bitcoin")).toThrow(
      "Referenced output is absent from the non-witness UTXO.",
    );
  });
});

describe("a PSBT v2 has the unsigned transaction BIP370 defines", () => {
  // Bitcoin Core 32.1: createrawtransaction of the same inputs, outputs, sequences and locktime,
  // then decoderawtransaction (txid, size).
  it("builds valid[37]'s, its locktime the inputs' required height", () => {
    const transaction = v2UnsignedTransaction(parsePsbt(V2, "bitcoin"));
    expect(transaction?.lockTime).toBe(10000);
    expect(transaction?.raw.length).toBe(113);
    expect(transaction === null ? null : parsedTransactionId(transaction)).toBe(
      "c326fb0262ffc35324928b4a9249d150fc7b057df9f3592d44152c50a08a793d",
    );
  });

  it("builds createpsbt's version 2 with its fallback locktime", () => {
    // createpsbt with psbt_version 2: two inputs, one output, locktime 840000, replaceable.
    const created =
      "cHNidP8BAgQCAAAAAQMEQNEMAAEEAQIBBQEBAfsEAgAAAAABDiCd/GYowmxYmf4b09wzhmW/1V162hD2Iglz3y04bewSdgEPBAEAAAABEAT9////AAEOIAsK2SFBnByHGXNdctxzn56p4GONH+TB7vD5lECEgV/IAQ8EAwAAAAEQBP3///8AAQMIgPD6AgAAAAABBBYAFMQw9kxHVtoxDb0aCFVy7ymZJicsAA==";
    const transaction = v2UnsignedTransaction(parsePsbt(created, "bitcoin"));
    expect(transaction?.lockTime).toBe(840000);
    expect(transaction?.raw.length).toBe(123);
    expect(transaction === null ? null : parsedTransactionId(transaction)).toBe(
      "586dbc559c59b74bff031b25c83b1ef52ad4cb42ed3326707f8f06f15d22843c",
    );
  });

  it("has none for a v0 PSBT, which carries its own", () => {
    expect(v2UnsignedTransaction(parsePsbt(GLOBAL_XPUBS, "bitcoin"))).toBeNull();
  });

  it("uses the final sequence and locktime 0 where the PSBT gives neither", () => {
    // valid[34]: no PSBT_IN_SEQUENCE, no fallback locktime; Bitcoin Core 32.1's
    // createrawtransaction of the same outpoint and outputs, then decoderawtransaction.
    const transaction = v2UnsignedTransaction(parsePsbt(valid[34] ?? "", "bitcoin"));
    expect(transaction?.lockTime).toBe(0);
    expect(transaction?.inputs[0]?.sequence).toBe(0xffffffff);
    expect(transaction === null ? null : parsedTransactionId(transaction)).toBe(
      "a788e535663f0ea63284364eeacd42aeea6abf4b8cc5c6acb8c4a870d2564275",
    );
  });

  it("has none when one input asks for a time lock and another for a height", () => {
    const lock = (type: bigint, value: number) => ({
      type,
      keyData: new Uint8Array(),
      value: Uint8Array.of(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, value >>> 24),
    });
    const parsed = {
      ...parsePsbt(V2, "bitcoin"),
      inputs: [[lock(0x11n, 1_700_000_000)], [lock(0x12n, 840_000)]],
    } as unknown as Parameters<typeof v2UnsignedTransaction>[0];
    expect(v2UnsignedTransaction(parsed)).toBeNull();
  });
});

/** A PSBT of `maps` (global first), each a list of [key, value] in hex (BIP174 serialization). */
function serializedPsbt(maps: readonly (readonly (readonly [string, string])[])[]): string {
  const compact = (length: number) =>
    length < 0xfd
      ? length.toString(16).padStart(2, "0")
      : length <= 0xffff
        ? `fd${(length & 0xff).toString(16).padStart(2, "0")}${(length >>> 8).toString(16).padStart(2, "0")}`
        : `fe${[0, 8, 16, 24].map((shift) => ((length >>> shift) & 0xff).toString(16).padStart(2, "0")).join("")}`;
  const hex = `70736274ff${maps
    .map(
      (map) =>
        `${map.map(([key, value]) => `${compact(key.length / 2)}${key}${compact(value.length / 2)}${value}`).join("")}00`,
    )
    .join("")}`;
  return Buffer.from(hex, "hex").toString("base64");
}

describe("a PSBT v2 output script is bounded as a transaction's is", () => {
  const psbt = (scriptBytes: number) =>
    serializedPsbt([
      [
        ["02", "02000000"],
        ["04", "01"],
        ["05", "01"],
        ["fb", "02000000"],
      ],
      [
        ["0e", "11".repeat(32)],
        ["0f", "00000000"],
      ],
      [
        ["03", "0000000000000000"],
        ["04", `6a${"00".repeat(scriptBytes - 1)}`],
      ],
    ]);
  it("reads 100,000 bytes and refuses 100,001", () => {
    expect(() => parsePsbt(psbt(100_000), "bitcoin")).not.toThrow();
    expect(() => parsePsbt(psbt(100_001), "bitcoin")).toThrow(
      "PSBT v2 output script is unreasonably large.",
    );
  });
});
