// The settings of MnemoCode's card export on Encode: which cards it prints, the phrase above or the
// shares of a split, and how, in MnemoCode's designs, sheets, files and QR choices. Only the
// choices that the output takes are offered; the export (recovery-mnemocode-cards.ts) reads them
// once a press.
import { HIDDEN_QR_NOTE } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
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
  QR_PNG_AS_PRINTED,
  SHEET_PLAN_TEXT,
  SHEET_QR_HOLDS,
  shareFormatHasCards,
  type CardSettings,
  type MnemoCodeCardCopy,
  type MnemoCodeCardCopyKey,
  type MnemoCodeCardOutput,
  type MnemoCodeCardProfile,
  type MnemoCodeCardTemplate,
} from "@ckd/recovery-backup/mnemocode-cards.js";
import { whenMnemoCodeLoaded } from "@ckd/recovery-backup/mnemocode-engine.js";
import { isShareFormat } from "@ckd/recovery-backup/mnemocode-facts.js";
import { latestShares } from "./recovery-mnemocode-share-store.js";
import { NO_SPLIT, chosenSetValue } from "./recovery-mnemocode-share-choice.js";
import { MNEMOCODE_EMBROIDERY } from "./recovery-mnemocode-help.js";
import { required } from "./recovery-workspace-shared.js";

/** The longest text of a card field, in UTF-16 units, before MnemoCode reads it. */
const MAX_CARD_TEXT = 512 * 1024;

/** The texts around the cards, each with its field, as MnemoCode's card copy names them. */
const COPY_FIELDS: Readonly<Record<MnemoCodeCardCopyKey, string>> = {
  studioName: "#mnemocode-card-studio",
  slogan: "#mnemocode-card-slogan",
  subtitle: "#mnemocode-card-subtitle",
  footer: "#mnemocode-card-footer",
  referenceLabel: "#mnemocode-card-reference-label",
};
const COPY_KEYS = Object.keys(COPY_FIELDS) as MnemoCodeCardCopyKey[];

