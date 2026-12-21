import { vi } from "vitest";
import { PassiveQrPage } from "./qr-page.js";
import { QrRaster } from "./qr-raster.js";

const PAYLOAD = "public imported QR";

/** Deferred native bitmap/canvas boundary; QR pixel encoding and decoding remain real. */
export class QrImageBoundary {
  readonly pending: {
    release(payload?: string | readonly number[]): void;
    /** Gives the image the QR code of these modules (QrRaster.ofModules), such as a segmented one. */
    releaseModules(modules: readonly (readonly boolean[])[]): void;
    reject(): void;
    close: ReturnType<typeof vi.fn>;
  }[] = [];

  constructor(page: PassiveQrPage) {
    let raster = QrRaster.of(PAYLOAD);
    const create = page.createElement.bind(page);
    page.createElement = (tag) => {
      const element = create(tag);
      // A canvas reads an imported image, and a result draws its QR code on one (qr-image-view.ts).
      if (tag === "canvas")
        Object.assign(element, {
          getContext: () => ({
            drawImage() {},
            fillRect() {},
            clearRect() {},
            getImageData: () => raster,
          }),
        });
      return element;
    };
    vi.stubGlobal(
      "createImageBitmap",
      () =>
        new Promise((resolve, reject) => {
          const close = vi.fn();
          const show = (pixels: typeof raster): void => {
            raster = pixels;
            resolve({ width: raster.width, height: raster.height, close });
          };
          this.pending.push({
            close,
            release: (payload = PAYLOAD) => show(QrRaster.of(payload)),
            releaseModules: (modules) => show(QrRaster.ofModules(modules)),
            reject: () => reject(new Error("Synthetic browser decoder refusal")),
          });
        }),
    );
  }
}
