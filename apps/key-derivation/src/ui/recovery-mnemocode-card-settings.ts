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
import { SHARE_FORMAT_NAMES } from "@ckd/recovery-backup/mnemocode-facts.js";
import { latestShares } from "./recovery-mnemocode-share-store.js";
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

/**
 * Which cards an export prints: the phrase above, in a representation that has cards, or the
 * shares of the latest split or repair. The card section shows only while one of them can print.
 */
export class CardSource {
  readonly #section: HTMLDetailsElement;
  readonly #representation = required<HTMLSelectElement>("#mnemocode-encode-format");
  // The shares of a split, as a choice of their own; absent from a build without SSKR.
  readonly #shares = document.querySelector<HTMLInputElement>("#mnemocode-card-source-shares");
  readonly #phrase = document.querySelector<HTMLInputElement>("#mnemocode-card-source-phrase");
  // Shares in colors or in Unicode codes print as cards, one code to a card, or one QR card each
  // (MnemoCode's export/sskr-render.ts); word numbers, Bytewords and the UR have none.
  readonly #shareQr = document.querySelector<HTMLInputElement>("#mnemocode-card-share-qr");

  constructor(section: HTMLDetailsElement) {
    this.#section = section;
    const synchronize = (): void => this.#synchronize();
    for (const control of [this.#representation, this.#shares, this.#phrase])
      control?.addEventListener("change", synchronize);
    latestShares.onChange(synchronize);
    synchronize();
  }

  /** Calls `listener` after every change of the source: its choice, its form or the shares. */
  watch(listener: () => void): void {
    for (const control of [this.#representation, this.#shares, this.#phrase, this.#shareQr])
      control?.addEventListener("change", listener);
    latestShares.onChange(listener);
  }

  /** Whether the shares are printed rather than the phrase. */
  get printsShares(): boolean {
    return this.#shares?.checked === true;
  }

  /** Whether each share is printed whole as one QR card. */
  get sharesAsQr(): boolean {
    return this.#shareQr?.checked === true;
  }

  #synchronize(): void {
    const phraseCards = mnemoCodeFormatHasCards(this.#representation.value);
    const shares = latestShares.shares;
    const sharesChoice = this.#shares;
    const phraseChoice = this.#phrase;
    if (sharesChoice !== null && phraseChoice !== null) {
      const shareCards = shares !== undefined && shareFormatHasCards(shares.form);
      sharesChoice.disabled = !shareCards;
      const which = shares?.origin === "repair" ? "repaired shares" : "shares";
      required<HTMLElement>("#mnemocode-card-source-shares-note").textContent =
        shares === undefined
          ? "split the phrase into shares, or repair shares in Forgotten, first"
          : shareCards
            ? `${shares.records.length} ${which}, written as ${SHARE_FORMAT_NAMES[shares.form]}`
            : `${shares.records.length} ${which}, written as ${SHARE_FORMAT_NAMES[shares.form]}: shares in this form have no cards`;
      if (sharesChoice.disabled && sharesChoice.checked) phraseChoice.checked = true;
      phraseChoice.disabled = !phraseCards;
      if (phraseChoice.disabled && phraseChoice.checked && !sharesChoice.disabled)
        sharesChoice.checked = true;
    }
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
    this.#section.hidden = !phraseCards && shares === undefined;
    // A hidden section is also closed, so it never reopens with stale choices.
    if (this.#section.hidden) this.#section.open = false;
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
