import { describe, expect, it } from "vitest";
import vectors from "./slip39-official-vectors.json";
import { recoverSlip39Shares, createSlip39Shares, parseSlip39Share } from "../src/slip39.js";

describe("SLIP-39", () => {
  it("matches every official Trezor recovery vector", () => {
    for (const [description, mnemonics, secretHex] of vectors as [
      string,
      string[],
      string,
      string,
    ][]) {
      if (secretHex.length === 0) {
        expect(() => recoverSlip39Shares(mnemonics, "TREZOR"), description).toThrow();
      } else {
        expect(
          Buffer.from(recoverSlip39Shares(mnemonics, "TREZOR")).toString("hex"),
          description,
        ).toBe(secretHex);
      }
    }
  });

  it("creates recoverable extendable and original shares with deterministic entropy", () => {
    for (const extendable of [false, true]) {
      let counter = 0;
      const randomBytes = (length: number): Uint8Array =>
        Uint8Array.from({ length }, () => (counter++ * 29 + 17) & 0xff);
      const secret = Uint8Array.from({ length: 16 }, (_, index) => index * 7 + 3);
      const groups = createSlip39Shares(secret, {
        groupThreshold: 2,
        groups: [
          { memberThreshold: 2, memberCount: 3 },
          { memberThreshold: 1, memberCount: 1 },
          { memberThreshold: 2, memberCount: 2 },
        ],
        passphrase: "correct horse",
        extendable,
        iterationExponent: 0,
        randomBytes,
      });
      const selected = [groups[0]![0]!, groups[0]![2]!, groups[1]![0]!];
      expect(recoverSlip39Shares(selected, "correct horse")).toEqual(secret);
      using parsed = parseSlip39Share(selected[0]!);
      expect(parsed.extendable).toBe(extendable);
    }
  });

  it("rejects a random-byte source that returns the wrong length", () => {
    expect(() =>
      createSlip39Shares(new Uint8Array(16), {
        groupThreshold: 1,
        groups: [{ memberThreshold: 1, memberCount: 1 }],
        randomBytes: () => new Uint8Array(0),
      }),
    ).toThrow(/expected 2/u);
  });

  it("round-trips every BIP39 entropy size in current and legacy formats", () => {
    for (const length of [16, 20, 24, 28, 32]) {
      for (const extendable of [false, true]) {
        let counter = length;
        const secret = Uint8Array.from({ length }, (_, index) => (index * 11 + length) & 0xff);
        const original = secret.slice();
        const groups = createSlip39Shares(secret, {
          groupThreshold: 1,
          groups: [{ memberThreshold: 2, memberCount: 3 }],
          passphrase: "ASCII symbols !@#$%^&*()",
          extendable,
          iterationExponent: 0,
          randomBytes: (size) => Uint8Array.from({ length: size }, () => ++counter & 0xff),
        });
        expect(
          recoverSlip39Shares([groups[0]![2]!, groups[0]![0]!], "ASCII symbols !@#$%^&*()"),
        ).toEqual(original);
        expect(secret).toEqual(original);
      }
    }
  });

  it("accepts normalized casing and distinguishes a wrong passphrase without false validation", () => {
    let counter = 0;
    const secret = new Uint8Array(16).fill(23);
    const groups = createSlip39Shares(secret, {
      groupThreshold: 1,
      groups: [{ memberThreshold: 1, memberCount: 1 }],
      passphrase: "Correct",
      iterationExponent: 0,
      randomBytes: (length) => Uint8Array.from({ length }, () => ++counter & 0xff),
    });
    const share = groups[0]![0]!;
    expect(recoverSlip39Shares([share.toUpperCase()], "Correct")).toEqual(secret);
    expect(recoverSlip39Shares([share], "Wrong")).not.toEqual(secret);
  });

  it("rejects mixed sets, duplicate insufficiency, invalid passphrases, and modified words", () => {
    let counter = 0;
    const randomBytes = (length: number): Uint8Array =>
      Uint8Array.from({ length }, () => ++counter & 0xff);
    const options = {
      groupThreshold: 1,
      groups: [{ memberThreshold: 2, memberCount: 3 }],
      iterationExponent: 0,
      randomBytes,
    } as const;
    const first = createSlip39Shares(new Uint8Array(16).fill(1), options)[0]!;
    const second = createSlip39Shares(new Uint8Array(16).fill(2), options)[0]!;
    expect(() => recoverSlip39Shares([first[0]!])).toThrow(/complete/u);
    expect(() => recoverSlip39Shares([first[0]!, second[1]!])).toThrow(/different sets/u);
    expect(() => recoverSlip39Shares([first[0]!, first[0]!])).toThrow(/complete/u);
    expect(recoverSlip39Shares([first[0]!, first[0]!, first[1]!])).toEqual(
      new Uint8Array(16).fill(1),
    );
    const words = first[0]!.split(" ");
    words[words.length - 1] = words.at(-1) === "zero" ? "yoga" : "zero";
    expect(() => parseSlip39Share(words.join(" "))).toThrow(/checksum/u);
    expect(() =>
      createSlip39Shares(new Uint8Array(16), { ...options, passphrase: "кириллица" }),
    ).toThrow(/ASCII/u);
  });

  // AUD-036-FUN004: two sets made from the same randomness share their identifier and parameters.
  it("refuses two different shares with one member index instead of choosing one", () => {
    const options = (seed: number) => {
      let counter = seed;
      return {
        groupThreshold: 1,
        groups: [{ memberThreshold: 2, memberCount: 3 }],
        iterationExponent: 0,
        randomBytes: (length: number): Uint8Array =>
          Uint8Array.from({ length }, () => ++counter & 0xff),
      } as const;
    };
    const one = createSlip39Shares(new Uint8Array(16).fill(1), options(0))[0]!;
    const other = createSlip39Shares(new Uint8Array(16).fill(2), options(0))[0]!;
    expect(parseSlip39Share(one[0]!).identifier).toBe(parseSlip39Share(other[0]!).identifier);
    expect(() => recoverSlip39Shares([one[0]!, other[0]!, one[1]!])).toThrow(/same member index/u);
    expect(() => recoverSlip39Shares([other[0]!, one[0]!, one[1]!])).toThrow(/same member index/u);
    expect(recoverSlip39Shares([one[0]!, one[1]!])).toEqual(new Uint8Array(16).fill(1));
  });

  // AUD-038-FUN003: two sets made with one identifier and the same parameters cannot be told apart
  // by their metadata; a surplus share or group that the recovered polynomial misses is refused.
  describe("refuses surplus shares of another set with the same identifier", () => {
    const setOf = (secretByte: number, seed: number, groupThreshold: number) => {
      let calls = 0;
      return createSlip39Shares(new Uint8Array(16).fill(secretByte), {
        groupThreshold,
        groups: [
          { memberThreshold: 2, memberCount: 3 },
          { memberThreshold: 2, memberCount: 3 },
          { memberThreshold: 2, memberCount: 3 },
        ],
        iterationExponent: 0,
        // The first draw is the identifier, the same for both sets; later draws differ by seed.
        randomBytes: (length) => {
          calls += 1;
          if (calls === 1) return Uint8Array.of(0x12, 0x34);
          return Uint8Array.from({ length }, (_, index) => (seed + index * 7 + calls * 13) & 0xff);
        },
      });
    };
    const refused = (shares: string[]) => {
      expect(() => recoverSlip39Shares(shares)).toThrow(/different sets|digest/u);
      expect(() => recoverSlip39Shares([...shares].reverse())).toThrow(/different sets|digest/u);
    };

    it("refuses complete groups of two 1-of-3 sets in either order", () => {
      const a = setOf(0xa0, 0x40, 1);
      const b = setOf(0x50, 0x90, 1);
      expect(parseSlip39Share(a[0]![0]!).identifier).toBe(parseSlip39Share(b[1]![0]!).identifier);
      refused([a[0]![0]!, a[0]![1]!, b[1]![0]!, b[1]![1]!]);
      expect(recoverSlip39Shares([a[0]![0]!, a[0]![1]!])).toEqual(new Uint8Array(16).fill(0xa0));
    });

    it("refuses a third complete group of another 2-of-3 set", () => {
      const a = setOf(0xa0, 0x40, 2);
      const b = setOf(0x50, 0x90, 2);
      refused([...a[0]!.slice(0, 2), ...a[1]!.slice(0, 2), ...b[2]!.slice(0, 2)]);
    });

    it("refuses a surplus member of another set in one group", () => {
      const a = setOf(0xa0, 0x40, 1);
      const b = setOf(0x50, 0x90, 1);
      refused([a[0]![0]!, a[0]![1]!, b[0]![2]!]);
    });

    it("still recovers every share of one set, surplus groups and members included", () => {
      const a = setOf(0xa0, 0x40, 2);
      expect(recoverSlip39Shares(a.flat())).toEqual(new Uint8Array(16).fill(0xa0));
      expect(recoverSlip39Shares(a.flat().reverse())).toEqual(new Uint8Array(16).fill(0xa0));
    });
  });
});
