// The settings of MnemoCode's cards: on Encode, which cards it prints, the phrase above or the
// shares of a split; and, there, on the Preview cards tab and under Forgotten's repaired shares,
// how, in MnemoCode's designs, sheets, files and QR choices. Each place shows the same settings
// (partials/mnemocode-card-settings.html), with ids of its own prefix. Only the choices that the
// output takes are offered; the exports (recovery-mnemocode-cards.ts, recovery-mnemocode-preview.ts,
// recovery-mnemocode-repaired-cards.ts) read them once a press.
import {
  CARD_QR_CHOICES,
  cardQrChoice,
  cardTemplates,
  MNEMOCODE_CARD_FILE_FORMATS,
  MNEMOCODE_CARD_PAGE_SIZES,
  mnemoCodeCardOutput,
  mnemoCodeCardTexts,
  mnemoCodeFormatHasCards,
  mnemoCodeShareCardLayout,
  PROFILE_FIELDS,
  SHEET_PLAN_TEXT,
  shareFormatHasCards,
  type CardSettings,
  type MnemoCodeCardCopy,
  type MnemoCodeCardCopyKey,
  type MnemoCodeCardOutput,
  type MnemoCodeCardProfile,
  type CardQrChoice,
  type MnemoCodeCardTemplate,
} from "@ckd/recovery-backup/mnemocode-cards.js";
import { whenMnemoCodeLoaded } from "@ckd/recovery-backup/mnemocode-engine.js";
import { isShareFormat } from "@ckd/recovery-backup/mnemocode-facts.js";
import { MnemoCodeEncodeQr, type QrMade } from "./recovery-mnemocode-encode-qr.js";
import { shownSplit } from "./recovery-mnemocode-share-store.js";
import { NO_SPLIT, chosenSetValue } from "./recovery-mnemocode-share-choice.js";
import { MNEMOCODE_EMBROIDERY } from "./recovery-mnemocode-help.js";
import { required } from "./recovery-workspace-shared.js";

/** The longest text of a card field, in UTF-16 units, before MnemoCode reads it. */
const MAX_CARD_TEXT = 512 * 1024;

/**
 * The cards a set of settings is for, by the start of its ids: Encode's, of the backup it makes,
 * those of the shares that Forgotten wrote again, or the samples of the Preview cards tab.
 */
export interface CardKind {
  readonly ids: string;
  /** Sample cards, as MnemoCode's `preview` draws them, with a random sample phrase. */
  readonly samples: boolean;
}

export const BACKUP_CARDS: CardKind = Object.freeze({ ids: "mnemocode-card", samples: false });
export const REPAIRED_CARDS: CardKind = Object.freeze({
  ids: "mnemocode-repair-card",
  samples: false,
});
export const SAMPLE_CARDS: CardKind = Object.freeze({ ids: "mnemocode-preview", samples: true });

/** What a set of cards prints, which the settings offered follow. */
export interface PrintedCards {
  /** Whether the shares of a split are printed rather than one backup's codes. */
  readonly printsShares: boolean;
  /** Whether each share is printed whole as one QR card. */
  readonly sharesAsQr: boolean;
  /** Calls `listener` after every change of what the cards print. */
  watch(listener: () => void): void;
  /**
   * The QR code the cards print where their settings offer no choice of it (Encode's, which
   * follow Encode's QR choice); `sheets` says whether the output is sheets, which alone print one.
   */
  cardQr?(sheets: boolean): CardQrChoice;
}

/** What sample cards print: the codes of a random sample phrase, which never change. */
export const SAMPLES: PrintedCards = Object.freeze({
  printsShares: false,
  sharesAsQr: false,
  watch: () => undefined,
});

/**
 * The QR choices of sample cards, as MnemoCode's `preview` takes them (`--card-qr` only): none, or
 * an ordinary QR code in the cards. Encode's cards have none: they follow Encode's QR choice.
 */
const SAMPLE_QR_CHOICES = CARD_QR_CHOICES.filter((choice) => !choice.png && !choice.hidden);

/** The card QR choice that Encode's cards print for each answer of Encode's QR choice. */
const CARD_QR: Readonly<Record<QrMade, string>> = {
  none: "none",
  ordinary: "cards",
  hidden: "hidden-cards",
};

/** "Every design" of a preview, as MnemoCode's design question offers it (`preview --all`). */
const EVERY_DESIGN = "";

/** The texts around the cards, each with the end of its field's id, as MnemoCode names them. */
const COPY_FIELDS: Readonly<Record<MnemoCodeCardCopyKey, string>> = {
  studioName: "studio",
  slogan: "slogan",
  subtitle: "subtitle",
  footer: "footer",
  referenceLabel: "reference-label",
};
const COPY_KEYS = Object.keys(COPY_FIELDS) as MnemoCodeCardCopyKey[];

