// The shares of a backup each kept as the hidden record of MnemoCode's hidden QR, behind a decoy
// that ordinary scanners show (packages/recovery-backup/src/mnemocode-hidden-qr.ts): the share
// tabs' "Hidden in decoy QR codes". Each share card then shows its decoy QR in place of its own
// QR code, with Save PNG. Each share gets its own decoy text: while the decoy holds what
// Generate filled in, every share has its own invented set (DecoyFields.texts). It is camouflage,
// not encryption, and comes only with MnemoCode (recovery-hidden-share-qr-selection.ts); a restore
// field's image import reads a hidden record back before the visible text.
import { defined } from "@ckd/core/defined.js";
import { HiddenQr, readHiddenQrRecord } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
import type { HiddenQrReader } from "@ckd/ui/qr-image-import.js";
import { QrImageView } from "@ckd/ui/qr-image-view.js";
import { HiddenQrForm } from "./recovery-hidden-qr-form.js";
import { MnemoCodeDownload } from "./recovery-mnemocode-download.js";
import type { ShareQrSource } from "./recovery-share-qr.js";

/** A tab's shares in decoy QR codes: its QR form, and the PNGs made, which it wipes. */
export class HiddenShareQrs {
  readonly #form: HiddenQrForm;
  #made: readonly HiddenQr[] = [];

  /** Installs the QR form of the tab whose ids start with `prefix`, such as "slip39". */
  constructor(prefix: string) {
    this.#form = new HiddenQrForm(prefix);
  }

  /** Whether the shares go into decoy QR codes rather than ordinary ones. */
  get chosen(): boolean {
    return this.#form.chosen;
  }

  /**
   * Hides each share in `shares` behind its own decoy and gives their PNGs to the share cards, in
   * place of the shares' own QR codes. Refuses as the decoy and HiddenQr refuse, before any card is
   * shown: a field left empty or malformed, or a decoy too long to share one QR with a share.
   */
  source(shares: readonly string[]): ShareQrSource {
    this.wipe();
    const kind = this.#form.fields.kind;
    const texts = this.#form.fields.texts(shares.length);
    const made: HiddenQr[] = [];
    try {
      for (const [index, share] of shares.entries())
        made.push(new HiddenQr(texts[index] ?? "", share));
    } catch (cause) {
      for (const qr of made) qr.wipe();
      throw cause;
    }
    this.#made = made;
    const png = (index: number): HiddenQr | undefined =>
      this.#made === made ? made[index] : undefined;
    return {
      image: (index, label) =>
        QrImageView.ofPng(document, defined(made[index]).png, {
          label: `${label} in a decoy QR`,
          concealed: true,
        }),
      save: async (index, _label, current) => {
        const shown = png(index);
        // The PNG as MnemoCode made it: a QR drawn again from the visible text loses the share.
        // Its name is the decoy's, as the hidden SeedQR's is, so that it does not say what it hides.
        if (shown !== undefined && current())
          MnemoCodeDownload.bytes(shown.png, "image/png", `${kind.id}-qr-${index + 1}.png`);
      },
    };
  }

  /** Wipes the PNGs made, as far as the runtime allows; their images go with their cards. */
  wipe(): void {
    for (const qr of this.#made) qr.wipe();
    this.#made = [];
  }
}

/** What a share tab takes from its hidden form. */
export interface HiddenShareQrsFeature {
  /** A restore field's image import: the hidden record that a PNG keeps, read before its QR. */
  readonly readHidden: HiddenQrReader;
  /** Installs the QR form of the tab whose ids start with `prefix`. */
  install(prefix: string): HiddenShareQrs;
}

/** The share tabs' hidden QR form. */
export const hiddenShareQrs: HiddenShareQrsFeature = {
  readHidden: readHiddenQrRecord,
  install: (prefix) => new HiddenShareQrs(prefix),
};
