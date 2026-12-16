// Synthetic headers laid out from each format's specification: JPEG (ITU T.81 B.2.2), GIF89a
// (sections 18 and 20), WebP (RFC 9649 sections 2.5 to 2.7) and BMP (BITMAPINFOHEADER).
const be16 = (value: number): number[] => [value >> 8, value & 0xff];
const le16 = (value: number): number[] => [value & 0xff, value >> 8];
const le24 = (value: number): number[] => [value & 0xff, (value >> 8) & 0xff, value >> 16];
const le32 = (value: number): number[] => [...le16(value & 0xffff), ...le16(value >>> 16)];
export const text = (value: string): number[] => Array.from(value, (char) => char.charCodeAt(0));

export function jpeg(width: number, height: number): Uint8Array<ArrayBuffer> {
  // SOI, an APP0 segment to step over, SOF0 with one component, EOI.
  return Uint8Array.from([
    0xff,
    0xd8,
    0xff,
    0xe0,
    ...be16(4),
    0,
    0,
    0xff,
    0xff,
    0xc0,
    ...be16(11),
    8,
    ...be16(height),
    ...be16(width),
    1,
    1,
    0x11,
    0,
    0xff,
    0xd9,
  ]);
}

export function gif(
  width: number,
  height: number,
  frame = { width, height, left: 0, top: 0 },
): Uint8Array<ArrayBuffer> {
  return Uint8Array.from([
    ...text("GIF89a"),
    ...le16(width),
    ...le16(height),
    0,
    0,
    0,
    // A graphic control extension, then one frame with two bytes of image data.
    0x21,
    0xf9,
    4,
    0,
    0,
    0,
    0,
    0,
    0x2c,
    ...le16(frame.left),
    ...le16(frame.top),
    ...le16(frame.width),
    ...le16(frame.height),
    0,
    2,
    2,
    0x4c,
    0x01,
    0,
    0x3b,
  ]);
}

function riff(chunk: string, data: number[]): Uint8Array<ArrayBuffer> {
  return Uint8Array.from([
    ...text("RIFF"),
    ...le32(4 + 8 + data.length),
    ...text("WEBP"),
    ...text(chunk),
    ...le32(data.length),
    ...data,
  ]);
}

export const webp = {
  lossy: (width: number, height: number): Uint8Array<ArrayBuffer> =>
    riff("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(width), ...le16(height)]),
  lossless: (width: number, height: number): Uint8Array<ArrayBuffer> =>
    riff("VP8L", [0x2f, ...le32(((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14))]),
  extended: (width: number, height: number): Uint8Array<ArrayBuffer> =>
    riff("VP8X", [0, 0, 0, 0, ...le24(width - 1), ...le24(height - 1)]),
};

export function bmp(width: number, height: number): Uint8Array<ArrayBuffer> {
  return Uint8Array.from([
    ...text("BM"),
    ...le32(54),
    0,
    0,
    0,
    0,
    ...le32(54),
    ...le32(40),
    ...le32(width),
    ...le32(height >>> 0),
    ...le16(1),
    ...le16(24),
  ]);
}
