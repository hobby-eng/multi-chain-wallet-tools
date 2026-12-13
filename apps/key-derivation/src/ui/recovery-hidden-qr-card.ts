// The card of a QR code with a hidden record (MnemoCode's hidden QR) as a result shows it, for every
// tab that makes one: what ordinary scanners show, the hidden record and MnemoCode's PNG itself,
// both concealed until shown, and Save PNG, which saves that PNG as it is, never a QR made again.
import type { HiddenQr } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
import { QrImageView } from "@ckd/ui/qr-image-view.js";
import { MnemoCodeDownload } from "./recovery-mnemocode-download.js";
import { paragraph } from "./recovery-workspace-shared.js";

/** What a card says of its QR and how its PNG is named. */
export interface HiddenQrCardText {
  readonly title: string;
  /** What the visible text is, as "Decoy: Website.". */
  readonly visibleNote: string;
  /** What the hidden record is, as "Hidden record, the Standard SeedQR:". */
  readonly recordNote: string;
  readonly fileName: string;
  /** The Save button's accessible name, as "Save the decoy QR as PNG". */
  readonly saveLabel: string;
}

/**
 * Shows `shown` under `result`, with Save PNG while `current` holds, the card is on the page, the
 * record is shown and `shown` is still `latest()`, the one PNG its owner keeps. Returns the image of
 * the PNG, which the owner wipes with the PNG.
 */
export function renderHiddenQrCard(
  result: HTMLElement,
  shown: HiddenQr,
  text: HiddenQrCardText,
  latest: () => HiddenQr | undefined,
  current: () => boolean,
): QrImageView {
  const card = document.createElement("article");
  const title = document.createElement("strong");
  title.textContent = text.title;
  const record = paragraph(shown.record, "concealed share-secret");
  const save = document.createElement("button");
  save.type = "button";
  save.className = "secret-action compact secret-copy-action";
  save.textContent = "Save PNG";
  save.setAttribute("aria-label", text.saveLabel);
  save.disabled = true;
  save.addEventListener("click", () => {
    if (
      latest() === shown &&
      current() &&
      card.isConnected &&
      !record.classList.contains("concealed")
    )
      MnemoCodeDownload.bytes(shown.png, "image/png", text.fileName);
  });
  const actions = document.createElement("div");
  actions.className = "share-secret-actions";
  actions.append(save);
  const image = QrImageView.ofPng(document, shown.png, { label: text.title, concealed: true });
  card.append(
    title,
    paragraph(`${text.visibleNote} Ordinary scanners show:`, "field-note"),
    paragraph(shown.visible, "decoy-text"),
    paragraph(text.recordNote, "field-note"),
    record,
    image.element,
    actions,
  );
  result.append(card);
  return image;
}
