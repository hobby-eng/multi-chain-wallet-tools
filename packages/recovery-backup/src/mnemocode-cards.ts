// MnemoCode's cards as the Deriver saves them: a backup's codes printed on one sheet or on separate
// cards in one of MnemoCode's designs, the cards of a set of shares, and sample cards, as PDF or as
// images. MnemoCode's WebAssembly draws them (CardExport, CardSession, CardDocuments); this module
// turns its documents into the one file the page saves, a PDF, an image or a ZIP of them.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { ZipArchive } from "@ckd/export/zip-archive.js";
import type { CardExport, CardPlan } from "@ckd/mnemocode-wasm/mnemocode.js";
import { mnemocode, type MnemoCodeBinding } from "./mnemocode-engine.js";
import { encodeMnemoCode, type MnemoCodeDates, type MnemoCodeMode } from "./mnemocode.js";
import type { ShareFormat } from "./mnemocode-facts.js";

/** One of MnemoCode's card designs. */
export interface MnemoCodeCardTemplate {
  readonly id: string;
  readonly name: string;
  /** Whether it draws separate cards as well as sheets. */
  readonly separateCards: boolean;
}

/** The designs of this page's MnemoCode, in its order. */
export function cardTemplates(binding: MnemoCodeBinding): readonly MnemoCodeCardTemplate[] {
  return Array.from({ length: binding.cardDesignCount() }, (_, at) => {
    using design = binding.cardDesign(at);
    return {
      id: design?.id ?? "",
      name: design?.name ?? "",
      separateCards: design?.drawsSeparateCards ?? false,
    };
  });
}

/** MnemoCode's page sizes, its default first, as the page names them. */
export const MNEMOCODE_CARD_PAGE_SIZES = Object.freeze([
  { id: "a6", label: "A6 sheet · 148 × 105 mm" },
  { id: "a5", label: "A5 sheet · 148 × 210 mm" },
  { id: "a4", label: "A4 sheet · 210 × 297 mm" },
  { id: "business", label: "Separate business cards · 90 × 50 mm" },
] as const);

/** The page size where none is chosen: MnemoCode's sheet. */
const DEFAULT_PAGE_SIZE = "a6";
/** The name of a card file of `pageSize`. */
const cardsName = (pageSize: string | undefined): string =>
  `cards-${pageSize === undefined || pageSize === "" ? DEFAULT_PAGE_SIZE : pageSize}`;

/** The resolution of MnemoCode's card images. */
const IMAGE_DPI = 300;
/** The file formats of a card export, with their labels: PDF, or PNG and JPEG images at 300 dpi. */
export const MNEMOCODE_CARD_FILE_FORMATS = Object.freeze([
  { id: "pdf", label: "PDF document" },
  { id: "png", label: `PNG image · ${IMAGE_DPI} dpi · transparent corners` },
  { id: "jpg", label: `JPEG image · ${IMAGE_DPI} dpi · white corners` },
] as const);
export type MnemoCodeCardFileFormat = (typeof MNEMOCODE_CARD_FILE_FORMATS)[number]["id"];

/** The lengths of a sample phrase. */
export const MNEMOCODE_SAMPLE_WORD_COUNTS = Object.freeze([12, 15, 18, 21, 24] as const);

/**
 * Where a card export puts the QR code, as MnemoCode's menu asks it after the card questions: none,
 * an ordinary one or one with hidden data (MnemoCode docs/HIDDEN_QR.md), printed on the sheets
 * only, on them and saved as a PNG file too, or only in a PNG file.
 */
export interface CardQrChoice {
  readonly id: string;
  /** One line, as the menu lists it. */
  readonly label: string;
  /** Printed on the sheets. */
  readonly sheet: boolean;
  /** The record kept behind the contact that ordinary scanners show. */
  readonly hidden: boolean;
  /** Saved as a PNG file too. */
  readonly png: boolean;
}

/** No QR code: the first choice, and the one an unknown id gives. */
const NO_QR: CardQrChoice = Object.freeze({
  id: "none",
  label: "No QR code",
  sheet: false,
  hidden: false,
  png: false,
});

/** The QR choices in MnemoCode's order, no QR first. */
export const CARD_QR_CHOICES: readonly CardQrChoice[] = Object.freeze([
  NO_QR,
  ...[
    { id: "cards", label: "Ordinary · only in the cards", sheet: true, hidden: false, png: false },
    {
      id: "cards-png",
      label: "Ordinary · in the cards and as a PNG file",
      sheet: true,
      hidden: false,
      png: true,
    },
    { id: "png", label: "Ordinary · only as a PNG file", sheet: false, hidden: false, png: true },
    {
      id: "hidden-cards",
      label: "With hidden data · only in the cards",
      sheet: true,
      hidden: true,
      png: false,
    },
    {
      id: "hidden-cards-png",
      label: "With hidden data · in the cards and as a PNG file",
      sheet: true,
      hidden: true,
      png: true,
    },
    {
      id: "hidden-png",
      label: "With hidden data · only as a PNG file",
      sheet: false,
      hidden: true,
      png: true,
    },
  ].map((choice) => Object.freeze(choice)),
]);