/** The fields of the card's own details and of the texts around it. */
export function cardTextFields(): HTMLInputElement[] {
  return [
    ...PROFILE_FIELDS.map((field) => required<HTMLInputElement>(`#mnemocode-card-${field}`)),
    ...Object.values(COPY_FIELDS).map((selector) => required<HTMLInputElement>(selector)),
  ];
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
function ownCopy(): MnemoCodeCardCopy {
  const entries: [MnemoCodeCardCopyKey, string][] = [];
  for (const key of COPY_KEYS) {
    const field = required<HTMLInputElement>(COPY_FIELDS[key]);
    const shown = field.closest<HTMLElement>("[hidden]") === null;
    if (!shown) continue;
    const value = boundedCardText(field).trim();
    if (value !== "") entries.push([key, value]);
  }
  return Object.fromEntries(entries);
}

function profile(): MnemoCodeCardProfile {
  const entries: [string, string][] = [];
  for (const field of PROFILE_FIELDS) {
    const value = boundedCardText(required<HTMLInputElement>(`#mnemocode-card-${field}`)).trim();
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
export class CardSource {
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
    latestShares.onChange(listener);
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
    // As MnemoCode's share commands: share cards take no collection title, and each sheet's QR
    // code holds its own share.
    required<HTMLElement>("#mnemocode-card-title-row").hidden = printsShares;
    required<HTMLElement>("#mnemocode-card-qr-text").textContent =
      `${printsShares ? "Each sheet's QR code holds its own share" : `The QR code holds ${SHEET_QR_HOLDS}`}. ` +
      QR_PNG_AS_PRINTED;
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
  readonly #source: CardSource;
  /** MnemoCode's designs, once it is loaded. */
  #templates: readonly MnemoCodeCardTemplate[] = [];
  readonly #template = required<HTMLSelectElement>("#mnemocode-card-template");
  readonly #pageSize = required<HTMLSelectElement>("#mnemocode-card-page-size");
  readonly #orientation = required<HTMLSelectElement>("#mnemocode-card-orientation");
  // The choice left to MnemoCode: on a sheet its plan turns it, in its own order of preference.
  readonly #plannedOrientation = required<HTMLOptionElement>(
    '#mnemocode-card-orientation option[value=""]',
  );
  readonly #fileFormat = required<HTMLSelectElement>("#mnemocode-card-file-format");
  readonly #qr = required<HTMLSelectElement>("#mnemocode-card-qr");
  readonly #hiddenQrNote = required<HTMLElement>("#mnemocode-card-qr-hidden-note");
  readonly #title = required<HTMLInputElement>("#mnemocode-card-title");
  readonly #outputNote = required<HTMLElement>("#mnemocode-card-output-note");
  readonly #ownDetails = required<HTMLInputElement>("#mnemocode-card-own-details");

  constructor(source: CardSource) {
    this.#source = source;
    fillSelect(this.#pageSize, MNEMOCODE_CARD_PAGE_SIZES);
    fillSelect(this.#fileFormat, MNEMOCODE_CARD_FILE_FORMATS);
    // The pipeline prints cards only on request: no cards comes first.
    this.#fileFormat.prepend(new Option("No cards", NO_CARDS));
    this.#fileFormat.value = NO_CARDS;
    // As MnemoCode's QR question: none, an ordinary QR, or one whose visible text is the printed
    // contact and whose hidden bytes keep the record (MnemoCode docs/HIDDEN_QR.md), on the sheets,
    // on them and in a PNG file, or in a PNG file only.
    this.#qr.replaceChildren(
      ...CARD_QR_CHOICES.map((choice) => new Option(choice.label, choice.id)),
    );
    this.#hiddenQrNote.textContent = `${HIDDEN_QR_NOTE} The contact is the vCard of the card's details: invented ones, or your own.`;
    const synchronize = (): void => this.#synchronize();
    for (const control of [this.#pageSize, this.#fileFormat, this.#template, this.#qr])
      control.addEventListener("change", synchronize);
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
    const ownDetailsFields = required<HTMLElement>("#mnemocode-card-profile");
    const synchronizeOwnDetails = (): void => {
      ownDetailsFields.hidden = !this.#ownDetails.checked;
    };
    this.#ownDetails.addEventListener("change", synchronizeOwnDetails);
    synchronizeOwnDetails();
  }

  /** The collection title typed, which only the phrase's cards print. */
  get title(): string {
    return this.#title.value;
  }

  /**
   * Every setting, read at once. Hidden fields are ignored, so unticking the box returns to the
   * invented details.
   */
  settings(): CardSettings {
    return {
      template: this.#template.value,
      pageSize: this.#pageSize.value,
      orientation: this.#orientation.value,
      qr: cardQrChoice(this.#qr.value),
      fileFormat: this.#fileFormat.value,
      profile: this.#ownDetails.checked ? profile() : {},
      copy: this.#ownDetails.checked ? ownCopy() : {},
    };
  }

  #synchronize(): void {
    const printsShares = this.#source.printsShares;
    const layout = printsShares
      ? mnemoCodeShareCardLayout(this.#pageSize.value, this.#source.sharesAsQr ? "qr" : undefined)
      : mnemoCodeCardOutput(this.#pageSize.value);
    const separate = layout === "individual";
    // A QR code is printed on a sheet only; separate cards and QR cards take none there.
    const sheets = !separate && layout !== "qr";
    for (const option of this.#qr.options) {
      const choice = cardQrChoice(option.value);
      option.disabled = choice.sheet && !sheets;
    }
    if (this.#qr.selectedOptions.item(0)?.disabled === true)
      this.#qr.value = CARD_QR_CHOICES[0]?.id ?? "";
    this.#hiddenQrNote.hidden = !cardQrChoice(this.#qr.value).hidden;
    // As MnemoCode's design question: separate cards are made in the business card designs only.
    for (const [index, design] of this.#templates.entries()) {
      const option = this.#template.options.item(index);
      if (option !== null) option.disabled = separate && !design.separateCards;
    }
    if (this.#template.selectedOptions.item(0)?.disabled === true) {
      const first = this.#templates.find((design) => design.separateCards);
      if (first !== undefined) this.#template.value = first.id;
    }
    this.#plannedOrientation.textContent = separate
      ? "The design's own"
      : `Whichever fills the sheet best · ${SHEET_PLAN_TEXT}`;
    this.#outputNote.textContent = this.#outputText(layout, separate, printsShares);
    // Only the texts that this design prints in this output are asked for.
    const printed = mnemoCodeCardTexts(mnemoCodeCardOutput(this.#pageSize.value));
    for (const key of COPY_KEYS)
      required<HTMLElement>(`#mnemocode-card-text-${key}-field`).hidden = !printed.includes(key);
  }

  /** What the export saves, in the file chosen, for `layout`. */
  #outputText(
    layout: MnemoCodeCardOutput | "qr",
    separate: boolean,
    printsShares: boolean,
  ): string {
    const format = this.#fileFormat.value;
    const file = { pdf: "PDF", png: "PNG image", jpg: "JPEG image" }[format] ?? "PDF";
    const corners =
      format === "png"
        ? " The corners outside the rounded edge of a card are transparent."
        : format === "jpg"
          ? " The corners outside the rounded edge of a card are white."
          : "";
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
}
