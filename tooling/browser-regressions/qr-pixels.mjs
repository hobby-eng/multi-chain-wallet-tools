import assert from "node:assert/strict";
import upngModule from "@pdf-lib/upng";

// Pixels of QR codes for the browser cases: of a saved PNG, decoded in Node, and of a QR image a
// result shows (packages/shared-ui/src/qr-image-view.ts), read from its canvas. Both decode with
// qr/decode.js, the decoder of the page's QR image import.

/** The RGBA pixels of a PNG file. */
export function pngPixels(bytes) {
  const upng = upngModule.default ?? upngModule;
  const image = upng.decode(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
  return { width: image.width, height: image.height, data: new Uint8Array(upng.toRGBA8(image)[0]) };
}

/**
 * "concealed" or "shown": the QR image `frame`'s class and whether the page renders its canvas,
 * which must agree. A concealed code is not rendered at all, so a right-click on it offers no
 * "Save image" and a screenshot holds nothing of it.
 */
export async function qrImageState(frame) {
  const [concealed, visibility] = await frame.evaluate((element) => [
    element.classList.contains("concealed"),
    getComputedStyle(element.querySelector("canvas")).visibility,
  ]);
  assert.equal(
    visibility === "hidden",
    concealed,
    `visibility ${visibility} of a concealed=${concealed}`,
  );
  return concealed ? "concealed" : "shown";
}

/** The pixels on the QR image `frame`'s canvas, once drawn, rendered or not. */
export async function qrImagePixels(frame) {
  const canvas = frame.locator("canvas");
  const handle = await canvas.elementHandle();
  await canvas.page().waitForFunction((element) => element.width > 0, handle);
  const { width, height, base64 } = await handle.evaluate((element) => {
    const image = element.getContext("2d").getImageData(0, 0, element.width, element.height);
    let binary = "";
    for (let offset = 0; offset < image.data.length; offset += 0x8000)
      binary += String.fromCharCode(...image.data.subarray(offset, offset + 0x8000));
    return { width: image.width, height: image.height, base64: btoa(binary) };
  });
  return { width, height, data: new Uint8Array(Buffer.from(base64, "base64")) };
}

/** Whether `actual` and `expected` are the same picture, pixel for pixel. */
export function assertSamePixels(actual, expected, label) {
  assert.deepEqual([actual.width, actual.height], [expected.width, expected.height], label);
  assert.ok(Buffer.from(actual.data).equals(Buffer.from(expected.data)), label);
}

/** The width and height of a canvas that a test kept a handle of, as zeroed by a wipe. */
export function canvasSize(handle) {
  return handle.evaluate((element) => [element.width, element.height]);
}
