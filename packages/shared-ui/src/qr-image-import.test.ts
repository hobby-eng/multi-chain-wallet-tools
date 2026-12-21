import { QrRaster } from "../../../test/support/qr-raster.js";
import {
  asciiBytes,
  segmentedQrModules,
  type QrSegment,
} from "../../../test/support/segmented-qr.js";
import { describe, expect, it } from "vitest";
import { decodeQrPixels } from "./qr-image-import.js";
import { QR_NOT_UTF8, qrText } from "./qr-text.js";

/** The Standard SeedQR of the public zero-entropy phrase: eleven times word 0, then word 3. */
const ZERO_DIGITS = `${"0000".repeat(11)}0003`;
const ZERO_ENTROPY = Array.from({ length: 16 }, () => 0);
const COUNTING_BYTES = Array.from({ length: 32 }, (_, index) => (index * 37) & 0xff);

function decodeSegments(segments: readonly QrSegment[]) {
  return decodeQrPixels(QrRaster.ofModules(segmentedQrModules(segments)));
}

describe("offline QR image decoder", () => {
  it("decodes a textual recovery share", () => {
    const payload = "academic acid acrobat romp romp boring voting";
    expect(decodeQrPixels(QrRaster.of(payload)).text).toBe(payload);
  });

  it("gives a text field only UTF-8 text, as MnemoCode's QR input does (AUD-014-API002)", () => {
    const text = decodeQrPixels(QrRaster.of("Grüße, 你好"));
    expect(text.utf8).toBe(true);
    expect(qrText(text)).toBe("Grüße, 你好");
    // 0xff is no UTF-8 byte: decoded leniently it would be U+FFFD, another text without a word.
    const bytes = decodeQrPixels(QrRaster.of([0x70, 0x61, 0xff, 0x73, 0x73]));
    expect(bytes.utf8).toBe(false);
    expect(bytes.text).toContain("\uFFFD");
    expect(() => qrText(bytes)).toThrow(QR_NOT_UTF8);
  });

  it("preserves CompactSeedQR bytes containing NUL and line-break values", () => {
    const payload = Array.from(
      Buffer.from("0e59dde276009317f1275f1389888078c99368d1e82489b5f629531fc5b6a56e", "hex"),
    );
    expect(Array.from(decodeQrPixels(QrRaster.of(payload)).binaryData ?? [])).toEqual(payload);
  });
});

describe("the segments of a QR payload (AUD-040-FUN001)", () => {
  it.each([
    ["one byte segment of 16 bytes", [{ bytes: ZERO_ENTROPY }], ZERO_ENTROPY],
    ["one byte segment of 32 bytes", [{ bytes: COUNTING_BYTES }], COUNTING_BYTES],
    [
      "48 digits in one byte segment",
      [{ bytes: asciiBytes(ZERO_DIGITS) }],
      asciiBytes(ZERO_DIGITS),
    ],
  ] as const)("gives the bytes of %s, which is the whole payload", (_, segments, bytes) => {
    const decoded = decodeSegments(segments);
    expect(Array.from(decoded.binaryData ?? [])).toEqual(bytes);
    expect(decoded.mixedSegments).toBe(false);
  });

  it.each([
    ["numeric 32 digits, then 16 digits in bytes", [32, "bytes"]],
    ["16 digits in bytes, then numeric 32 digits", [16, "digits"]],
    ["numeric 24 digits, then 24 digits in bytes", [24, "bytes"]],
  ] as const)("reads %s as the whole text and gives no bytes for a part", (_, [split, second]) => {
    const [head, tail] = [ZERO_DIGITS.slice(0, split), ZERO_DIGITS.slice(split)];
    const segments: QrSegment[] =
      second === "bytes"
        ? [{ digits: head }, { bytes: asciiBytes(tail) }]
        : [{ bytes: asciiBytes(head) }, { digits: tail }];
    const decoded = decodeSegments(segments);
    // Every scanner reads these 48 digits; the 16 or 24 bytes are only a part of them.
    expect(decoded.text).toBe(ZERO_DIGITS);
    expect(decoded.binaryData).toBeUndefined();
    expect(decoded.mixedSegments).toBe(true);
  });

  it("gives no bytes for two byte segments, which no single byte string is", () => {
    const decoded = decodeSegments([{ bytes: ZERO_ENTROPY.slice(0, 8) }, { bytes: [1, 2, 3] }]);
    expect(decoded.binaryData).toBeUndefined();
    expect(decoded.mixedSegments).toBe(true);
  });

  it("reads numeric digits alone as text without bytes", () => {
    const decoded = decodeSegments([{ digits: ZERO_DIGITS }]);
    expect(decoded).toEqual({ text: ZERO_DIGITS, utf8: true, mixedSegments: false });
  });

  it("gives a text field the whole text of a segmented code, as every scanner reads it", () => {
    const share = "academic acid acrobat romp romp boring voting";
    const decoded = decodeSegments([
      { bytes: asciiBytes(share.slice(0, 20)) },
      { bytes: asciiBytes(share.slice(20)) },
    ]);
    expect(qrText(decoded)).toBe(share);
  });
});