/** The fields of the card's own details and of the texts around it, of `kind`'s settings. */
export function cardTextFields(kind: CardKind): HTMLInputElement[] {
  return [...PROFILE_FIELDS, ...Object.values(COPY_FIELDS)].map((field) =>
    required<HTMLInputElement>(`#${kind.ids}-${field}`),
  );
}

/** Bound raw input before MnemoCode reads it, which checks each text by its own rules. */
function boundedCardText(field: HTMLInputElement): string {
  const value = field.value;
  if (value.length > MAX_CARD_TEXT) throw new Error("Card text exceeds the 1 MiB safety limit.");
  return value;
}

export function fillSelect(
  select: HTMLSelectElement,
  options: readonly { readonly id: string; readonly label: string }[],
): void {
  for (const { id, label } of options) {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = label;
    select.append(option);
  }
}

/** The texts typed for the fields shown; a hidden field is not printed by this design. */
function ownCopy(kind: CardKind): MnemoCodeCardCopy {
  const entries: [MnemoCodeCardCopyKey, string][] = [];
  for (const key of COPY_KEYS) {
    const field = required<HTMLInputElement>(`#${kind.ids}-${COPY_FIELDS[key]}`);
    const shown = field.closest<HTMLElement>("[hidden]") === null;
    if (!shown) continue;
    const value = boundedCardText(field).trim();
    if (value !== "") entries.push([key, value]);
  }
  return Object.fromEntries(entries);
}

function profile(kind: CardKind): MnemoCodeCardProfile {
  const entries: [string, string][] = [];
  for (const field of PROFILE_FIELDS) {
    const value = boundedCardText(required<HTMLInputElement>(`#${kind.ids}-${field}`)).trim();
    if (value !== "") entries.push([field, value]);
  }
  return Object.fromEntries(entries);
}

/** The file format answer that prints no cards. */
export const NO_CARDS = "";

/**
 * What the cards print, as Encode's pipeline chose it: the codes of one backup in a form that has
 * cards, or the shares of its split in such a form. The cards' section shows only while one of
 * them can print, and their settings only once a file format is chosen.
 */
export class CardSource implements PrintedCards {
  readonly #section: HTMLElement;
  readonly #settings = required<HTMLElement>("#mnemocode-card-settings");
  readonly #representation = required<HTMLSelectElement>("#mnemocode-encode-format");
  readonly #fileFormat = required<HTMLSelectElement>("#mnemocode-card-file-format");
  // The Split stage; absent from a build without SSKR.
  readonly #set = document.querySelector<HTMLSelectElement>("#mnemocode-split-set");
  readonly #shareForm = document.querySelector<HTMLSelectElement>("#mnemocode-split-form");
  // Shares in colors or in Unicode codes print as cards, one code to a card, or one QR card each
  // (MnemoCode's export/sskr-render.ts); word numbers, Bytewords and the UR have none.
  readonly #shareQr = document.querySelector<HTMLInputElement>("#mnemocode-card-share-qr");