/** The QR choice `id`; no QR for an id of none. */
export function cardQrChoice(id: string): CardQrChoice {
  return CARD_QR_CHOICES.find((choice) => choice.id === id) ?? NO_QR;
}

/** The name MnemoCode's command line gives a QR code image: share-2-qr-code.png for a share. */
export function qrImageName(reference: PrintedQr["reference"]): string {
  return reference === "cards" ? "qr-code.png" : `share-${reference}-qr-code.png`;
}

/** How MnemoCode plans a sheet when no orientation is chosen. */
export const SHEET_PLAN_TEXT = "at least three rows, the largest cards";

/** The person's details a card may print, as MnemoCode names them. */
export const PROFILE_FIELDS = Object.freeze([
  "name",
  "role",
  "company",
  "email",
  "phone",
  "website",
  "location",
] as const);
/**
 * The person's details a card prints, by MnemoCode's field names; a missing field prints nothing.
 */
export type MnemoCodeCardProfile = Partial<Record<(typeof PROFILE_FIELDS)[number], string>>;

/** The texts of a design, as MnemoCode names them; "-" hides a line. */
export type MnemoCodeCardCopyKey =
  "studioName" | "slogan" | "subtitle" | "footer" | "referenceLabel";
/** The texts of a card design that replace MnemoCode's own; `-` hides a line. */
export type MnemoCodeCardCopy = Partial<Record<MnemoCodeCardCopyKey, string>>;

/** Whether a card export is one sheet (`collection`) or separate cards (`individual`). */
export type MnemoCodeCardOutput = "collection" | "individual";
/** The representations that print as cards. */
export type MnemoCodeCardFormat = "unicode" | "colors" | "colors-unicode";

/** A business card size gives separate cards; a sheet size one sheet. */
export function mnemoCodeCardOutput(pageSize: string | undefined): MnemoCodeCardOutput {
  return pageSize === "business" ? "individual" : "collection";
}

/** How share cards are laid out: a whole-share QR card each, or as the page size says. */
export function mnemoCodeShareCardLayout(
  pageSize: string | undefined,
  layout?: "qr",
): MnemoCodeCardOutput | "qr" {
  return layout ?? mnemoCodeCardOutput(pageSize);
}

/** The texts a design prints in `output`: its sheet's lines, or a separate card's reference. */
export function mnemoCodeCardTexts(output: MnemoCodeCardOutput): readonly MnemoCodeCardCopyKey[] {
  return output === "collection"
    ? ["studioName", "slogan", "subtitle", "footer"]
    : ["referenceLabel"];
}

/** Whether a phrase written as `format` prints as cards: colours, or Unicode codes on colours. */
export function mnemoCodeFormatHasCards(format: string): format is MnemoCodeCardFormat {
  return format === "unicode" || format === "colors" || format === "colors-unicode";
}

/** Whether shares written as `form` print as cards. */
export function shareFormatHasCards(form: ShareFormat): boolean {
  return form === "unicode" || form === "colors" || form === "colors-unicode";
}

/** What every export takes. */
export interface CardSettings {
  readonly template: string;
  readonly pageSize?: string | undefined;
  readonly orientation?: string | undefined;
  readonly qr: CardQrChoice;
  readonly fileFormat: string;
  readonly profile?: MnemoCodeCardProfile;
  readonly copy?: MnemoCodeCardCopy;
  readonly title?: string;
}

export interface MnemoCodeCardRequest extends CardSettings {
  readonly mnemonic: string;
  readonly mode: MnemoCodeMode;
  readonly dates: MnemoCodeDates;
  readonly format: MnemoCodeCardFormat;
}

export interface MnemoCodeShareCardRequest extends CardSettings {
  /** The shares as SSKR UR records. */
  readonly records: readonly string[];
  /** The number the page shows over each share, where one is left out; otherwise from 1. */
  readonly numbers?: readonly number[] | undefined;
  readonly shareFormat: ShareFormat;
  readonly layout?: "qr";
}

export interface MnemoCodeSampleRequest extends CardSettings {
  readonly words: number;
}

/** A QR code that the page saves as a PNG file, as the QR choice asks; the page wipes its image. */
export interface PrintedQr {
  readonly reference: "cards" | number;
  /** MnemoCode's PNG of the QR code, exactly as the sheets print it. */
  readonly png: Uint8Array;
}

