// "QR code with the record hidden" under Encode's result, as MnemoCode's qr-hide and
// encode --qr-hidden --qr-text make one: the record just made (MNC1, or MNC2 with repair words) is
// the hidden record of MnemoCode's hidden QR, and ordinary scanners show the text the person
// chooses, written as one of the decoy kinds of the SeedQR tab (a contact card, a website, a plain
// text…). It is camouflage, not encryption; the PNG is saved as MnemoCode made it.
import { HiddenQr, HIDDEN_QR_NOTE } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
import type { QrImageView } from "@ckd/ui/qr-image-view.js";
import { renderHiddenQrCard } from "./recovery-hidden-qr-card.js";
import { DecoyFields } from "./recovery-decoy-fields.js";
import { paragraph, required } from "./recovery-workspace-shared.js";

const PREFIX = "mnemocode-hidden";

export class MnemoCodeHiddenRecord {
  readonly #section = required<HTMLElement>(`#${PREFIX}-section`);
  readonly #result = required<HTMLElement>(`#${PREFIX}-result`);
  readonly #fields = new DecoyFields(PREFIX);
  /** The record of the result shown, which the QR hides; none while no result is shown. */
  #record: string | undefined;
  #current: () => boolean = () => false;
  #shown: HiddenQr | undefined;
  #image: QrImageView | undefined;

  constructor() {
    required<HTMLElement>(`#${PREFIX}-note`).textContent = HIDDEN_QR_NOTE;
    required<HTMLButtonElement>(`#${PREFIX}-make`).addEventListener("click", () => this.#make());
    for (const type of ["input", "change"])
      required<HTMLElement>(`#${PREFIX}-decoy`).addEventListener(type, () => this.#forget());
    this.offer(undefined, () => false);
  }

  /** Offers the hidden QR of `record` while `current` holds, or none, which hides the section. */
  offer(record: string | undefined, current: () => boolean): void {
    this.#forget();
    this.#record = record;
    this.#current = current;
    this.#section.hidden = record === undefined;
  }

  #make(): void {
    this.#forget();
    const record = this.#record;
    if (record === undefined || !this.#current()) return;
    try {
      const kind = this.#fields.kind;
      this.#shown = new HiddenQr(this.#fields.text(), record);
      this.#image = renderHiddenQrCard(
        this.#result,
        this.#shown,
        {
          title: "QR code with the record hidden",
          visibleNote: `Visible text: ${kind.label}.`,
          recordNote: "Hidden record, the backup's record:",
          fileName: `${kind.id}-qr.png`,
          saveLabel: "Save the QR code with the record hidden as PNG",
        },
        () => this.#shown,
        this.#current,
      );
    } catch (cause) {
      this.#result.replaceChildren(
        paragraph(
          cause instanceof Error ? cause.message : "The QR code could not be made.",
          "warning-callout",
        ),
      );
    }
  }

  /** Wipes the PNG shown, as far as the runtime allows, its image and its card. */
  #forget(): void {
    this.#image?.wipe();
    this.#image = undefined;
    this.#shown?.wipe();
    this.#shown = undefined;
    this.#result.replaceChildren();
  }
}
