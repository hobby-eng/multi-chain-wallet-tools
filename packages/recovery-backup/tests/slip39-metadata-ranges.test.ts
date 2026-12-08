import { describe, expect, it, vi } from "vitest";
import { sha256 } from "@noble/hashes/sha2.js";
import { Slip39 } from "../src/slip39.js";

// The checks of python-shamir-mnemonic 4c63da0a ("validate SLIP39 metadata ranges", "validate
// master secret length and CLI strength"), against this port. The metadata cases replace the
// Feistel rounds' PBKDF2 with a cheap deterministic function, as the reference's tests replace its
// round function, so that iteration exponent 15 stays fast; the vector tests run the real one.
vi.mock("@noble/hashes/pbkdf2.js", () => ({
  pbkdf2: (
    _hash: unknown,
    password: Uint8Array,
    salt: Uint8Array,
    { dkLen }: { dkLen: number },
  ): Uint8Array => {
    const digest = sha256(Uint8Array.of(...password, ...salt));
    return Uint8Array.from({ length: dkLen }, (_, index) => digest[index % digest.length]!);
  },
}));

const SECRET = new TextEncoder().encode("ABCDEFGHIJKLMNOP");
const ONE_SHARE = { groupThreshold: 1, groups: [{ memberThreshold: 1, memberCount: 1 }] };

/** Random bytes from a counter, so that a run is repeatable. */
function counterBytes(): (length: number) => Uint8Array {
  let counter = 0;
  return (length) => Uint8Array.from({ length }, () => (counter++ * 29 + 17) & 0xff);
}

/** A random source that a refusal must never reach: drawing from it fails the test. */
function untouchable(length: number): Uint8Array {
  throw new Error(`The refusal drew ${length} random bytes before refusing.`);
}

describe("SLIP-39 metadata ranges, as the reference checks them", () => {
  it.each([-1, 16, 32, 256, 1.5])(
    "refuses iteration exponent %s before it draws randomness or encrypts",
    (iterationExponent) => {
      expect(() =>
        Slip39.create(SECRET, { ...ONE_SHARE, iterationExponent, randomBytes: untouchable }),
      ).toThrow("Iteration exponent must be an integer from 0 to 15.");
    },
  );

  it.each([
    [0, false],
    [1, false],
    [15, false],
    [0, true],
    [1, true],
    [15, true],
  ])("writes iteration exponent %s, extendable %s, into a share it recovers", (exponent, ext) => {
    const [[mnemonic]] = Slip39.create(SECRET, {
      ...ONE_SHARE,
      extendable: ext,
      iterationExponent: exponent,
      randomBytes: counterBytes(),
    }) as [[string]];
    using share = Slip39.parse(mnemonic);
    expect(share.iterationExponent).toBe(exponent);
    expect(share.extendable).toBe(ext);
    expect(Slip39.recover([mnemonic])).toEqual(SECRET);
  });

  it.each([
    [[0xff, 0xff], 0x7fff],
    [[0x80, 0x00], 0],
    [[0x00, 0x01], 1],
  ])("keeps the identifier from random bytes %j within 15 bits: %s", (first, identifier) => {
    let calls = 0;
    const randomBytes = (length: number): Uint8Array =>
      calls++ === 0 ? Uint8Array.from(first) : counterBytes()(length);
    const [[mnemonic]] = Slip39.create(SECRET, {
      ...ONE_SHARE,
      iterationExponent: 0,
      randomBytes,
    }) as [[string]];
    using share = Slip39.parse(mnemonic);
    expect(share.identifier).toBe(identifier);
  });
});

describe("SLIP-39 master secret length, as the reference checks it", () => {
  it.each([
    ["15 bytes, under 128 bits", 15],
    ["17 bytes, not a multiple of 16 bits", 17],
    ["no bytes", 0],
  ])("refuses a master secret of %s before it draws randomness", (_name, length) => {
    expect(() =>
      Slip39.create(new Uint8Array(length).fill(7), { ...ONE_SHARE, randomBytes: untouchable }),
    ).toThrow("SLIP-39 master secret must contain at least 128 bits and an even number of bytes.");
  });

  it.each([16, 18, 32])("accepts %s bytes, a multiple of 16 bits from 128", (length) => {
    const secret = new Uint8Array(length).fill(7);
    const shares = Slip39.create(secret, {
      ...ONE_SHARE,
      iterationExponent: 0,
      randomBytes: counterBytes(),
    });
    expect(Slip39.recover(shares[0]!)).toEqual(secret);
  });
});
