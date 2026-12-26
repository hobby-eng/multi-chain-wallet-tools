import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { loadMnemoCode } from "../src/mnemocode-module.js";
import { mnemocode, type MnemoCodeBinding } from "../src/mnemocode-engine.js";
import {
  CARD_QR_CHOICES,
  cardQrChoice,
  cardTemplates,
  MnemoCodeCardExporter,
  mnemoCodeCardOutput,
  mnemoCodeCardSavedNote,
  mnemoCodeCardTexts,
  mnemoCodeFormatHasCards,
  mnemoCodeShareCardLayout,
  qrImageName,
  type MnemoCodeCardFile,
  shareFormatHasCards,
} from "../src/mnemocode-cards.js";
import { splitShares } from "../src/mnemocode-shares.js";

// Public BIP39 test phrase and MnemoCode's published date example only.
const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const DATES = "23-09-2026";

// Loaded while the file is read, before any test, with no hook's 10 s bound (AUD-038-BLD002).
const binding: MnemoCodeBinding = await loadMnemoCode();

const isPdf = (bytes: Uint8Array): boolean =>
  new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-";

/** The PNG of the first QR code a card file saves. */
const qrPng = (file: MnemoCodeCardFile): Uint8Array => file.qrCodes?.[0]?.png ?? new Uint8Array();

describe("MnemoCode card export in the Deriver", () => {
  it("lists MnemoCode's designs, those that draw separate cards marked", () => {
    const designs = cardTemplates(binding);
    expect(designs).toHaveLength(13);
    expect(designs.some((design) => design.separateCards)).toBe(true);
    expect(designs.some((design) => !design.separateCards)).toBe(true);
  });

  it("tells sheets from separate cards and which forms print as cards", () => {
    expect(mnemoCodeCardOutput("a6")).toBe("collection");
    expect(mnemoCodeCardOutput("business")).toBe("individual");
    expect(mnemoCodeShareCardLayout("a4", "qr")).toBe("qr");
    expect(mnemoCodeCardTexts("individual")).toEqual(["referenceLabel"]);
    expect(mnemoCodeFormatHasCards("colors")).toBe(true);
    expect(mnemoCodeFormatHasCards("english")).toBe(false);
    expect(shareFormatHasCards("unicode")).toBe(true);
    expect(shareFormatHasCards("ur")).toBe(false);
  });

  it("saves separate cards as numbered PNG images in one ZIP", () => {
    const exporter = new MnemoCodeCardExporter();
    const file = exporter.render({
      mnemonic: PHRASE,
      mode: "direct",
      dates: undefined,
      format: "colors",
      template: "business-it",
      pageSize: "business",
      qr: cardQrChoice("none"),
      fileFormat: "png",
    });
    expect(file.fileName).toBe("cards-business.zip");
    const names = Object.keys(unzipSync(file.bytes));
    // Eight codes, one a card, then at least one decoy.
    expect(names.length).toBeGreaterThan(8);
    expect(names.every((name) => name.endsWith(".png"))).toBe(true);
    exporter.forgetDetails();
  }, 120_000);

  it("shows the same cards, decoys included, in every file of the same backup", () => {
    const exporter = new MnemoCodeCardExporter();
    const request = {
      mnemonic: PHRASE,
      mode: "seedshift" as const,
      dates: DATES,
      format: "colors" as const,
      template: "business-it",
      pageSize: "business",
      qr: cardQrChoice("none"),
    };
    const pdf = unzipSync(exporter.render({ ...request, fileFormat: "pdf" }).bytes);
    const first = unzipSync(exporter.render({ ...request, fileFormat: "png" }).bytes);
    const second = unzipSync(exporter.render({ ...request, fileFormat: "png" }).bytes);
    expect(Object.keys(first)).toEqual(
      Object.keys(pdf).map((name) => name.replace(".pdf", ".png")),
    );
    for (const [name, bytes] of Object.entries(first)) expect(second[name]).toEqual(bytes);
    exporter.forgetDetails();
  }, 120_000);

  it("saves the cards of each share of a split", () => {
    const { records } = splitShares({
      phrase: PHRASE,
      mode: "direct",
      dates: undefined,
      threshold: 2,
      count: 3,
      form: "colors",
    });
    const file = new MnemoCodeCardExporter().renderShares({
      records,
      shareFormat: "colors",
      template: "business-it",
      pageSize: "a6",
      qr: cardQrChoice("none"),
      fileFormat: "pdf",
    });
    expect(file.shares).toBe(true);
    const names = Object.keys(unzipSync(file.bytes));
    expect(names.filter((name) => name.startsWith("share-1/")).length).toBeGreaterThan(0);
    expect(names.filter((name) => name.startsWith("share-3/")).length).toBeGreaterThan(0);
    expect(mnemoCodeCardSavedNote(file)).toMatch(/keep the shares apart/u);
    // A repair that leaves out the second share typed keeps the numbers shown over the others.
    const part = new MnemoCodeCardExporter().renderShares({
      records: [records[0]!, records[2]!],
      numbers: [1, 3],
      shareFormat: "colors",
      template: "business-it",
      pageSize: "a6",
      qr: cardQrChoice("cards-png"),
      fileFormat: "pdf",
    });
    const folders = Object.keys(unzipSync(part.bytes)).map((name) => name.split("/")[0]);
    expect(folders).toEqual(["share-1", "share-3"]);
    expect(part.qrCodes?.map((qr) => qr.reference)).toEqual([1, 3]);
    // A PNG file of each share's QR holds what its sheet prints, also where the sheet prints none.
    const request = {
      records,
      shareFormat: "colors",
      template: "business-it",
      pageSize: "a6",
      fileFormat: "pdf",
    } as const;
    const printed = new MnemoCodeCardExporter().renderShares({
      ...request,
      qr: cardQrChoice("cards-png"),
    }).qrCodes;
    const alone = new MnemoCodeCardExporter().renderShares({
      ...request,
      qr: cardQrChoice("png"),
    }).qrCodes;
    expect(printed?.map((code) => code.reference)).toEqual([1, 2, 3]);
    expect(alone).toEqual(printed);
    // With hidden data, each share behind the contact the cards print.
    const exporter = new MnemoCodeCardExporter();
    const hidden = exporter.renderShares({ ...request, qr: cardQrChoice("hidden-cards-png") });
    const hiddenAlone = exporter.renderShares({ ...request, qr: cardQrChoice("hidden-png") });
    for (const [at, code] of (hidden.qrCodes ?? []).entries()) {
      const contact = mnemocode().readQrPng(code.png);
      expect(contact).toMatch(/^BEGIN:VCARD/u);
      expect(mnemocode().readHiddenQrPng(code.png)).toBe(
        mnemocode().readQrPng(printed?.[at]?.png ?? new Uint8Array()),
      );
      const png = hiddenAlone.qrCodes?.[at]?.png ?? new Uint8Array();
      expect(mnemocode().readQrPng(png)).toBe(contact);
      expect(mnemocode().readHiddenQrPng(png)).toBe(mnemocode().readHiddenQrPng(code.png));
    }
    expect(hidden.qrCodes).toHaveLength(3);
    exporter.forgetDetails();
  }, 240_000);

  it("refuses a detail that MnemoCode does not print", () => {
    expect(() =>
      new MnemoCodeCardExporter().render({
        mnemonic: PHRASE,
        mode: "direct",
        dates: undefined,
        format: "colors",
        template: "business-it",
        pageSize: "a6",
        qr: cardQrChoice("none"),
        fileFormat: "pdf",
        profile: { name: "1234" },
      }),
    ).toThrow(/Latin letters/u);
  });
});

