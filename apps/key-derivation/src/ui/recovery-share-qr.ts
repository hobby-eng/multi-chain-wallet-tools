// The QR code of a created share or record, inside its card beside its text: the share's own QR
// code, or the PNG of the share's decoy QR (recovery-hidden-share-qrs.ts). Both stay concealed
// with the text until Show, and the card's Save PNG saves them only while shown.
import { fitsOneQrCode, QrPngExport } from "@ckd/ui/payment-qr.js";
import { QrImageView } from "@ckd/ui/qr-image-view.js";

/** The error correction of a share's own QR code, as its former QR button drew it. */
const SHARE_QR_ECC = "M";

/** Where the QR images of a set of shares come from, and how each is saved. */
export interface ShareQrSource {
  /**
   * The QR image of the share at `index`, concealed until its card's text is shown; undefined for a
   * share too long for one QR code, whose card keeps its text alone.
   */
  image(index: number, label: string): QrImageView | undefined;
  /** Saves the share's QR as a PNG while `current` holds; rejects when no PNG could be made. */
  save(index: number, label: string, current: () => boolean): Promise<void>;
}

/** The shares' own QR codes. */
export function ordinaryShareQrs(shares: readonly string[]): ShareQrSource {
  return {
    image: (index, label) => {
      const share = shares[index] ?? "";
      // A long Seed Envelope record, with a note or several permits, may exceed version 40.
      if (!fitsOneQrCode(share, SHARE_QR_ECC)) return undefined;
      return QrImageView.ofQrCode(document, share, SHARE_QR_ECC, {
        label: `${label} QR`,
        concealed: true,
      });
    },
    save: async (index, label, current) => {
      await new QrPngExport(document).save(shares[index] ?? "", SHARE_QR_ECC, label, current);
    },
  };
}
