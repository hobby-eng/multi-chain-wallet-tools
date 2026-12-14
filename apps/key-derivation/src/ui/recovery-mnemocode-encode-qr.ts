// The QR code of Encode's backup, chosen in stage 5 (the form's details) as MnemoCode's encode asks
// "Add a QR code?": none, an ordinary QR code, or one hidden in a decoy QR whose visible text the
// person chooses, a contact card, a website… (DecoyFields, as the SeedQR tab's decoy). Encode makes
// it with the backup, of the codes as written or of each share (MnemoCode's encode --qr,
// --qr-hidden and --qr-text, and its share QR folders), and the cards print the same choice on
// their sheets: a hidden one there shows the contact printed on the cards, as MnemoCode makes it.
// The result's "QR code" block shows each QR code concealed until Show, with Save as PNG while
// shown. Camouflage, not encryption: the PNGs are wiped when the backup goes.
import { hiddenQrPng } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
import { mnemocode } from "@ckd/recovery-backup/mnemocode-engine.js";
import { QR_IMAGE_CLASS, QrImageView } from "@ckd/ui/qr-image-view.js";
import {
  backupSteps,
  type BackupFiles,
  type WrittenCopy,
} from "./recovery-mnemocode-backup-steps.js";
import { DecoyFields } from "./recovery-decoy-fields.js";
import { MnemoCodeDownload } from "./recovery-mnemocode-download.js";
import { MNEMOCODE_EMBROIDERY } from "./recovery-mnemocode-help.js";
import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";
import { installSecretToggle, required } from "./recovery-workspace-shared.js";

/** How the QR code is made, as the choice's values name it. */
export type QrMade = "none" | "ordinary" | "hidden";

/** A QR code made, with its image and its PNG, both wiped when the backup goes. */
interface MadeQr {
  readonly copy: WrittenCopy;
  readonly png: Uint8Array;
  readonly image: QrImageView;
}

/** The choice of stage 5, read when Encode makes the backup. */
class EncodeQrChoice {
  readonly #field = required<HTMLElement>("#mnemocode-encode-qr-field");
  readonly #select = required<HTMLSelectElement>("#mnemocode-encode-qr");
  readonly #decoy = required<HTMLElement>("#mnemocode-encode-qr-decoy");
  readonly #fields = new DecoyFields("mnemocode-encode-qr");
  readonly #format = required<HTMLSelectElement>("#mnemocode-encode-format");

