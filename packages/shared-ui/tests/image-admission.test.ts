import { describe, expect, it } from "vitest";
import {
  IMAGE_FORMAT_REFUSED,
  IMAGE_HEADER_INVALID,
  IMAGE_TOO_LARGE,
  ImageAdmissionError,
  ImageHeaderAdmission,
  MAX_IMAGE_DIMENSION,
} from "../src/image-admission.js";

import { bmp, gif, jpeg, text, webp } from "./image-headers.js";

const FORMATS = { jpeg, gif, bmp, ...webp } as const;

/** The refusal of admitting `bytes`, or undefined when they were admitted. */
function refusal(bytes: Uint8Array): unknown {
  try {
    ImageHeaderAdmission.admit(bytes);
    return undefined;
  } catch (cause) {
    return cause;
  }
}

describe("ImageHeaderAdmission reads the declared size before any decoding (AUD-035-SEC004)", () => {
  it("refuses with a stable code and the one message of each code (CORE-23)", () => {
    const cases = [
      [Uint8Array.from(text("not an image at all")), "image.format", IMAGE_FORMAT_REFUSED],
      [Uint8Array.of(0xff, 0xd8, 0x00), "image.header", IMAGE_HEADER_INVALID],
      [jpeg(MAX_IMAGE_DIMENSION + 1, 1), "image.too-large", IMAGE_TOO_LARGE],
    ] as const;
    for (const [bytes, code, message] of cases) {
      const cause = refusal(bytes);
      expect(cause).toBeInstanceOf(ImageAdmissionError);
      expect(cause).toMatchObject({ name: "ImageAdmissionError", code, message });
    }
  });

  it.each(Object.entries(FORMATS))("admits %s up to the documented side", (_name, make) => {
    expect(ImageHeaderAdmission.admit(make(3, 2))).toEqual({ width: 3, height: 2 });
    expect(ImageHeaderAdmission.admit(make(MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION))).toEqual({
      width: MAX_IMAGE_DIMENSION,
      height: MAX_IMAGE_DIMENSION,
    });
  });

  it.each(Object.entries(FORMATS))("refuses %s one pixel over either side", (_name, make) => {
    expect(() => ImageHeaderAdmission.admit(make(MAX_IMAGE_DIMENSION + 1, 1))).toThrow(
      IMAGE_TOO_LARGE,
    );
    expect(() => ImageHeaderAdmission.admit(make(1, MAX_IMAGE_DIMENSION + 1))).toThrow(
      IMAGE_TOO_LARGE,
    );
  });

  it.each(Object.entries(FORMATS))("refuses %s cut short before its size", (_name, make) => {
    const whole = make(3, 2);
    for (const length of [2, 12, 20])
      if (length < whole.length - 4)
        expect(() => ImageHeaderAdmission.admit(whole.subarray(0, length))).toThrow(
          /no readable size|PNG, JPEG/u,
        );
  });

  it("refuses a GIF frame that reaches beyond the limit inside a small screen", () => {
    expect(() =>
      ImageHeaderAdmission.admit(gif(10, 10, { width: 10, height: 10, left: 4090, top: 0 })),
    ).toThrow(IMAGE_TOO_LARGE);
  });

  it("refuses a JPEG whose scan starts before any frame header", () => {
    expect(() => ImageHeaderAdmission.admit(Uint8Array.of(0xff, 0xd8, 0xff, 0xda, 0, 2))).toThrow(
      IMAGE_HEADER_INVALID,
    );
    expect(() => ImageHeaderAdmission.admit(Uint8Array.of(0xff, 0xd8, 0xff, 0xd9))).toThrow(
      IMAGE_HEADER_INVALID,
    );
  });

  it("refuses a stuffed zero before the frame, which the decoder passes over (AUD-035-SEC004)", () => {
    const sof = (side: number) => [
      0xff,
      0xc0,
      0,
      11,
      8,
      side >> 8,
      side & 0xff,
      side >> 8,
      side & 0xff,
      1,
      1,
      0x11,
      0,
    ];
    // libjpeg passes over FF 00 and its next bytes and reads the frame of 5000 a side; a walk that
    // took FF 00 as a segment with a length would land on the decoy of 16 a side, which sits inside
    // an APP15 segment that libjpeg skips.
    const real = sof(5000);
    const decoy = [0xff, 0xef, 0, 2 + 13, ...sof(16)];
    const jump = 2 + real.length + 4;
    const bytes = Uint8Array.from([
      0xff,
      0xd8,
      0xff,
      0x00,
      jump >> 8,
      jump & 0xff,
      ...real,
      ...decoy,
      0xff,
      0xd9,
    ]);
    // The old walk's jump, from the length field at 4, ends on the decoy's FF C0.
    expect(bytes[4 + jump]).toBe(0xff);
    expect(bytes[4 + jump + 1]).toBe(0xc0);
    expect(refusal(bytes)).toMatchObject({ code: "image.header" });
  });

  it.each([0x00, 0x02, 0x4f, 0xbf, 0xc8, 0xd8, 0xdc, 0xde, 0xdf, 0xf0, 0xfd])(
    "refuses the marker 0x%s before a frame, which the decoder refuses or no encoder writes there",
    (marker) => {
      const bytes = Uint8Array.from([0xff, 0xd8, 0xff, marker, 0, 2, ...jpeg(3, 2).slice(2)]);
      expect(refusal(bytes)).toMatchObject({ code: "image.header" });
    },
  );

  it.each([0xc4, 0xcc, 0xdb, 0xdd, 0xe0, 0xe1, 0xef, 0xfe])(
    "admits the segment 0x%s before the frame, as the decoder reads it",
    (marker) => {
      const bytes = Uint8Array.from([0xff, 0xd8, 0xff, marker, 0, 2, ...jpeg(3, 2).slice(2)]);
      expect(ImageHeaderAdmission.admit(bytes)).toEqual({ width: 3, height: 2 });
    },
  );

  it("refuses zero sides and a top-down BMP of the most negative height", () => {
    expect(() => ImageHeaderAdmission.admit(jpeg(0, 5))).toThrow(IMAGE_HEADER_INVALID);
    expect(() => ImageHeaderAdmission.admit(bmp(5, -0x8000_0000))).toThrow(IMAGE_HEADER_INVALID);
    expect(ImageHeaderAdmission.admit(bmp(5, -7))).toEqual({ width: 5, height: 7 });
  });

  it("refuses formats it cannot measure, whatever their label", () => {
    for (const bytes of [Uint8Array.of(), text("<svg"), [0, 0, 0, 0x1c, ...text("ftypavif")]])
      expect(() => ImageHeaderAdmission.admit(Uint8Array.from(bytes))).toThrow(
        IMAGE_FORMAT_REFUSED,
      );
  });
});