describe("the QR choice of a card export", () => {
  it("saves one sheet as a PDF, with its QR code as a PNG file, exactly as printed, where the choice asks for one", () => {
    const exporter = new MnemoCodeCardExporter();
    const request = {
      mnemonic: PHRASE,
      mode: "seedshift",
      dates: DATES,
      format: "colors",
      template: "business-it",
      pageSize: "a6",
      fileFormat: "pdf",
    } as const;
    const file = exporter.render({ ...request, qr: cardQrChoice("cards-png") });
    expect(file.fileName).toBe("cards-a6.pdf");
    expect(file.mimeType).toBe("application/pdf");
    expect(isPdf(file.bytes)).toBe(true);
    // MnemoCode's PNG of the sheet's QR, which its own QR reader reads back: the codes.
    const printed = qrPng(file);
    const payload = mnemocode().readQrPng(printed);
    expect(payload).toMatch(/^#[0-9A-F]{6}( #[0-9A-F]{6})+$/u);
    expect(mnemoCodeCardSavedNote(file)).toMatch(/^Saved cards-a6\.pdf\. Print it at 100% size\./u);
    expect(qrImageName("cards")).toBe("qr-code.png");
    // Only in the cards, the page saves no PNG file.
    expect(exporter.render({ ...request, qr: cardQrChoice("cards") }).qrCodes).toBeUndefined();
    expect(
      exporter.render({ ...request, qr: cardQrChoice("hidden-cards") }).qrCodes,
    ).toBeUndefined();
    // Only as a PNG file: the same QR code, which no sheet prints.
    expect(qrPng(exporter.render({ ...request, qr: cardQrChoice("png") }))).toEqual(printed);
    // With hidden data, ordinary scanners show the contact the cards print and MnemoCode reads the
    // codes behind it: the same in the PNG of the sheet's QR and in a PNG alone, since the card
    // session keeps the contact.
    const hidden = qrPng(exporter.render({ ...request, qr: cardQrChoice("hidden-cards-png") }));
    const contact = mnemocode().readQrPng(hidden);
    expect(contact).toMatch(/^BEGIN:VCARD/u);
    expect(mnemocode().readHiddenQrPng(hidden)).toBe(payload);
    const alone = qrPng(exporter.render({ ...request, qr: cardQrChoice("hidden-png") }));
    expect(mnemocode().readQrPng(alone)).toBe(contact);
    expect(mnemocode().readHiddenQrPng(alone)).toBe(payload);
    exporter.forgetDetails();
    // Six renders of the sheet's PDF, about a second each on a quiet machine: the default 20 s
    // failed on a busy one (AUD-038-BLD002), so the case has the bound of the other card renders.
  }, 120_000);

  it("lists the seven QR choices of MnemoCode's menu, each on one line", () => {
    expect(CARD_QR_CHOICES.map((choice) => choice.id)).toEqual([
      "none",
      "cards",
      "cards-png",
      "png",
      "hidden-cards",
      "hidden-cards-png",
      "hidden-png",
    ]);
    for (const choice of CARD_QR_CHOICES) expect(choice.label).not.toMatch(/\n/u);
    expect(cardQrChoice("unknown")).toBe(CARD_QR_CHOICES[0]);
    expect(qrImageName(2)).toBe("share-2-qr-code.png");
  });
});
