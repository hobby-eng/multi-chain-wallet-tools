// The size a JPEG, WebP, GIF or BMP image says it has, read from its header before the browser
// decodes it: createImageBitmap allocates the whole bitmap first, so an image that declares
// excessive dimensions must be refused while it is still compressed bytes (AUD-035-SEC004). PNG has
// its own, stricter admission (png-rules.ts).

/** The longest side of an image the QR import decodes, as the page documents it. */
export const MAX_IMAGE_DIMENSION = 4096;

/** Why an image was refused before decoding: its format, its header, or its declared size. */
export type ImageAdmissionCode = "image.format" | "image.header" | "image.too-large";

const IMAGE_ADMISSION_MESSAGES: Readonly<Record<ImageAdmissionCode, string>> = {
  "image.format": "Choose a PNG, JPEG, WebP, GIF or BMP image.",
  "image.header": "The QR image has no readable size in its header.",
  "image.too-large": `The QR image is larger than ${MAX_IMAGE_DIMENSION} pixels a side. Scale it down first.`,
};
export const IMAGE_FORMAT_REFUSED = IMAGE_ADMISSION_MESSAGES["image.format"];
export const IMAGE_HEADER_INVALID = IMAGE_ADMISSION_MESSAGES["image.header"];
export const IMAGE_TOO_LARGE = IMAGE_ADMISSION_MESSAGES["image.too-large"];

/** A refused image: a stable code, and its fixed message, which names no byte of the image. */
export class ImageAdmissionError extends Error {
  readonly code: ImageAdmissionCode;

  constructor(code: ImageAdmissionCode) {
    super(IMAGE_ADMISSION_MESSAGES[code]);
    this.name = "ImageAdmissionError";
    this.code = code;
  }
}

/** An image's declared width and height, in pixels. */
export interface ImageSize {
  readonly width: number;
  readonly height: number;
}

const JPEG_SOI = [0xff, 0xd8];
const GIF_SIGNATURES = ["GIF87a", "GIF89a"];
const BMP_SIGNATURE = "BM";
// Start-of-frame markers carry the size; C4 (DHT), C8 (JPG) and CC (DAC) share their range but do not.
const JPEG_NOT_FRAMES = new Set([0xc4, 0xc8, 0xcc]);
// Before its first frame a JPEG holds only these segments with a length: the application segments,
// a comment, the quantization, Huffman and arithmetic-conditioning tables and the restart
// interval. libjpeg, the browsers' decoder, passes over "FF 00" and stray bytes there and refuses
// most other markers, so a walk that took them as segments could find another frame than it does.
// A DNL, which libjpeg skips, is refused too: no encoder writes one before a frame.
const JPEG_SEGMENTS_BEFORE_FRAME = new Set([
  0xc4,
  0xcc,
  0xdb,
  0xdd,
  0xfe,
  ...Array.from({ length: 16 }, (_unused, index) => 0xe0 + index),
]);
const GIF_TRAILER = 0x3b;
const GIF_EXTENSION = 0x21;
const GIF_IMAGE = 0x2c;

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

/** Reads the declared size of a JPEG, WebP, GIF or BMP image without decoding it. */
export class ImageHeaderAdmission {
  readonly #bytes: Uint8Array;
  readonly #view: DataView;

  private constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  /**
   * The size `bytes` declares, refused with an ImageAdmissionError when the format is none of the
   * four ("image.format"), the header is cut short or malformed ("image.header"), or any side (or
   * a GIF frame's extent) exceeds MAX_IMAGE_DIMENSION ("image.too-large").
   */
  static admit(bytes: Uint8Array): ImageSize {
    const size = new ImageHeaderAdmission(bytes).#size();
    if (size.width === 0 || size.height === 0) throw new ImageAdmissionError("image.header");
    if (size.width > MAX_IMAGE_DIMENSION || size.height > MAX_IMAGE_DIMENSION)
      throw new ImageAdmissionError("image.too-large");
    return size;
  }

