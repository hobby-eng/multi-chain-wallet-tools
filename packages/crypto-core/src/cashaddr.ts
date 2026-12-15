// CashAddr, the address format of Bitcoin Cash (specification 1.0 of 2017-10-13,
// https://github.com/bitcoincashorg/bitcoincash.org/blob/master/spec/cashaddr.md): a prefix, a
// colon and the base32 payload of a version byte and a hash, closed by a 40-bit BCH checksum over
// GF(2^5) that also covers the prefix. The CashTokens CHIP (live since 2023-05-15) adds the
// token-aware types 2 (z…) and 3 (r…) over the same hashes.
import { bech32 } from "@scure/base";

const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
/** The checksum's generators, as the specification's PolyMod gives them. */
const GENERATORS = [0x98f2bc8e61n, 0x79b76d99e2n, 0xf33e5fb3c4n, 0xae2eabe2a8n, 0x1e4f43e470n];
const LOW_35_BITS = 0x07ffffffffn;

/** The type bits of a P2KH address (pay to a key hash), shifted into the version byte. */
export const CASHADDR_P2KH = 0;
/** The type bits of a P2SH address (pay to a script hash), shifted into the version byte. */
export const CASHADDR_P2SH = 8;
/** One of the two CashAddr types. */
export type CashAddrType = typeof CASHADDR_P2KH | typeof CASHADDR_P2SH;
/** The type bits of CashTokens' token-aware P2KH (type 2) and P2SH (type 3) addresses. */
const TOKEN_AWARE: ReadonlyMap<number, CashAddrType> = new Map([
  [0x10, CASHADDR_P2KH],
  [0x18, CASHADDR_P2SH],
]);

/** The specification's PolyMod over 5-bit values. */
function polymod(values: readonly number[]): bigint {
  let c = 1n;
  for (const value of values) {
    const top = c >> 35n;
    c = ((c & LOW_35_BITS) << 5n) ^ BigInt(value);
    GENERATORS.forEach((generator, bit) => {
      if (((top >> BigInt(bit)) & 1n) === 1n) c ^= generator;
    });
  }
  return c ^ 1n;
}

/**
 * The size bits of the version byte by hash length in bytes: 0 for 160 bits, 3 for 256 bits, the
 * two sizes Bitcoin Cash's outputs use (P2SH32 since May 2023).
 */
const SIZE_CODES: ReadonlyMap<number, number> = new Map([
  [20, 0],
  [32, 3],
]);
/** A 160-bit CashAddr's text length after the prefix: 34 hash words and 8 checksum words. */
const LENGTH_160 = 42;
/** A 256-bit CashAddr's text length after the prefix: 53 hash words and 8 checksum words. */
const LENGTH_256 = 61;

/**
 * The CashAddr of a 160-bit `hash` (a HASH160) or a 256-bit one (P2SH32's HASH256) under the
 * lowercase `prefix`, such as "bitcoincash"; the size bits of the version byte follow the hash
 * length, 0 for 160 bits and 3 for 256 bits. Any other length is refused.
 * @help format-cashaddr
 */
export function encodeCashAddr(prefix: string, type: CashAddrType, hash: Uint8Array): string {
  const sizeCode = SIZE_CODES.get(hash.length);
  if (sizeCode === undefined) throw new Error("A CashAddr hash here is of 160 or 256 bits.");
  const payload = bech32.toWords(Uint8Array.of(type | sizeCode, ...hash));
  const prefixValues = Array.from(prefix).map((character) => character.charCodeAt(0) & 0x1f);
  const checksum = polymod([...prefixValues, 0, ...payload, 0, 0, 0, 0, 0, 0, 0, 0]);
  const checksumValues = Array.from({ length: 8 }, (_, group) =>
    Number((checksum >> BigInt(5 * (7 - group))) & 0x1fn),
  );
  return `${prefix}:${[...payload, ...checksumValues].map((value) => CHARSET[value]).join("")}`;
}

/**
 * The type and hash of a CashAddr under `prefix`, written with or without the prefix, in one case,
 * whose hash is of one of the lengths `hashLengths` in bytes: 160 bits alone unless the caller
 * admits 256 (32). Null when it is not one, its checksum fails, or its version byte is another or
 * does not state its hash length. A token-aware address (CashTokens types 2 and 3) decodes to the
 * P2KH or P2SH type of its hash, with `tokenAware` set.
 */
export function decodeCashAddr(
  text: string,
  prefix: string,
  hashLengths: readonly number[] = [20],
): {
  readonly type: CashAddrType;
  readonly hash: Uint8Array;
  readonly tokenAware: boolean;
} | null {
  if (text !== text.toLowerCase() && text !== text.toUpperCase()) return null;
  const lower = text.toLowerCase();
  const body = lower.startsWith(`${prefix}:`) ? lower.slice(prefix.length + 1) : lower;
  if ((body.length !== LENGTH_160 && body.length !== LENGTH_256) || body.includes(":")) return null;
  const values = Array.from(body).map((character) => CHARSET.indexOf(character));
  if (values.some((value) => value < 0)) return null;
  const prefixValues = Array.from(prefix).map((character) => character.charCodeAt(0) & 0x1f);
  if (polymod([...prefixValues, 0, ...values]) !== 0n) return null;
  let bytes: Uint8Array;
  try {
    bytes = bech32.fromWords(values.slice(0, -8));
  } catch {
    return null;
  }
  const [version = -1, ...hash] = bytes;
  const sizeCode = SIZE_CODES.get(hash.length);
  if (!hashLengths.includes(hash.length) || sizeCode === undefined || (version & 7) !== sizeCode)
    return null;
  const kind = version & ~7;
  if (kind === CASHADDR_P2KH || kind === CASHADDR_P2SH)
    return { type: kind, hash: Uint8Array.from(hash), tokenAware: false };
  const type = TOKEN_AWARE.get(kind);
  return type === undefined ? null : { type, hash: Uint8Array.from(hash), tokenAware: true };
}