  constructor() {
    const synchronize = (): void => this.#synchronize();
    for (const control of [this.#select, this.#format])
      control.addEventListener("change", synchronize);
    synchronize();
  }

  /** The answer; none for a cross-stitch pattern, whose legend has a QR code of its own. */
  get made(): QrMade {
    if (this.#field.hidden) return "none";
    const value = this.#select.value;
    return value === "ordinary" || value === "hidden" ? value : "none";
  }

  /** MnemoCode's PNG of `text` as chosen; refuses an empty decoy, or one too long to fit. */
  png(text: string): Uint8Array {
    return this.made === "hidden"
      ? hiddenQrPng(this.#fields.text(), text)
      : mnemocode().qrPng(text);
  }

  #synchronize(): void {
    this.#field.hidden = this.#format.value === MNEMOCODE_EMBROIDERY.value;
    this.#decoy.hidden = this.made !== "hidden";
  }
}

/**
 * The QR codes of the backup made: the backup step says what it wrote down (BackupFiles.written),
 * and the "qr" extra makes their PNGs, puts them among the backup's files and shows them in the
 * result's QR code block.
 */
export class MnemoCodeEncodeQr {
  static #instance: MnemoCodeEncodeQr | undefined;
  readonly #choice = new EncodeQrChoice();
  readonly #block = required<HTMLElement>("#mnemocode-qr-output");
  readonly #images = required<HTMLElement>("#mnemocode-qr-images");
  readonly #toggle = required<HTMLButtonElement>("#toggle-mnemocode-qr");
  readonly #save = required<HTMLButtonElement>("#mnemocode-qr-save");
  #made: MadeQr[] = [];

  private constructor() {
    installSecretToggle(
      "#toggle-mnemocode-qr",
      `#mnemocode-qr-images .${QR_IMAGE_CLASS}`,
      "Show",
      "Hide",
      "QR codes",
    );
    // Save as PNG is offered only while the QR codes are shown.
    this.#toggle.addEventListener("click", () => this.#offerSaves());
    this.#block.addEventListener("secret-content-reset", () =>
      queueMicrotask(() => this.#offerSaves()),
    );
    RecoverySecretLifecycle.register(this.#save, () => this.#offerSaves(false));
    this.#save.addEventListener("click", () => {
      const [only] = this.#made;
      if (only !== undefined && this.#shown()) this.#download(only);
    });
    backupSteps.register({
      name: "qr",
      role: "extra",
      applies: (plan) => !plan.embroidery && this.#choice.made !== "none",
      summary: () => (this.#choice.made === "hidden" ? "decoy QR code" : "QR code"),
      run: (plan, files) =>
        Promise.resolve(this.#make(files.written, plan.zipped ? files : undefined)),
      forget: () => this.forget(),
    });
  }

  /** The one owner of Encode's QR codes, made by the MnemoCode panel. */
  static install(): MnemoCodeEncodeQr {
    return (MnemoCodeEncodeQr.#instance ??= new MnemoCodeEncodeQr());
  }

  /** How stage 5 chose to make the QR code, which the cards print too; none before install. */
  static get made(): QrMade {
    const instance = MnemoCodeEncodeQr.#instance;
    return instance === undefined ? "none" : instance.#choice.made;
  }

  /** Wipes every PNG and image. */
  forget(): void {
    for (const made of this.#made) {
      made.image.wipe();
      made.png.fill(0);
    }
    this.#made = [];
    this.#images.replaceChildren();
    this.#block.hidden = true;
    this.#offerSaves(false);
  }

  /**
   * Makes the QR code of each of `copies` and shows it; its PNG joins the backup's ZIP, `files`,
   * where there is one. A share's is saved from the block, so that the shares stay apart.
   */
  #make(copies: readonly WrittenCopy[], files: BackupFiles | undefined): boolean {
    if (copies.length === 0) throw new Error("The backup gave no codes for a QR code.");
    for (const copy of copies) {
      const png = this.#choice.png(copy.text);
      const image = QrImageView.ofPng(document, png, { label: copy.label, concealed: true });
      this.#made.push({ copy, png, image });
      files?.add(copy.fileName, `${copy.label} (PNG)`, "image/png", png);
    }
    this.#images.replaceChildren(...this.#made.map((made) => this.#item(made)));
    this.#block.hidden = false;
    // New images start concealed, and Show says so.
    this.#block.dispatchEvent(new CustomEvent("secret-content-reset"));
    return true;
  }

  /** An image; with several, each has its caption and its own Save as PNG under it. */
  #item(made: MadeQr): HTMLElement {
    if (this.#made.length === 1) return made.image.element;
    const item = document.createElement("div");
    item.className = "qr-image-item";
    const caption = document.createElement("strong");
    caption.textContent = made.copy.label;
    const save = document.createElement("button");
    save.type = "button";
    save.className = "secondary compact mnemocode-qr-item-save";
    save.textContent = `Save ${made.copy.label.toLowerCase()} as PNG`;
    save.hidden = true;
    save.addEventListener("click", () => {
      if (this.#shown()) this.#download(made);
    });
    item.append(caption, made.image.element, save);
    return item;
  }

  #shown(): boolean {
    return this.#toggle.getAttribute("aria-pressed") === "true" && this.#made.length > 0;
  }

  /** Save as PNG shows while the images are: in the header for one, under each of several. */
  #offerSaves(shown = this.#shown()): void {
    this.#save.hidden = !shown || this.#made.length !== 1;
    for (const save of this.#images.querySelectorAll<HTMLButtonElement>(".mnemocode-qr-item-save"))
      save.hidden = !shown;
  }

  #download(made: MadeQr): void {
    MnemoCodeDownload.bytes(made.png, "image/png", made.copy.fileName);
  }
}