/** Wipes the images of `codes`. */
export function wipeQrImages(codes: readonly PrintedQr[] | undefined): void {
  for (const code of codes ?? []) code.png.fill(0);
}

/**
 * The PNG of the QR code that `choice` saves: the one the sheets print, exactly as printed, where
 * they print one; otherwise one of `payload` alone, behind the contact the cards of `exporter`
 * print where the choice hides the record (MnemoCode keeps that contact in the card session).
 */
function qrPngOf(
  choice: CardQrChoice,
  exporter: CardExport,
  printed: Uint8Array | undefined,
  payload: () => string,
): Uint8Array {
  if (printed !== undefined) return printed;
  return choice.hidden ? exporter.hiddenQrPng(payload()) : mnemocode().qrPng(payload());
}

/** A card export ready to save: one PDF or image, or a ZIP of several, with what it holds. */
export interface MnemoCodeCardFile {
  readonly fileName: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
  /** The documents in the file. */
  readonly cards: number;
  /** Whether the file holds shares. */
  readonly shares: boolean;
  /** The QR codes saved as PNG files; none where the choice asks for no file. */
  readonly qrCodes?: readonly PrintedQr[];
}

const KEEP_PRIVATE = "keep the file and the prints private.";

/** The note shown once a card file is saved: what it holds and how to keep it. */
export function mnemoCodeCardSavedNote(file: MnemoCodeCardFile): string {
  const zip = file.mimeType === "application/zip";
  const saved = zip
    ? `Saved ${file.fileName} with ${file.cards} documents.`
    : `Saved ${file.fileName}. Print it at 100% size.`;
  const keeping = file.shares
    ? `Each share's cards restore that share only; keep the shares apart, and ${KEEP_PRIVATE}`
    : zip
      ? `Every card is needed for recovery; ${KEEP_PRIVATE}`
      : `The printed codes can restore the wallet; ${KEEP_PRIVATE}`;
  return `${saved} ${keeping}`;
}

type Documents = ReturnType<InstanceType<MnemoCodeBinding["CardExport"]>["preview"]>;

const MIME = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg" } as const;

/** The documents as files: each PDF, or each page as an image. */
function files(documents: Documents, format: string): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (let at = 0; at < documents.count; at++) {
    const name = documents.name(at);
    if (format === "pdf") {
      out.set(`${name}.pdf`, documents.pdf(at));
      continue;
    }
    const pages = documents.pageCount(at);
    for (let page = 0; page < pages; page++)
      out.set(
        `${name}${pages === 1 ? "" : `-${page + 1}`}.${format}`,
        documents.image(at, page, format),
      );
  }
  return out;
}

/**
 * One file of `parts`, named `name` as MnemoCode's command line names a card file (cards-a6.pdf):
 * the file itself where there is one, or a ZIP of them.
 */
function oneFile(
  parts: Map<string, Uint8Array>,
  format: string,
  name: string,
  shares: boolean,
  qrCodes?: readonly PrintedQr[],
): MnemoCodeCardFile {
  const extras = qrCodes === undefined || qrCodes.length === 0 ? {} : { qrCodes };
  const [only] = parts;
  if (parts.size === 1 && only !== undefined) {
    const [, bytes] = only;
    return {
      fileName: `${name}.${format}`,
      mimeType: MIME[format as keyof typeof MIME] ?? MIME.pdf,
      bytes,
      cards: 1,
      shares,
      ...extras,
    };
  }
  try {
    return {
      fileName: `${name}.zip`,
      mimeType: "application/zip",
      bytes: ZipArchive.pack(Object.fromEntries(parts)),
      cards: parts.size,
      shares,
      ...extras,
    };
  } finally {
    for (const bytes of parts.values()) bytes.fill(0);
  }
}

/** The cards of a backup as planned, with the export that planned them and their key. */
interface PlannedCards {
  readonly key: string;
  readonly exporter: CardExport;
  readonly plan: CardPlan;
}

/**
 * The card exports of one working session: the details MnemoCode invents for a design (a person
 * and an employer) are chosen once and kept across exports until forgotten, so that every file
 * shows the same cards. The cards of a backup, decoys included, are planned once and kept while the
 * same backup is saved again in the same design, so that its PDF and its images show the same
 * cards; only a SHA-256 of the backup and the settings tells it.
 */
export class MnemoCodeCardExporter {
  #session: InstanceType<MnemoCodeBinding["CardSession"]> | undefined;
  #planned: PlannedCards | undefined;

  /** Forgets the invented details and the planned cards: the next export makes new ones. */
  forgetDetails(): void {
    this.#forgetPlan();
    this.#session?.free();
    this.#session = undefined;
  }

