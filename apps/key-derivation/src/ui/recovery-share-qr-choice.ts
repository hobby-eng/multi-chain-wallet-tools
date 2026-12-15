// One share tab's QR codes: the share cards' own QR codes, or, where the build has MnemoCode
// (recovery-hidden-share-qr-selection.ts), each share in its own decoy QR when the tab's form
// says so. SLIP-39, SSKR, Codex32 and Seed Envelope use it alike, each with its own ids.
import { hiddenShareQrs } from "./recovery-hidden-share-qr-selection.js";
import type { HiddenShareQrs } from "./recovery-hidden-share-qrs.js";
import type { ShareQrSource } from "./recovery-share-qr.js";
import { QR_IMAGES_IMPORT } from "./recovery-workspace-shared.js";

/** The restore field's QR image import, which reads a decoy QR's hidden share before its decoy. */
export const SHARE_QR_IMPORT = {
  ...QR_IMAGES_IMPORT,
  ...(hiddenShareQrs === undefined ? {} : { readHidden: hiddenShareQrs.readHidden }),
};

export class ShareQrChoice {
  readonly #hidden: HiddenShareQrs | undefined;

  /** Installs the QR form of the tab whose ids start with `prefix`, where the build has one. */
  constructor(prefix: string) {
    this.#hidden = hiddenShareQrs?.install(prefix);
  }

  /**
   * The QR codes of the cards of `shares`: their own, or their decoy QR codes while the form chooses
   * those. Refuses before any card shows when MnemoCode refuses a decoy.
   */
  qrFor(shares: readonly string[]): ShareQrSource | true {
    return this.#hidden?.chosen === true ? this.#hidden.source(shares) : true;
  }

  /** Wipes the decoy QR codes made, when what the cards show is retired. */
  wipe(): void {
    this.#hidden?.wipe();
  }
}
