// QR codes written segment by segment, as libqrencode writes a mixed-mode code: the public
// encoders of uqr and qr write one segment for the whole payload. Public test data only.
import { _BYTES, _WORDS_PER_BLOCK, _rsCached, _tests } from "qr";

/** One segment of a QR payload: decimal digits in numeric mode, or bytes in byte mode. */
export type QrSegment = { readonly digits: string } | { readonly bytes: readonly number[] };

/** Mode indicators and the length fields of versions 1 to 9 (ISO/IEC 18004 Tables 2 and 3). */
const NUMERIC = { mode: 0b0001, lengthBits: 10 } as const;
const BYTE = { mode: 0b0100, lengthBits: 8 } as const;
/** Bits of a numeric group of one, two and three digits. */
const DIGIT_GROUP_BITS = [0, 4, 7, 10] as const;
/** The pad codewords that fill a symbol's data after its terminator. */
const PAD_CODEWORDS = [0xec, 0x11] as const;
/** Up to version 5, error correction L keeps one block, so codewords need no interleaving. */
const LAST_SINGLE_BLOCK_VERSION = 5;
const QUIET_ZONE = 4;

class BitStream {
  readonly bits: number[] = [];

  push(value: number, length: number): void {
    for (let bit = length - 1; bit >= 0; bit -= 1) this.bits.push((value >>> bit) & 1);
  }

  /** The codewords of `dataWords` bytes: these bits, the terminator, then the pad codewords. */
  codewords(dataWords: number): Uint8Array {
    const bits = [...this.bits];
    for (let zero = 0; zero < 4 && bits.length < dataWords * 8; zero += 1) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    const codewords = new Uint8Array(dataWords);
    for (let index = 0; index < dataWords; index += 1) {
      const byte = bits.slice(index * 8, index * 8 + 8);
      codewords[index] =
        byte.length === 0
          ? PAD_CODEWORDS[(index - bits.length / 8) % 2]!
          : byte.reduce((value, bit) => (value << 1) | bit, 0);
    }
    return codewords;
  }
}

/** The data bits of `segments`, each with its mode indicator and length. */
function segmentBits(segments: readonly QrSegment[]): BitStream {
  const stream = new BitStream();
  for (const segment of segments) {
    if ("digits" in segment) {
      stream.push(NUMERIC.mode, 4);
      stream.push(segment.digits.length, NUMERIC.lengthBits);
      for (let offset = 0; offset < segment.digits.length; offset += 3) {
        const group = segment.digits.slice(offset, offset + 3);
        stream.push(Number(group), DIGIT_GROUP_BITS[group.length]!);
      }
    } else {
      stream.push(BYTE.mode, 4);
      stream.push(segment.bytes.length, BYTE.lengthBits);
      for (const byte of segment.bytes) stream.push(byte, 8);
    }
  }
  return stream;
}

/**
 * The modules of the smallest QR code, at error correction L, that holds `segments` in their
 * order, with its quiet zone; true is dark. The symbol is drawn by qr's own symbol code, which the
 * package exports for its tests (pinned with the package, CORE-25).
 */
export function segmentedQrModules(segments: readonly QrSegment[]): boolean[][] {
  const stream = segmentBits(segments);
  for (let version = 1; version <= LAST_SINGLE_BLOCK_VERSION; version += 1) {
    const eccWords = _WORDS_PER_BLOCK.low[version - 1]!;
    const dataWords = _BYTES[version - 1]! - eccWords;
    if (stream.bits.length > dataWords * 8) continue;
    const data = stream.codewords(dataWords);
    const { gen, mul32 } = _rsCached(eccWords);
    const symbol = _tests.drawSymbol(
      version,
      "low",
      Uint8Array.of(...data, ..._tests.rsEcc(data, gen, mul32)),
    );
    const size = symbol.size + 2 * QUIET_ZONE;
    return Array.from({ length: size }, (_, row) =>
      Array.from({ length: size }, (_, column) => {
        const [x, y] = [column - QUIET_ZONE, row - QUIET_ZONE];
        const inside = x >= 0 && y >= 0 && x < symbol.size && y < symbol.size;
        return inside && _tests.matGet(symbol, x, y) === 1;
      }),
    );
  }
  throw new Error(`The segments need more than a version ${LAST_SINGLE_BLOCK_VERSION} QR code.`);
}

/** The bytes of ASCII `text`, such as the digits of a Standard SeedQR in byte mode. */
export function asciiBytes(text: string): number[] {
  return Array.from(text, (character) => character.charCodeAt(0));
}
