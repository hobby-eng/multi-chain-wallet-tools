import { HIDDEN_QR_NOTE } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
import { MnemoCodeDownload } from "./recovery-mnemocode-download.js";
import {
  CARD_QR_CHOICES,
  cardQrChoice,
  cardTemplates,
  MnemoCodeCardExporter,
  MNEMOCODE_CARD_FILE_FORMATS,
  MNEMOCODE_CARD_PAGE_SIZES,
  MNEMOCODE_SAMPLE_WORD_COUNTS,
  mnemoCodeCardOutput,
  mnemoCodeShareCardLayout,
  mnemoCodeCardSavedNote,
  mnemoCodeCardTexts,
  mnemoCodeFormatHasCards,
  PROFILE_FIELDS,
  QR_PNG_AS_PRINTED,
  qrImageName,
  SHEET_PLAN_TEXT,
  SHEET_QR_HOLDS,
  shareFormatHasCards,
  wipeQrImages,
  type MnemoCodeCardCopy,
  type MnemoCodeCardCopyKey,
  type MnemoCodeCardFile,
  type MnemoCodeCardProfile,
  type MnemoCodeCardTemplate,
  type PrintedQr,
} from "@ckd/recovery-backup/mnemocode-cards.js";
import { whenMnemoCodeLoaded } from "@ckd/recovery-backup/mnemocode-engine.js";
import { SHARE_FORMAT_NAMES } from "@ckd/recovery-backup/mnemocode-facts.js";
import { mnemoCodeDatesFor, type MnemoCodeMode } from "@ckd/recovery-backup/mnemocode.js";
import { mnemoCodeSelfTest } from "./recovery-mnemocode-self-test.js";
import { latestShares } from "./recovery-mnemocode-share-store.js";
import { required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";
import type { RecoveryFeature } from "./recovery-feature.js";
import { InputRevision } from "./recovery-input-revision.js";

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

/** Said when any input of an export changes before its file is ready. */
const STALE_EXPORT =
  "The source or settings changed while the cards were drawn, so nothing was saved. Start the export again.";

/** Bound raw input before MnemoCode reads it, which checks each text by its own rules. */
function boundedCardText(field: HTMLInputElement): string {
  const value = field.value;
  if (value.length > MAX_CARD_TEXT) throw new Error("Card text exceeds the 1 MiB safety limit.");
  return value;
}

function fillSelect(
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

/** Lets the browser show the progress text before rendering occupies the thread. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    globalThis.requestAnimationFrame(() => globalThis.setTimeout(resolve, 0));
  });
}

function installMnemoCodeCards(context: RecoveryFeatureContext): void {
  // The cards' known answers, the heir sheet's and the share cards' among them.
  mnemoCodeSelfTest.addCards();
  /** The phrase above, with the mode and dates of Encode, as its cards print it. */
  const phraseCard = () => {
    const mode = required<HTMLSelectElement>("#mnemocode-encode-mode").value as MnemoCodeMode;
    const dates = required<HTMLTextAreaElement>("#mnemocode-encode-dates").value;
    const format = required<HTMLSelectElement>("#mnemocode-encode-format").value;
    if (!mnemoCodeFormatHasCards(format))
      throw new Error("Select a color or Unicode representation to print cards.");
    return {
      mnemonic: context.readMnemonic("mnemocode", "#mnemocode-source"),
      mode,
      dates: mnemoCodeDatesFor(mode, dates),
      format,
    };
  };
  const exporter = new MnemoCodeCardExporter();
  /** MnemoCode's designs, once it is loaded. */
  let templates: readonly MnemoCodeCardTemplate[] = [];
  const section = required<HTMLDetailsElement>("#mnemocode-cards-section");
  const representation = required<HTMLSelectElement>("#mnemocode-encode-format");
  // The shares of a split, as a choice of their own; absent from a build without SSKR.
  const sharesChoice = document.querySelector<HTMLInputElement>("#mnemocode-card-source-shares");
  const phraseChoice = document.querySelector<HTMLInputElement>("#mnemocode-card-source-phrase");
  // Shares in colors or in Unicode codes print as cards, one code to a card, or one QR card each
  // (MnemoCode's export/sskr-render.ts); word numbers, Bytewords and the UR have none.
  const shareQr = document.querySelector<HTMLInputElement>("#mnemocode-card-share-qr");
  const synchronizeVisibility = (): void => {
    const phraseCards = mnemoCodeFormatHasCards(representation.value);
    const shares = latestShares.shares;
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
    const printsShares = sharesChoice?.checked === true;
    const shareQrRow = document.querySelector<HTMLElement>("#mnemocode-card-share-qr-row");
    if (shareQrRow !== null) shareQrRow.hidden = !printsShares;
    // As MnemoCode's share commands: share cards take no collection title, and each sheet's QR
    // code holds its own share.
    required<HTMLElement>("#mnemocode-card-title-row").hidden = printsShares;
    required<HTMLElement>("#mnemocode-card-qr-text").textContent =
      `${printsShares ? "Each sheet's QR code holds its own share" : `The QR code holds ${SHEET_QR_HOLDS}`}. ` +
      QR_PNG_AS_PRINTED;
    if (shareQr !== null && sharesChoice?.checked !== true) shareQr.checked = false;
    section.hidden = !phraseCards && shares === undefined;
    // A hidden section is also closed, so it never reopens with stale choices.
    if (section.hidden) section.open = false;
  };
  representation.addEventListener("change", synchronizeVisibility);
  sharesChoice?.addEventListener("change", synchronizeVisibility);
  phraseChoice?.addEventListener("change", synchronizeVisibility);
  latestShares.onChange(synchronizeVisibility);
  synchronizeVisibility();
  const template = required<HTMLSelectElement>("#mnemocode-card-template");
  const pageSize = required<HTMLSelectElement>("#mnemocode-card-page-size");
  fillSelect(pageSize, MNEMOCODE_CARD_PAGE_SIZES);
  const orientation = required<HTMLSelectElement>("#mnemocode-card-orientation");
  // The choice left to MnemoCode: on a sheet its plan turns it, in its own order of preference.
  const plannedOrientation = required<HTMLOptionElement>(
    '#mnemocode-card-orientation option[value=""]',
  );
  const fileFormat = required<HTMLSelectElement>("#mnemocode-card-file-format");
  fillSelect(fileFormat, MNEMOCODE_CARD_FILE_FORMATS);
  // As MnemoCode's QR question: none, an ordinary QR, or one whose visible text is the printed
  // contact and whose hidden bytes keep the record (MnemoCode docs/HIDDEN_QR.md), on the sheets,
  // on them and in a PNG file, or in a PNG file only.
  const qr = required<HTMLSelectElement>("#mnemocode-card-qr");
  qr.replaceChildren(...CARD_QR_CHOICES.map((choice) => new Option(choice.label, choice.id)));
  const hiddenQrNote = required<HTMLElement>("#mnemocode-card-qr-hidden-note");
  hiddenQrNote.textContent = `${HIDDEN_QR_NOTE} The contact is the vCard of the card's details: invented ones, or your own.`;
  const title = required<HTMLInputElement>("#mnemocode-card-title");
  const outputNote = required<HTMLElement>("#mnemocode-card-output-note");
  const synchronizeOutput = (): void => {
    const printsShares = sharesChoice?.checked === true;
    const layout = printsShares
      ? mnemoCodeShareCardLayout(pageSize.value, shareQr?.checked === true ? "qr" : undefined)
      : mnemoCodeCardOutput(pageSize.value);
    const separate = layout === "individual";
    // A QR code is printed on a sheet only; separate cards and QR cards take none there.
    const sheets = !separate && layout !== "qr";
    for (const option of qr.options) {
      const choice = cardQrChoice(option.value);
      option.disabled = choice.sheet && !sheets;
    }
    if (qr.selectedOptions.item(0)?.disabled === true) qr.value = CARD_QR_CHOICES[0]?.id ?? "";
    hiddenQrNote.hidden = !cardQrChoice(qr.value).hidden;
    // As MnemoCode's design question: separate cards are made in the business card designs only.
    for (const [index, design] of templates.entries()) {
      const option = template.options.item(index);
      if (option !== null) option.disabled = separate && !design.separateCards;
    }
    if (template.selectedOptions.item(0)?.disabled === true) {
      const first = templates.find((design) => design.separateCards);
      if (first !== undefined) template.value = first.id;
    }
    plannedOrientation.textContent = separate
      ? "The design's own"
      : `Whichever fills the sheet best · ${SHEET_PLAN_TEXT}`;
    const file = { pdf: "PDF", png: "PNG image", jpg: "JPEG image" }[fileFormat.value] ?? "PDF";
    const corners =
      fileFormat.value === "png"
        ? " The corners outside the rounded edge of a card are transparent."
        : fileFormat.value === "jpg"
          ? " The corners outside the rounded edge of a card are white."
          : "";
    outputNote.textContent =
      layout === "qr"
        ? fileFormat.value === "pdf"
          ? "Each share is printed whole as a QR card; the cards are saved together in one PDF."
          : `Each whole-share QR card is saved as its own ${file}, all in one ZIP file.${corners}`
        : separate
          ? `Every card is saved as its own numbered ${file}, all in one ZIP file.${corners}`
          : printsShares
            ? fileFormat.value === "pdf"
              ? "One collection sheet per share, saved together in one PDF."
              : `One collection sheet per share, saved as ${file} files in one ZIP file.`
            : `All cards are placed on one sheet, saved as one ${file}.`;
    // Only the texts that this design prints in this output are asked for.
    const printed = mnemoCodeCardTexts(mnemoCodeCardOutput(pageSize.value));
    for (const key of COPY_KEYS)
      required<HTMLElement>(`#mnemocode-card-text-${key}-field`).hidden = !printed.includes(key);
  };
  pageSize.addEventListener("change", synchronizeOutput);
  fileFormat.addEventListener("change", synchronizeOutput);
  template.addEventListener("change", synchronizeOutput);
  sharesChoice?.addEventListener("change", synchronizeOutput);
  phraseChoice?.addEventListener("change", synchronizeOutput);
  shareQr?.addEventListener("change", synchronizeOutput);
  qr.addEventListener("change", synchronizeOutput);
  representation.addEventListener("change", synchronizeOutput);
  latestShares.onChange(synchronizeOutput);
  synchronizeOutput();
  // The designs are MnemoCode's, in its own order, read once it is loaded.
  whenMnemoCodeLoaded((binding) => {
    templates = cardTemplates(binding);
    fillSelect(
      template,
      templates.map(({ id, name }, index) => ({ id, label: `${index + 1} · ${name}` })),
    );
    synchronizeOutput();
  });

  const ownDetails = required<HTMLInputElement>("#mnemocode-card-own-details");
  const ownDetailsFields = required<HTMLElement>("#mnemocode-card-profile");
  const synchronizeOwnDetails = (): void => {
    ownDetailsFields.hidden = !ownDetails.checked;
  };
  ownDetails.addEventListener("change", synchronizeOwnDetails);
  synchronizeOwnDetails();

  const status = required<HTMLElement>("#mnemocode-cards-status");
  const qrImages = required<HTMLElement>("#mnemocode-cards-qr-images");
  /** The QR images offered to save, each wiped once saved or forgotten. */
  let offeredQr: readonly PrintedQr[] = [];
  let activeCurrent: (() => boolean) | undefined;
  const forgetQrImages = (): void => {
    wipeQrImages(offeredQr);
    offeredQr = [];
    qrImages.replaceChildren();
    qrImages.hidden = true;
  };
  const inputs = new InputRevision(section, () => {
    forgetQrImages();
    status.classList.remove("warning");
    status.textContent = activeCurrent === undefined ? "" : STALE_EXPORT;
  });
  for (const selector of [
    "#mnemocode-source",
    "#mnemocode-encode-mode",
    "#mnemocode-encode-dates",
    "#mnemocode-encode-format",
  ])
    inputs.watch(required(selector));
  inputs.bindPageLifetime();
  latestShares.onChange(() => {
    exporter.forgetDetails();
    inputs.revise();
  });
  // A settings edit invalidates output; a changed backup source forgets the invented identity.
  required<HTMLTextAreaElement>("#mnemocode-source").addEventListener("input", () =>
    exporter.forgetDetails(),
  );
  document.addEventListener("recovery-source-change", (event) => {
    if (event instanceof CustomEvent && event.detail === "mnemocode") {
      exporter.forgetDetails();
      inputs.revise();
    }
  });
  document.querySelector("#clear-all")?.addEventListener("click", () => exporter.forgetDetails());
  window.addEventListener("pagehide", () => exporter.forgetDetails());
  // Sample cards: public test data only, so they are drawn without the phrase above.
  const sampleWords = required<HTMLSelectElement>("#mnemocode-card-sample-words");
  fillSelect(
    sampleWords,
    MNEMOCODE_SAMPLE_WORD_COUNTS.map((words) => ({ id: String(words), label: `${words} words` })),
  );
  const sampleButton = required<HTMLButtonElement>("#mnemocode-card-sample");
  const button = required<HTMLButtonElement>("#export-mnemocode-cards");
  const refreshButtons = (): void => {
    const disabled = !context.jobs.ready || context.jobs.runningJob !== null;
    button.disabled = disabled;
    sampleButton.disabled = disabled;
  };
  context.jobs.onChange((change) => {
    if (change === "ready" && !context.jobs.ready) inputs.revise();
    refreshButtons();
  });
  refreshButtons();

  /** Read every setting and the selected source before the first asynchronous turn. */
  const captureRender = (sample: boolean): (() => MnemoCodeCardFile) => {
    const settings = {
      template: template.value,
      pageSize: pageSize.value,
      orientation: orientation.value,
      qr: cardQrChoice(qr.value),
      fileFormat: fileFormat.value,
      // Hidden fields are ignored, so unticking the box returns to the invented details.
      profile: ownDetails.checked ? profile() : {},
      copy: ownDetails.checked ? ownCopy() : {},
    };
    if (sample) {
      const request = {
        ...settings,
        template: required<HTMLInputElement>("#mnemocode-card-sample-all").checked
          ? ""
          : settings.template,
        words: Number(sampleWords.value),
        title: title.value,
      };
      return () => exporter.renderSamples(request);
    }
    const shares = sharesChoice?.checked === true ? latestShares.shares : undefined;
    if (shares !== undefined) {
      const request = {
        ...settings,
        records: [...shares.records],
        shareFormat: shares.form,
        ...(shareQr?.checked === true ? { layout: "qr" as const } : {}),
      };
      return () => exporter.renderShares(request);
    }
    const request = { ...settings, ...phraseCard(), title: title.value };
    return () => exporter.render(request);
  };

  /** Saves the file and offers its QR images; false where it offered none, which are then wiped. */
  const publish = (file: MnemoCodeCardFile, sample: boolean, current: () => boolean): boolean => {
    if (!current()) return false;
    MnemoCodeDownload.bytes(file.bytes, file.mimeType, file.fileName);
    if (!current()) return false;
    status.textContent = sample
      ? `Saved ${file.fileName}: sample cards with a random sample phrase.`
      : mnemoCodeCardSavedNote(file);
    if (sample) return false;
    offeredQr = file.qrCodes ?? [];
    qrImages.replaceChildren(...offeredQr.map((code) => qrImageButton(code, current)));
    qrImages.hidden = qrImages.childElementCount === 0;
    return true;
  };

  const start = (sample: boolean): void => {
    // A refused second press must not replace the first job's input capture or status.
    if (!context.jobs.ready || context.jobs.runningJob !== null) return;
    const current = inputs.capture();
    void context.jobs
      .runHeavy(sample ? "MnemoCode sample cards" : "A MnemoCode card export", async () => {
        activeCurrent = current;
        forgetQrImages();
        status.classList.remove("warning");
        status.textContent = sample ? "Drawing sample cards…" : "Rendering cards…";
        try {
          const render = captureRender(sample);
          await nextFrame();
          if (!current()) return;
          const file = render();
          let offered = false;
          try {
            offered = publish(file, sample, current);
          } finally {
            file.bytes.fill(0);
            if (!offered) wipeQrImages(file.qrCodes);
          }
        } finally {
          activeCurrent = undefined;
        }
      })
      .catch((cause: unknown) => {
        if (!current()) return;
        status.classList.add("warning");
        status.textContent =
          cause instanceof Error
            ? cause.message
            : sample
              ? "Sample cards failed."
              : "Card export failed.";
      });
  };
  sampleButton.addEventListener("click", () => start(true));
  button.addEventListener("click", () => start(false));
}

/**
 * A button that saves MnemoCode's PNG image of a QR code the choice asks for as a file, as its
 * command line saves qr-code.png beside the cards. Once saved, the image is wiped and the button
 * says so.
 */
function qrImageButton(code: PrintedQr, current: () => boolean): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "secondary compact";
  button.textContent =
    code.reference === "cards"
      ? "Save the QR code image (PNG)"
      : `Save the QR code image of share ${code.reference} (PNG)`;
  button.addEventListener("click", () => {
    if (!current()) return;
    const name = qrImageName(code.reference);
    try {
      MnemoCodeDownload.bytes(code.png, "image/png", name);
    } finally {
      code.png.fill(0);
    }
    button.disabled = true;
    button.textContent = `Saved ${name}`;
  });
  return button;
}

/** Browser feature adapter; the library remains the authority for the logical card-text limit. */
export class MnemoCodeCardsFeature implements RecoveryFeature {
  /** Keep input intact; capture validates the library's rules before reading a private source. */
  install(context: RecoveryFeatureContext): void {
    const fields = [
      ...PROFILE_FIELDS.map((field) => required<HTMLInputElement>(`#mnemocode-card-${field}`)),
      ...Object.values(COPY_FIELDS).map((selector) => required<HTMLInputElement>(selector)),
    ];
    // Native maxlength counts UTF-16 units and silently truncates text before validation.
    for (const field of fields) field.removeAttribute("maxlength");
    installMnemoCodeCards(context);
  }
}

/** Compatibility entry consumed by the recovery feature composition. */
export const recoveryFeature: RecoveryFeature = new MnemoCodeCardsFeature();
