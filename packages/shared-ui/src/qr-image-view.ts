// A QR code shown as an image in a result: the very pixels of a PNG made elsewhere (MnemoCode's
// hidden QR, its cards' QR codes), or a QR code drawn as Save as PNG draws it (payment-qr.ts). The
// pages allow no image from a URL (img-src 'none'), so a canvas shows it, in a light frame that
// keeps a quiet zone in every theme. A QR code of a secret starts concealed, not rendered until a
// Show control takes "concealed" off its frame. wipe() zeroes the pixels and takes the frame off the
// page; so does taking it off the page or leaving the page (QrActionLifecycle).
import { drawQrCode, type QrEcc, type QrPayload } from "./payment-qr.js";
import { PNG_MIME_TYPE } from "./png-admission.js";
import { QrActionLifecycle } from "./qr-action-lifecycle.js";

/** The class of a QR image's frame, which a Show control conceals and reveals. */
export const QR_IMAGE_CLASS = "qr-image";

/** Said in place of a PNG that the browser could not decode. */
const NOT_SHOWN = "This browser could not show the QR image.";

export interface QrImageOptions {
  /** What the image is, for screen readers, as "Standard SeedQR". */
  readonly label: string;
  /** A QR code of a secret, not rendered until its Show control reveals it. */
  readonly concealed: boolean;
}

/** One QR image on the page, from its drawing to its wipe. */
export class QrImageView implements Disposable {
  readonly #frame: HTMLElement;
  readonly #canvas: HTMLCanvasElement;
  readonly #unregister: () => void;
  #wiped = false;

  private constructor(document: Document, canvas: HTMLCanvasElement, options: QrImageOptions) {
    this.#canvas = canvas;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", options.label);
    this.#frame = document.createElement("div");
    this.#frame.className = options.concealed ? `${QR_IMAGE_CLASS} concealed` : QR_IMAGE_CLASS;
    this.#frame.append(canvas);
    this.#unregister = QrActionLifecycle.register(this.#frame, {
      hide: () => undefined,
      position: () => undefined,
      outside: () => undefined,
      dispose: () => this.wipe(),
    });
  }

  /** The QR code of `payload`, drawn at once as Save as PNG draws it. */
  static ofQrCode(
    document: Document,
    payload: QrPayload,
    ecc: QrEcc,
    options: QrImageOptions,
  ): QrImageView {
    return new QrImageView(document, drawQrCode(document, payload, ecc), options);
  }

  /**
   * The pixels of `png` exactly, drawn once the browser has decoded them. The bytes are copied
   * before this returns, so the caller keeps its own wipe of them.
   */
  static ofPng(document: Document, png: Uint8Array, options: QrImageOptions): QrImageView {
    const view = new QrImageView(document, document.createElement("canvas"), options);
    // An owned copy narrows the bytes to what a Blob takes; the Blob keeps its own copy.
    const owned = new Uint8Array(png);
    try {
      void view.#draw(new Blob([owned], { type: PNG_MIME_TYPE }));
    } finally {
      owned.fill(0);
    }
    return view;
  }

  /** The frame to place in the result. */
  get element(): HTMLElement {
    return this.#frame;
  }

  /** Zeroes the pixels and takes the image off the page; nothing is drawn after this. */
  wipe(): void {
    if (this.#wiped) return;
    this.#wiped = true;
    this.#unregister();
    try {
      this.#canvas.getContext("2d")?.clearRect(0, 0, this.#canvas.width, this.#canvas.height);
    } finally {
      this.#canvas.width = 0;
      this.#canvas.height = 0;
      this.#frame.remove();
    }
  }

  [Symbol.dispose](): void {
    this.wipe();
  }

  async #draw(png: Blob): Promise<void> {
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(png);
      if (this.#wiped) return;
      this.#canvas.width = bitmap.width;
      this.#canvas.height = bitmap.height;
      const context = this.#canvas.getContext("2d");
      if (context === null) throw new Error(NOT_SHOWN);
      context.imageSmoothingEnabled = false;
      context.drawImage(bitmap, 0, 0);
    } catch {
      // A decoder's message may describe the image; the page says only that it is not shown.
      if (!this.#wiped) this.#notShown();
    } finally {
      bitmap?.close();
    }
  }

  /** Puts the reason in place of an image the browser could not draw. */
  #notShown(): void {
    this.#canvas.width = 0;
    this.#canvas.height = 0;
    this.#canvas.remove();
    // No longer an image: no Show control conceals this text.
    this.#frame.className = "field-note";
    this.#frame.textContent = NOT_SHOWN;
  }
}
