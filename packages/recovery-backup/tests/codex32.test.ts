import { readFileSync } from "node:fs";
import { hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it, vi } from "vitest";
import { defined } from "@ckd/core/defined.js";
import { Codex32Identifier, createCodex32Shares, recoverCodex32Shares } from "../src/codex32.js";
import officialVectors from "./fixtures/bip93-vectors.json";

vi.mock("@ckd/recovery-codex32-wasm/recovery_codex32_wasm_bg.wasm", async () => ({
  default: readFileSync(
    new URL("../../recovery-codex32-wasm/generated/recovery_codex32_wasm_bg.wasm", import.meta.url),
  ),
}));

// Official BIP93 vector 1.
const VECTOR_ONE = "ms10testsxxxxxxxxxxxxxxxxxxxxxxxxxx4nzvca9cmczlw";

/** The code and text of the refusal of one typed record. */
function refusalOf(record: string): { code: unknown; message: string } {
  try {
    recoverCodex32Shares([record]);
  } catch (cause) {
    if (!(cause instanceof Error)) throw cause;
    return { code: "code" in cause ? cause.code : undefined, message: cause.message };
  }
  throw new Error("The record was admitted.");
}

describe("Codex32 BIP93 backup", () => {
  it("uses the same normalized identifier for admission and the official unsplit record", () => {
    expect(new Codex32Identifier("  LEET\n").value).toBe("leet");
    const seed = hexToBytes("ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100");
    expect(createCodex32Shares(seed, "  LEET\n", 0, 1).shares).toEqual([
      "ms10leetsllhdmn9m42vcsamx24zrxgs3qrl7ahwvhw4fnzrhve25gvezzyqqtum9pgv99ycma",
    ]);
  });

  it.each(["", "abc", "abcde", "b234", "i234", "o234", "1234", "a c2", "ä234"])(
    "refuses an invalid identifier %j before encoding",
    (input) => {
      const refusal =
        "Codex32 identifier must contain exactly four Bech32 characters; b, i, o, and 1 are not available.";
      expect(() => new Codex32Identifier(input)).toThrow(refusal);
      expect(() => createCodex32Shares(new Uint8Array(16), input, 0, 1)).toThrow(refusal);
    },
  );

  it("decodes every official unshared BIP93 vector, including alternate padding and long Codex32", () => {
    for (const vector of officialVectors.unshared) {
      for (const record of vector.records) {
        expect(Buffer.from(recoverCodex32Shares([record])).toString("hex")).toBe(vector.seed);
      }
    }
  });

  it("recovers every threshold subset from the official shared BIP93 vectors", () => {
    for (const vector of officialVectors.shared) {
      const combinations = <T>(items: readonly T[], count: number): T[][] =>
        count === 0
          ? [[]]
          : items.flatMap((item, index) =>
              combinations(items.slice(index + 1), count - 1).map((tail) => [item, ...tail]),
            );
      for (const shares of combinations(vector.shares, vector.threshold)) {
        expect(Buffer.from(recoverCodex32Shares(shares)).toString("hex")).toBe(vector.seed);
      }
    }
  });

  it("rejects every official invalid BIP93 record with a coded sentence that quotes none of it", () => {
    expect(officialVectors.invalid).toHaveLength(55);
    for (const record of officialVectors.invalid) {
      const refusal = refusalOf(record);
      expect(refusal.code).toMatch(/^backup\.codex32\./u);
      // rust-codex32's Debug forms quote the record, as in InvalidThreshold('f').
      expect(refusal.message).not.toMatch(/['"()]/u);
    }
  });

  it.each([
    {
      typed: "b",
      code: "invalid-character",
      text: "holds a character outside the Codex32 alphabet",
    },
    {
      typed: "é",
      code: "invalid-character",
      text: "holds a character outside the Codex32 alphabet",
    },
    { typed: "X", code: "mixed-case", text: "mixes upper and lower case" },
  ])(
    "refuses a typed $typed in a concealed record without repeating it",
    ({ typed, code, text }) => {
      // Official BIP93 vector 1 with its 17th character replaced.
      const record = `${VECTOR_ONE.slice(0, 16)}${typed}${VECTOR_ONE.slice(17)}`;
      expect(refusalOf(record)).toEqual({
        code: `backup.codex32.${code}`,
        message: `Codex32 decoding failed: a Codex32 record ${text}.`,
      });
    },
  );

  it("refuses an official invalid threshold character without repeating it", () => {
    expect(refusalOf("ms1fauxxxxxxxxxxxxxxxxxxxxxxxxxxxxxda3kr3s0s2swg")).toEqual({
      code: "backup.codex32.invalid-threshold",
      message:
        "Codex32 restoration failed: a Codex32 record names a threshold other than 0 or 2 to 9.",
    });
  });

  it("matches the official 256-bit unsplit vector", () => {
    const seed = hexToBytes("ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100");
    const backup = createCodex32Shares(seed, "leet", 0, 1);
    expect(backup.shares).toEqual([
      "ms10leetsllhdmn9m42vcsamx24zrxgs3qrl7ahwvhw4fnzrhve25gvezzyqqtum9pgv99ycma",
    ]);
    expect(recoverCodex32Shares(backup.shares)).toEqual(seed);
  });

  it("recovers official BIP93 vector two", () => {
    const shares = [
      "MS12NAMEA320ZYXWVUTSRQPNMLKJHGFEDCAXRPP870HKKQRM",
      "MS12NAMECACDEFGHJKLMNPQRSTUVWXYZ023FTR2GDZMPY6PN",
    ];
    expect(Buffer.from(recoverCodex32Shares(shares)).toString("hex")).toBe(
      "d1808e096b35b209ca12132b264662a5",
    );
  });

  it("restores from more shares than the threshold only when they are all of one set", () => {
    const [nameSet, cashSet] = officialVectors.shared;
    // BIP93 vector three gives five shares of one 3-of-n set: every share beyond three fits.
    const cash = defined(cashSet).shares;
    for (const shares of [cash, [...cash].reverse()])
      expect(Buffer.from(recoverCodex32Shares(shares)).toString("hex")).toBe(defined(cashSet).seed);
    // A further share of another set with the same identifier and threshold, in any position.
    for (const [set, threshold] of [
      [defined(nameSet), 2],
      [defined(cashSet), 3],
    ] as const) {
      const identifier = defined(set.shares[0]).slice(4, 8).toLowerCase();
      const used = set.shares.slice(0, threshold);
      const other = createCodex32Shares(new Uint8Array(16).fill(7), identifier, threshold, 9);
      const stranger = defined(
        other.shares.find((share) => !used.some((mine) => mine.toLowerCase()[8] === share[8])),
      );
      for (const shares of [
        [...used, stranger],
        [stranger, ...used],
        [defined(used[0]), stranger, ...used.slice(1)],
      ])
        expect(() => recoverCodex32Shares(shares)).toThrow(
          "Codex32 restoration failed: the shares do not all belong to one Codex32 set.",
        );
    }
  });

  it.each([16, 20, 24, 28, 32, 64])(
    "creates and restores %i-byte shared secrets in any share order",
    (length) => {
      const seed = Uint8Array.from({ length }, (_, index) => (index * 19 + 11) & 0xff);
      const backup = createCodex32Shares(seed, "seed", 3, 5);
      expect(backup.shares).toHaveLength(5);
      expect(
        recoverCodex32Shares([backup.shares[4]!, backup.shares[0]!, backup.shares[2]!]),
      ).toEqual(seed);
      expect(seed).toEqual(Uint8Array.from({ length }, (_, index) => (index * 19 + 11) & 0xff));
    },
  );

  it("rejects unsupported lengths, identifiers, thresholds, and counts", () => {
    expect(() => createCodex32Shares(new Uint8Array(15), "seed", 0, 1)).toThrow(
      /16, 20, 24, 28, 32, or 64/u,
    );
    expect(() => createCodex32Shares(new Uint8Array(16), "io1l", 0, 1)).toThrow(/identifier/u);
    expect(() => createCodex32Shares(new Uint8Array(16), "seed", 1, 1)).toThrow(/threshold/u);
    expect(() => createCodex32Shares(new Uint8Array(16), "seed", 3, 2)).toThrow(/count/u);
    expect(() => createCodex32Shares(new Uint8Array(16), "seed", 0, 2)).toThrow(/exactly one/u);
    expect(() => recoverCodex32Shares([])).toThrow(/at least one/u);
  });

  it("rejects bad checksums, repeated shares, mixed sets, and too few shares", () => {
    const seed = new Uint8Array(16).fill(9);
    const first = createCodex32Shares(seed, "seed", 3, 4);
    const second = createCodex32Shares(seed, "cash", 3, 4);
    expect(() => recoverCodex32Shares(first.shares.slice(0, 2))).toThrow(
      /3 distinct compatible shares are required; 2 were supplied/u,
    );
    expect(() =>
      recoverCodex32Shares([first.shares[0]!, first.shares[0]!, first.shares[1]!]),
    ).toThrow(/same Codex32 share index/u);
    expect(() =>
      recoverCodex32Shares([first.shares[0]!, first.shares[1]!, second.shares[2]!]),
    ).toThrow(/different identifiers/u);
    expect(
      recoverCodex32Shares([first.shares[0]!.toUpperCase(), first.shares[1]!, first.shares[2]!]),
    ).toEqual(seed);
    const damaged = `${first.shares[0]!.slice(0, -1)}${first.shares[0]!.endsWith("q") ? "p" : "q"}`;
    expect(() => recoverCodex32Shares([damaged, first.shares[1]!, first.shares[2]!])).toThrow(
      /invalid checksum/u,
    );
  });
});
