// The QR image of a result on a passive page: what its canvas is drawn from, its concealment and
// its wipe. No browser decodes or draws: createImageBitmap is a fake that records its input, and
// the QR code drawn is of a public synthetic payload.
import { afterEach, beforeEach, expect, it, vi, type Mock } from "vitest";
import { PassiveQrPage } from "@ckd/test-support/qr-page.js";
import { QR_IMAGE_CLASS, QrImageView } from "../src/qr-image-view.js";
import {
  settlePromises,
  type RecoveryTestElement,
} from "../../../apps/key-derivation/tests/fake-recovery-page.js";

/** The first bytes of a PNG and a few more: the fake decoder never reads them. */
const PUBLIC_PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const SIDE = 290;
const OPTIONS = { label: "Public test QR code", concealed: true };

interface PassiveContext {
  readonly drawImage: Mock;
  readonly clearRect: Mock;
  readonly fillRect: Mock;
}

let page: PassiveQrPage;
let decoded: Blob[];
let bitmap: { width: number; height: number; close: Mock };

beforeEach(() => {
  page = new PassiveQrPage();
  decoded = [];
  bitmap = { width: SIDE, height: SIDE, close: vi.fn() };
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn((blob: Blob) => {
      decoded.push(blob);
      return Promise.resolve(bitmap);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The view's frame, attached to the page as a result card would be. */
function shown(view: QrImageView): RecoveryTestElement {
  const frame = view.element as unknown as RecoveryTestElement;
  page.body.append(frame);
  return frame;
}

function canvasOf(frame: RecoveryTestElement): RecoveryTestElement & {
  width: number;
  height: number;
  getContext(): PassiveContext;
} {
  const canvas = frame.querySelector("canvas");
  if (canvas === null) throw new Error("The QR image has no canvas.");
  return canvas as never;
}

it("draws a PNG's own pixels at their size, from an exact copy of its bytes", async () => {
  const png = PUBLIC_PNG.slice();
  const frame = shown(QrImageView.ofPng(page.asDocument(), png, OPTIONS));
  // The caller keeps its own wipe: the image no longer needs the bytes it was given.
  png.fill(0);
  await settlePromises();
  expect(decoded).toHaveLength(1);
  expect(decoded[0]!.type).toBe("image/png");
  expect(new Uint8Array(await decoded[0]!.arrayBuffer())).toEqual(PUBLIC_PNG);
  const canvas = canvasOf(frame);
  expect([canvas.width, canvas.height]).toEqual([SIDE, SIDE]);
  expect(canvas.getContext().drawImage).toHaveBeenCalledWith(bitmap, 0, 0);
  expect(bitmap.close).toHaveBeenCalledOnce();
  expect(canvas.getAttribute("role")).toBe("img");
  expect(canvas.getAttribute("aria-label")).toBe(OPTIONS.label);
});

it.each([true, false])("starts concealed only for a secret (concealed: %s)", (concealed) => {
  const frame = shown(QrImageView.ofPng(page.asDocument(), PUBLIC_PNG, { ...OPTIONS, concealed }));
  expect(frame.classList.contains(QR_IMAGE_CLASS)).toBe(true);
  expect(frame.classList.contains("concealed")).toBe(concealed);
});

it("zeroes its pixels and leaves the page once wiped, and only once", async () => {
  const view = QrImageView.ofPng(page.asDocument(), PUBLIC_PNG, OPTIONS);
  const frame = shown(view);
  await settlePromises();
  const canvas = canvasOf(frame);
  view.wipe();
  expect(canvas.getContext().clearRect).toHaveBeenCalledWith(0, 0, SIDE, SIDE);
  expect([canvas.width, canvas.height]).toEqual([0, 0]);
  expect(page.body.contains(frame)).toBe(false);
  view.wipe();
  expect(canvas.getContext().clearRect).toHaveBeenCalledOnce();
});

it("draws nothing once wiped before the PNG is decoded", async () => {
  let decode: (value: typeof bitmap) => void = () => undefined;
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(() => new Promise((resolve) => (decode = resolve))),
  );
  const view = QrImageView.ofPng(page.asDocument(), PUBLIC_PNG, OPTIONS);
  const canvas = canvasOf(shown(view));
  view.wipe();
  decode(bitmap);
  await settlePromises();
  expect(canvas.getContext().drawImage).not.toHaveBeenCalled();
  expect([canvas.width, canvas.height]).toEqual([0, 0]);
  expect(bitmap.close).toHaveBeenCalledOnce();
});

it.each(["removal", "pagehide"])("is wiped by its result's %s", async (reason) => {
  const card = page.createElement("article");
  page.body.append(card);
  const view = QrImageView.ofPng(page.asDocument(), PUBLIC_PNG, OPTIONS);
  card.append(view.element as unknown as RecoveryTestElement);
  await settlePromises();
  const canvas = canvasOf(card);
  if (reason === "removal") {
    card.remove();
    page.deliverRemoved(card);
  } else page.window.dispatchEvent(new Event("pagehide"));
  expect([canvas.width, canvas.height]).toEqual([0, 0]);
  expect(canvas.getContext().clearRect).toHaveBeenCalledOnce();
});

it("says that it cannot show a PNG the browser cannot decode", async () => {
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(() => Promise.reject(new Error("synthetic decoder refusal of the public PNG"))),
  );
  const frame = shown(QrImageView.ofPng(page.asDocument(), PUBLIC_PNG, OPTIONS));
  await settlePromises();
  expect(frame.querySelector("canvas")).toBeNull();
  expect(frame.className).toBe("field-note");
  expect(frame.textContent).toBe("This browser could not show the QR image.");
});

it("draws a QR code as Save as PNG draws it: square, white first, then the modules", () => {
  const view = QrImageView.ofQrCode(page.asDocument(), "public synthetic QR payload", "M", OPTIONS);
  const canvas = canvasOf(shown(view));
  expect(canvas.width).toBeGreaterThan(0);
  expect(canvas.height).toBe(canvas.width);
  // The white background first, then the dark modules.
  const fills = canvas.getContext().fillRect.mock.calls;
  expect(fills[0]).toEqual([0, 0, canvas.width, canvas.height]);
  expect(fills.length).toBeGreaterThan(1);
  view.wipe();
  expect([canvas.width, canvas.height]).toEqual([0, 0]);
});