  #size(): ImageSize {
    const bytes = this.#bytes;
    if (bytes[0] === JPEG_SOI[0] && bytes[1] === JPEG_SOI[1]) return this.#jpeg();
    if (GIF_SIGNATURES.includes(ascii(bytes, 0, 6))) return this.#gif();
    if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return this.#webp();
    if (ascii(bytes, 0, 2) === BMP_SIGNATURE) return this.#bmp();
    throw new ImageAdmissionError("image.format");
  }

  #u8(at: number): number {
    if (at >= this.#bytes.length) throw new ImageAdmissionError("image.header");
    return this.#view.getUint8(at);
  }

  #u16(at: number, littleEndian: boolean): number {
    if (at + 2 > this.#bytes.length) throw new ImageAdmissionError("image.header");
    return this.#view.getUint16(at, littleEndian);
  }

  #u24le(at: number): number {
    return this.#u16(at, true) + this.#u8(at + 2) * 0x1_0000;
  }

  #u32le(at: number): number {
    if (at + 4 > this.#bytes.length) throw new ImageAdmissionError("image.header");
    return this.#view.getUint32(at, true);
  }

  #i32le(at: number): number {
    if (at + 4 > this.#bytes.length) throw new ImageAdmissionError("image.header");
    return this.#view.getInt32(at, true);
  }

  /**
   * Walks the marker segments to the first start-of-frame, as the browser's decoder reads them;
   * a scan, the end or any marker it would not read before a frame is refused.
   */
  #jpeg(): ImageSize {
    let at = 2;
    for (;;) {
      if (this.#u8(at) !== 0xff) throw new ImageAdmissionError("image.header");
      // Any number of fill bytes may stand before a marker.
      while (this.#u8(at) === 0xff) at += 1;
      const marker = this.#u8(at);
      at += 1;
      // Markers without a length: TEM and the restart markers.
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      const frame = marker >= 0xc0 && marker <= 0xcf && !JPEG_NOT_FRAMES.has(marker);
      // Any other marker, a scan or the end before a frame included, is refused.
      if (!frame && !JPEG_SEGMENTS_BEFORE_FRAME.has(marker))
        throw new ImageAdmissionError("image.header");
      const length = this.#u16(at, false);
      if (length < 2) throw new ImageAdmissionError("image.header");
      if (frame) return { height: this.#u16(at + 3, false), width: this.#u16(at + 5, false) };
      at += length;
    }
  }

  /** The logical screen and every frame's extent, which a decoder may draw beyond the screen. */
  #gif(): ImageSize {
    const screen = { width: this.#u16(6, true), height: this.#u16(8, true) };
    const flags = this.#u8(10);
    let at = 13 + ((flags & 0x80) === 0 ? 0 : 3 * 2 ** ((flags & 0x07) + 1));
    let width = screen.width;
    let height = screen.height;
    for (;;) {
      const block = this.#u8(at);
      if (block === GIF_TRAILER) break;
      if (block === GIF_EXTENSION) {
        at = this.#skipSubBlocks(at + 2);
        continue;
      }
      if (block !== GIF_IMAGE) throw new ImageAdmissionError("image.header");
      width = Math.max(width, this.#u16(at + 1, true) + this.#u16(at + 5, true));
      height = Math.max(height, this.#u16(at + 3, true) + this.#u16(at + 7, true));
      const local = this.#u8(at + 9);
      at += 10 + ((local & 0x80) === 0 ? 0 : 3 * 2 ** ((local & 0x07) + 1));
      // The LZW minimum code size, then the image data's sub-blocks.
      at = this.#skipSubBlocks(at + 1);
    }
    return { width, height };
  }

  #skipSubBlocks(start: number): number {
    let at = start;
    for (let size = this.#u8(at); size !== 0; size = this.#u8(at)) at += size + 1;
    return at + 1;
  }

  /** The simple lossy (VP8), lossless (VP8L) and extended (VP8X) forms. */
  #webp(): ImageSize {
    const chunk = ascii(this.#bytes, 12, 4);
    const data = 20;
    if (chunk === "VP8 ") {
      if (this.#u8(data + 3) !== 0x9d || this.#u8(data + 4) !== 0x01 || this.#u8(data + 5) !== 0x2a)
        throw new ImageAdmissionError("image.header");
      return {
        width: this.#u16(data + 6, true) & 0x3fff,
        height: this.#u16(data + 8, true) & 0x3fff,
      };
    }
    if (chunk === "VP8L") {
      if (this.#u8(data) !== 0x2f) throw new ImageAdmissionError("image.header");
      const bits = this.#u32le(data + 1);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X") return { width: this.#u24le(24) + 1, height: this.#u24le(27) + 1 };
    throw new ImageAdmissionError("image.header");
  }

  /** The OS/2 core header has 16-bit sides; the others 32-bit, with a negative height top-down. */
  #bmp(): ImageSize {
    const header = this.#u32le(14);
    if (header === 12) return { width: this.#u16(18, true), height: this.#u16(20, true) };
    if (header < 40) throw new ImageAdmissionError("image.header");
    const width = this.#i32le(18);
    const height = this.#i32le(22);
    if (width <= 0 || height === 0 || height === -0x8000_0000)
      throw new ImageAdmissionError("image.header");
    return { width, height: Math.abs(height) };
  }
}