  constructor(section: HTMLElement) {
    this.#section = section;
    this.watch(() => this.#synchronize());
    this.#synchronize();
  }

  /** Calls `listener` after every change of what the cards print. */
  watch(listener: () => void): void {
    for (const control of [
      this.#representation,
      this.#set,
      this.#shareForm,
      this.#shareQr,
      this.#fileFormat,
    ])
      control?.addEventListener("change", listener);
    shownSplit.onChange(listener);
  }

  /** Whether the shares of the split are printed rather than the phrase's codes. */
  get printsShares(): boolean {
    return chosenSetValue() !== NO_SPLIT;
  }

  /** Whether each share is printed whole as one QR card. */
  get sharesAsQr(): boolean {
    return this.#shareQr?.checked === true;
  }

  /** Whether what the pipeline makes can print as cards: never a cross-stitch pattern. */
  get available(): boolean {
    const shareForm = this.#shareForm?.value;
    if (this.#representation.value === MNEMOCODE_EMBROIDERY.value) return false;
    return this.printsShares
      ? isShareFormat(shareForm) && shareFormatHasCards(shareForm)
      : mnemoCodeFormatHasCards(this.#representation.value);
  }

  /**
   * The QR code of Encode's QR choice (stage 5), on sheets only; a hidden one there shows the
   * contact printed on the cards, as MnemoCode makes it.
   */
  cardQr(sheets: boolean): CardQrChoice {
    return cardQrChoice(sheets ? CARD_QR[MnemoCodeEncodeQr.made] : "none");
  }

  /** The file format chosen; none where no cards are printed. */
  get fileFormat(): string | undefined {
    return this.available && this.#fileFormat.value !== NO_CARDS
      ? this.#fileFormat.value
      : undefined;
  }

  #synchronize(): void {
    // The QR alternative belongs to shares only.
    const printsShares = this.printsShares;
    const shareQrRow = document.querySelector<HTMLElement>("#mnemocode-card-share-qr-row");
    if (shareQrRow !== null) shareQrRow.hidden = !printsShares;
    if (this.#shareQr !== null && !printsShares) this.#shareQr.checked = false;
    this.#section.hidden = !this.available;
    this.#settings.hidden = this.fileFormat === undefined;
  }
}

/**
 * How the cards are printed: MnemoCode's design, the sheet and its orientation, the file, the QR
 * code, and the card's own details and texts. A choice the output does not take is disabled.
 */
export class CardOutput {
  readonly #source: PrintedCards;
  readonly #kind: CardKind;
  /** MnemoCode's designs, once it is loaded. */
  #templates: readonly MnemoCodeCardTemplate[] = [];
  readonly #template: HTMLSelectElement;
  readonly #pageSize: HTMLSelectElement;
  readonly #orientation: HTMLSelectElement;
  // The choice left to MnemoCode: on a sheet its plan turns it, in its own order of preference.
  readonly #plannedOrientation: HTMLOptionElement;
  readonly #fileFormat: HTMLSelectElement;
  // The QR choice of a preview; Encode's cards follow Encode's QR choice instead (PrintedCards).
  readonly #qr: HTMLSelectElement | null;
  readonly #title: HTMLInputElement;
  readonly #outputNote: HTMLElement;
  readonly #ownDetails: HTMLInputElement;

  constructor(source: PrintedCards, kind: CardKind) {
    this.#source = source;
    this.#kind = kind;
    const id = (name: string): string => `#${kind.ids}-${name}`;
    this.#template = required<HTMLSelectElement>(id("template"));
    this.#pageSize = required<HTMLSelectElement>(id("page-size"));
    this.#orientation = required<HTMLSelectElement>(id("orientation"));
    this.#plannedOrientation = required<HTMLOptionElement>(`${id("orientation")} option[value=""]`);
    this.#fileFormat = required<HTMLSelectElement>(id("file-format"));
    this.#qr = document.querySelector<HTMLSelectElement>(id("qr"));
    this.#title = required<HTMLInputElement>(id("title"));
    this.#outputNote = required<HTMLElement>(id("output-note"));
    this.#ownDetails = required<HTMLInputElement>(id("own-details"));
    fillSelect(this.#pageSize, MNEMOCODE_CARD_PAGE_SIZES);
    fillSelect(this.#fileFormat, MNEMOCODE_CARD_FILE_FORMATS);
    if (kind.samples) {
      // As MnemoCode's design question for a preview: every design first, on sheets.
      this.#template.append(new Option("Every design, on sheets", EVERY_DESIGN));
    } else {
      // The pipeline prints cards only on request: no cards comes first.
      this.#fileFormat.prepend(new Option("No cards", NO_CARDS));
      this.#fileFormat.value = NO_CARDS;
    }
    // As MnemoCode's preview takes the QR question: none, or an ordinary QR code in the cards.
    this.#qr?.replaceChildren(
      ...SAMPLE_QR_CHOICES.map((choice) => new Option(choice.label, choice.id)),
    );
    const synchronize = (): void => this.#synchronize();
    for (const control of [this.#pageSize, this.#fileFormat, this.#template, this.#qr])
      control?.addEventListener("change", synchronize);
    source.watch(synchronize);
    synchronize();
    // The designs are MnemoCode's, in its own order, read once it is loaded.
    whenMnemoCodeLoaded((binding) => {
      this.#templates = cardTemplates(binding);
      fillSelect(
        this.#template,
        this.#templates.map(({ id, name }, index) => ({ id, label: `${index + 1} · ${name}` })),
      );
      synchronize();
    });
    const ownDetailsFields = required<HTMLElement>(id("profile"));
    const synchronizeOwnDetails = (): void => {
      ownDetailsFields.hidden = !this.#ownDetails.checked;
    };
    this.#ownDetails.addEventListener("change", synchronizeOwnDetails);
    synchronizeOwnDetails();
  }

  /** The collection title typed, which only the phrase's cards and samples print. */
  get title(): string {
    return this.#title.value;
  }

  /**
   * Every setting, read at once. Hidden fields are ignored, so unticking the box returns to the
   * invented details. A preview's template is empty for every design.
   */
  settings(): CardSettings {
    return {
      template: this.#template.value,
      pageSize: this.#pageSize.value,
      orientation: this.#orientation.value,
      qr:
        this.#qr === null
          ? (this.#source.cardQr?.(this.#sheets()) ?? cardQrChoice("none"))
          : cardQrChoice(this.#qr.value),
      fileFormat: this.#fileFormat.value,
      profile: this.#ownDetails.checked ? profile(this.#kind) : {},
      copy: this.#ownDetails.checked ? ownCopy(this.#kind) : {},
    };
  }

  /** How the cards are laid out: on sheets, as separate cards, or one QR card for each share. */
  #layout(): MnemoCodeCardOutput | "qr" {
    return this.#source.printsShares
      ? mnemoCodeShareCardLayout(this.#pageSize.value, this.#source.sharesAsQr ? "qr" : undefined)
      : mnemoCodeCardOutput(this.#pageSize.value);
  }

  /** A QR code is printed on a sheet only; separate cards and QR cards take none there. */
  #sheets(): boolean {
    const layout = this.#layout();
    return layout !== "individual" && layout !== "qr";
  }

  #synchronize(): void {
    const printsShares = this.#source.printsShares;
    const layout = this.#layout();
    const separate = layout === "individual";
    const sheets = this.#sheets();
    if (this.#qr !== null) {
      for (const option of this.#qr.options)
        option.disabled = cardQrChoice(option.value).sheet && !sheets;
      if (this.#qr.selectedOptions.item(0)?.disabled === true)
        this.#qr.value = CARD_QR_CHOICES[0]?.id ?? "";
    }
    // As MnemoCode's design question: separate cards are made in the business card designs only,
    // and every design of a preview on sheets only.
    for (const option of this.#template.options) {
      const design = this.#templates.find(({ id }) => id === option.value);
      option.disabled = separate && design?.separateCards !== true;
    }
    if (this.#template.selectedOptions.item(0)?.disabled === true) {
      const first = this.#templates.find((design) => design.separateCards);
      if (first !== undefined) this.#template.value = first.id;
    }
    this.#plannedOrientation.textContent = separate
      ? "The design's own"
      : `Whichever fills the sheet best · ${SHEET_PLAN_TEXT}`;
    this.#outputNote.textContent = this.#kind.samples
      ? this.#samplesText(separate)
      : this.#outputText(layout, separate, printsShares);
    // As MnemoCode's share commands: share cards take no collection title, and each sheet's QR
    // code holds its own share.
    required<HTMLElement>(`#${this.#kind.ids}-title-row`).hidden = printsShares;
    // Only the texts that this design prints in this output are asked for.
    const printed = mnemoCodeCardTexts(mnemoCodeCardOutput(this.#pageSize.value));
    for (const key of COPY_KEYS)
      required<HTMLElement>(`#${this.#kind.ids}-text-${key}-field`).hidden = !printed.includes(key);
  }

  /** The name of the file format chosen, and what PNG and JPEG do with a card's corners. */
  #file(): { readonly name: string; readonly corners: string } {
    const format = this.#fileFormat.value;
    return {
      name: { pdf: "PDF", png: "PNG image", jpg: "JPEG image" }[format] ?? "PDF",
      corners:
        format === "png"
          ? " The corners outside the rounded edge of a card are transparent."
          : format === "jpg"
            ? " The corners outside the rounded edge of a card are white."
            : "",
    };
  }

  /** What the export saves, in the file chosen, for `layout`. */
  #outputText(
    layout: MnemoCodeCardOutput | "qr",
    separate: boolean,
    printsShares: boolean,
  ): string {
    const format = this.#fileFormat.value;
    const { name: file, corners } = this.#file();
    if (layout === "qr")
      return format === "pdf"
        ? "Each share is printed whole as a QR card; the cards are saved together in one PDF."
        : `Each whole-share QR card is saved as its own ${file}, all in one ZIP file.${corners}`;
    if (separate)
      return `Every card is saved as its own numbered ${file}, all in one ZIP file.${corners}`;
    if (printsShares)
      return format === "pdf"
        ? "One collection sheet per share, saved together in one PDF."
        : `One collection sheet per share, saved as ${file} files in one ZIP file.`;
    return `All cards are placed on one sheet, saved as one ${file}.`;
  }

  /** What a preview saves: its pages in one PDF, or each page as an image, several in a ZIP. */
  #samplesText(separate: boolean): string {
    const { name: file, corners } = this.#file();
    const pages = separate
      ? "Every sample card is a page of its own"
      : this.#template.value === EVERY_DESIGN
        ? "Every design takes a sheet of its own"
        : "The sample cards are placed on one sheet";
    return this.#fileFormat.value === "pdf"
      ? `${pages}, all saved in one PDF.`
      : `${pages}; each page is saved as a ${file}, several pages in one ZIP file.${corners}`;
  }
}
