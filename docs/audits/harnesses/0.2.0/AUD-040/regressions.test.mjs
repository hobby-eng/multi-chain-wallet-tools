import { it, expect } from "vitest";
import { parseCosignerKey } from "../../../packages/coin-protocols/src/coins/multisig-wallet.ts";
import { IntegerInput } from "../../../packages/crypto-core/src/validation.ts";
import { Slip39 } from "../../../packages/recovery-backup/src/slip39.ts";
import decodeQr from "qr/decode.js";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

// Public BIP32 test vector 1 from AUD-038. No private key material.
const key =
  "xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8";
const versions = { private: 0x0488ade4, public: 0x0488b21e };
it("checks a maximal valid cosigner step and rejects its successor before export", () => {
  for (const step of ["0", "2147483647"])
    expect(parseCosignerKey("[d34db33f/" + step + "]" + key, versions).origin.path).toBe(step);
  expect(() => parseCosignerKey("[d34db33f/2147483648]" + key, versions)).toThrow();
});
it("integer parser admits whole decimals and refuses fractions before rounding", () => {
  expect(IntegerInput.parse("2.0", "Account", 0, 10)).toBe(2);
  expect(() => IntegerInput.parse("1.0000000000000000001", "Account", 0, 10)).toThrow();
});
it("rejects conflicting quorums in either order and recovers each unmixed set", () => {
  const make = (base, seed) => {
    let calls = 0;
    const secret = Uint8Array.from({ length: 16 }, (_, i) => base + i);
    const groups = Slip39.create(secret, {
      groupThreshold: 1,
      groups: [0, 1].map(() => ({ memberThreshold: 2, memberCount: 3 })),
      randomBytes: (length) =>
        ++calls === 1
          ? Uint8Array.of(0x12, 0x34)
          : Uint8Array.from({ length }, (_, i) => (seed + i * 7 + calls * 13) & 255),
    });
    expect(Slip39.recover(groups.flatMap((g) => g.slice(0, 2)))).toEqual(secret);
    return groups;
  };
  const a = make(160, 64)[0].slice(0, 2),
    b = make(80, 144)[1].slice(0, 2);
  for (const input of [
    [...a, ...b],
    [...b, ...a],
  ])
    expect(() => Slip39.recover(input)).toThrow();
});
it("reads identical text from numeric and segmented PNGs, with just one 16-byte tail on the latter", () => {
  for (const id of ["numeric", "mixed"]) {
    const png = readFileSync("docs/audits/AUD-040-evidence/" + id + ".png");
    const n = png.readUInt32BE(16),
      raw = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
    const data = Uint8ClampedArray.from({ length: n * n * 4 }, (_, i) =>
      i % 4 === 3 ? 255 : raw[1 + Math.floor(i / 4) + Math.floor(i / (4 * n))],
    );
    const segments = [];
    const text = decodeQr(
      { width: n, height: n, data },
      {
        textDecoder: (b) => {
          segments.push(b.length);
          return new TextDecoder().decode(b);
        },
      },
    );
    expect(text).toBe("0".repeat(47) + "3");
    expect(segments).toEqual(id === "numeric" ? [] : [16]);
  }
});