  #forgetPlan(): void {
    const planned = this.#planned;
    this.#planned = undefined;
    planned?.plan.free();
    planned?.exporter.free();
  }

  #export(settings: CardSettings) {
    const binding = mnemocode();
    const { sheet, hidden } = settings.qr;
    const exporter = new binding.CardExport(
      settings.template === "" ? undefined : settings.template,
      settings.pageSize === "" ? undefined : settings.pageSize,
      settings.orientation === "" ? undefined : settings.orientation,
      sheet && !hidden,
    );
    try {
      if (sheet && hidden) exporter.setHiddenQr(true);
      this.#session ??= new binding.CardSession();
      exporter.useSession(this.#session);
      for (const [field, value] of Object.entries(settings.profile ?? {}))
        if (value !== undefined && value !== "") exporter.setDetail(field, value);
      for (const [part, value] of Object.entries(settings.copy ?? {}))
        if (value !== undefined && value !== "") exporter.setText(part, value);
      if (settings.title !== undefined && settings.title.trim() !== "")
        exporter.setTitle(settings.title.trim());
      return exporter;
    } catch (cause) {
      exporter.free();
      throw cause;
    }
  }

  /** The cards of a seed phrase encoded in `format`, `mode` and `dates`. */
  render(request: MnemoCodeCardRequest): MnemoCodeCardFile {
    const encoded = encodeMnemoCode(request.mnemonic, request.mode, request.format, request.dates);
    const { exporter, plan } = this.#plan(request, encoded);
    const separate = mnemoCodeCardOutput(request.pageSize) === "individual";
    using documents = separate ? plan.separate() : plan.sheets();
    // The PNG file holds what the sheet's QR holds: the codes, without the extra cards.
    const qrCodes: PrintedQr[] = request.qr.png
      ? [
          {
            reference: "cards",
            png: qrPngOf(request.qr, exporter, plan.qrPng(), () => encoded.payload),
          },
        ]
      : [];
    try {
      return oneFile(
        files(documents, request.fileFormat),
        request.fileFormat,
        cardsName(request.pageSize),
        false,
        qrCodes,
      );
    } catch (cause) {
      wipeQrImages(qrCodes);
      throw cause;
    }
  }

  /** The plan of the cards of `encoded`, the one kept where the backup and the design are the same. */
  #plan(request: MnemoCodeCardRequest, encoded: ReturnType<typeof encodeMnemoCode>): PlannedCards {
    const { mnemonic: _mnemonic, dates: _dates, fileFormat: _fileFormat, ...design } = request;
    const key = bytesToHex(
      sha256(utf8ToBytes(JSON.stringify([design, encoded.payload, encoded.format, encoded.mode]))),
    );
    if (this.#planned?.key === key) return this.#planned;
    this.#forgetPlan();
    const exporter = this.#export(request);
    try {
      const plan = exporter.backup(encoded.payload, encoded.format, encoded.mode);
      this.#planned = { key, exporter, plan };
      return this.#planned;
    } catch (cause) {
      exporter.free();
      throw cause;
    }
  }

  /** The cards of a set of shares, each share's documents in the file. */
  renderShares(request: MnemoCodeShareCardRequest): MnemoCodeCardFile {
    using exporter = this.#export(request);
    const layout = mnemoCodeShareCardLayout(request.pageSize, request.layout);
    using cards = exporter.shares([...request.records], request.shareFormat, layout);
    const parts = new Map<string, Uint8Array>();
    const qrCodes: PrintedQr[] = [];
    try {
      for (let share = 0; share < cards.count; share++) {
        using documents = cards.documents(share);
        const number = request.numbers?.[share] ?? share + 1;
        for (const [name, bytes] of files(documents, request.fileFormat))
          parts.set(`share-${number}/${name}`, bytes);
        // The PNG file holds what a sheet's QR holds: the share as written, whatever the layout.
        if (request.qr.png)
          qrCodes.push({
            reference: number,
            png: qrPngOf(request.qr, exporter, cards.qrPng(share), () =>
              mnemocode().writeShare(request.records[share] ?? "", request.shareFormat),
            ),
          });
      }
      return oneFile(
        parts,
        request.fileFormat,
        `share-${cardsName(request.pageSize)}`,
        true,
        qrCodes,
      );
    } catch (cause) {
      for (const bytes of parts.values()) bytes.fill(0);
      wipeQrImages(qrCodes);
      throw cause;
    }
  }

  /** Sample cards of a random phrase of `words` words, of one design or of every design. */
  renderSamples(request: MnemoCodeSampleRequest): MnemoCodeCardFile {
    using exporter = this.#export(request);
    using documents = exporter.preview(request.words, request.template === "");
    return oneFile(
      files(documents, request.fileFormat),
      request.fileFormat,
      `sample-${cardsName(request.pageSize)}`,
      false,
    );
  }
}
