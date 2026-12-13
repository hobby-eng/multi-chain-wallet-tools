// MnemoCode's card export on Encode: the cards of the phrase above or of the shares of a split,
// and sample cards, drawn by MnemoCode as one job at a time; the file is saved once and wiped, and
// the QR images the choice asks for are shown and offered apart. The settings are read from
// recovery-mnemocode-card-settings.ts once a press.
import { QR_IMAGE_CLASS, QrImageView } from "@ckd/ui/qr-image-view.js";
import { MnemoCodeDownload } from "./recovery-mnemocode-download.js";
import { backupSteps, type BackupFiles } from "./recovery-mnemocode-backup-steps.js";
import {
  MnemoCodeCardExporter,
  MNEMOCODE_SAMPLE_WORD_COUNTS,
  mnemoCodeCardSavedNote,
  mnemoCodeFormatHasCards,
  qrImageName,
  wipeQrImages,
  type MnemoCodeCardFile,
  type PrintedQr,
} from "@ckd/recovery-backup/mnemocode-cards.js";
import { mnemoCodeDatesFor, type MnemoCodeMode } from "@ckd/recovery-backup/mnemocode.js";
import { mnemoCodeSelfTest } from "./recovery-mnemocode-self-test.js";
import { latestShares } from "./recovery-mnemocode-share-store.js";
import {
  installSecretToggle,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";
import type { RecoveryFeature } from "./recovery-feature.js";
import { InputRevision } from "./recovery-input-revision.js";
import {
  CardOutput,
  CardSource,
  cardTextFields,
  fillSelect,
} from "./recovery-mnemocode-card-settings.js";

/** Said when any input of an export changes before its file is ready. */
const STALE_EXPORT =
  "The source or settings changed while the cards were drawn, so nothing was saved. Start the export again.";

/** Lets the browser show the progress text before rendering occupies the thread. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    globalThis.requestAnimationFrame(() => globalThis.setTimeout(resolve, 0));
  });
}

/** The phrase above, with the mode and dates of Encode, as its cards print it. */
function phraseCard(context: RecoveryFeatureContext) {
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
}

/**
 * The export of cards and of sample cards, one job at a time: any change of the source or the
 * settings while the cards are drawn saves nothing, and the QR images offered are wiped once saved
 * or forgotten.
 */
class CardExport {
  readonly #context: RecoveryFeatureContext;
  readonly #source: CardSource;
  readonly #output: CardOutput;
  readonly #exporter = new MnemoCodeCardExporter();
  readonly #status = required<HTMLElement>("#mnemocode-cards-status");
  /** The QR images with their Show control, which conceals them anew for each export. */
  readonly #qrSection = required<HTMLElement>("#mnemocode-cards-qr");
  readonly #qrImages = required<HTMLElement>("#mnemocode-cards-qr-images");
  // Sample cards: public test data only, so they are drawn without the phrase above.
  readonly #sampleWords = required<HTMLSelectElement>("#mnemocode-card-sample-words");
  readonly #sampleButton = required<HTMLButtonElement>("#mnemocode-card-sample");
  readonly #inputs: InputRevision;
  /** The QR images offered to save, each wiped once saved or forgotten. */
  #offeredQr: readonly OfferedQr[] = [];
  #activeCurrent: (() => boolean) | undefined;

  constructor(
    context: RecoveryFeatureContext,
    section: HTMLElement,
    source: CardSource,
    output: CardOutput,
  ) {
    this.#context = context;
    this.#source = source;
    this.#output = output;
    this.#inputs = new InputRevision(section, () => {
      this.#forgetQrImages();
      this.#status.classList.remove("warning");
      this.#status.textContent = this.#activeCurrent === undefined ? "" : STALE_EXPORT;
    });
    this.#watchSources();
    fillSelect(
      this.#sampleWords,
      MNEMOCODE_SAMPLE_WORD_COUNTS.map((words) => ({ id: String(words), label: `${words} words` })),
    );
    context.jobs.onChange((change) => {
      if (change === "ready" && !context.jobs.ready) this.#inputs.revise();
      this.#refreshButtons();
    });
    this.#refreshButtons();
    this.#sampleButton.addEventListener("click", () => this.#start(true));
    // Printed cards are an extra of the pipeline where a file format is chosen.
    backupSteps.register({
      name: "cards",
      role: "extra",
      applies: () => source.fileFormat !== undefined,
      summary: () => `cards (${(source.fileFormat ?? "").toUpperCase()})`,
      run: (_plan, files) => this.#export(files),
      forget: () => this.#inputs.revise(),
    });
  }

  /** Draws the cards of the backup just made and gives their file and QR images to `files`. */
  async #export(files: BackupFiles): Promise<boolean> {
    const jobs = this.#context.jobs;
    if (!jobs.ready || jobs.runningJob !== null) return false;
    const current = this.#inputs.capture();
    this.#forgetQrImages();
    required<HTMLElement>("#mnemocode-cards-output").hidden = false;
    this.#status.classList.remove("warning");
    this.#status.textContent = "Rendering cards…";
    return jobs.runHeavy("A MnemoCode card export", async () => {
      // An edit while the cards are drawn says that nothing was saved (STALE_EXPORT).
      this.#activeCurrent = current;
      const render = this.#captureRender(false);
      await nextFrame();
      if (!current()) return false;
      const file = render();
      try {
        // MnemoCode draws the cards of every share into one file, which the label says.
        files.add(
          file.fileName,
          file.shares ? "cards of every share" : "cards",
          file.mimeType,
          file.bytes,
        );
        for (const code of file.qrCodes ?? []) {
          const label = code.reference === "cards" ? "QR code" : `share ${code.reference} QR code`;
          files.add(qrImageName(code.reference), `${label} (PNG)`, "image/png", code.png);
        }
        this.#status.textContent = `Cards drawn: ${file.fileName}.`;
        this.#offeredQr = (file.qrCodes ?? []).map((code) => new OfferedQr(code, current));
        this.#qrImages.replaceChildren(...this.#offeredQr.map((offered) => offered.element));
        this.#qrSection.hidden = this.#offeredQr.length === 0;
        // New images start concealed, and Show QR codes says so.
        this.#qrSection.dispatchEvent(new CustomEvent("secret-content-reset"));
        return current();
      } finally {
        file.bytes.fill(0);
        this.#activeCurrent = undefined;
      }
    });
  }

  /** A settings edit invalidates output; a changed backup source forgets the invented identity. */
  #watchSources(): void {
    for (const selector of [
      "#mnemocode-source",
      "#mnemocode-encode-mode",
      "#mnemocode-encode-dates",
      "#mnemocode-encode-format",
    ])
      this.#inputs.watch(required(selector));
    this.#inputs.bindPageLifetime();
    const forget = (): void => this.#exporter.forgetDetails();
    latestShares.onChange(() => {
      forget();
      this.#inputs.revise();
    });
    required<HTMLTextAreaElement>("#mnemocode-source").addEventListener("input", forget);
    document.addEventListener("recovery-source-change", (event) => {
      if (event instanceof CustomEvent && event.detail === "mnemocode") {
        forget();
        this.#inputs.revise();
      }
    });
    document.querySelector("#clear-all")?.addEventListener("click", forget);
    window.addEventListener("pagehide", forget);
  }

  #forgetQrImages(): void {
    for (const offered of this.#offeredQr) offered.wipe();
    this.#offeredQr = [];
    this.#qrImages.replaceChildren();
    this.#qrSection.hidden = true;
  }

  #refreshButtons(): void {
    this.#sampleButton.disabled =
      !this.#context.jobs.ready || this.#context.jobs.runningJob !== null;
  }

  /** Read every setting and the selected source before the first asynchronous turn. */
  #captureRender(sample: boolean): () => MnemoCodeCardFile {
    const settings = this.#output.settings();
    if (sample) {
      const request = {
        ...settings,
        template: required<HTMLInputElement>("#mnemocode-card-sample-all").checked
          ? ""
          : settings.template,
        words: Number(this.#sampleWords.value),
        title: this.#output.title,
      };
      return () => this.#exporter.renderSamples(request);
    }
    const shares = this.#source.printsShares ? latestShares.shares : undefined;
    if (shares !== undefined) {
      const request = {
        ...settings,
        records: [...shares.records],
        shareFormat: shares.form,
        ...(this.#source.sharesAsQr ? { layout: "qr" as const } : {}),
      };
      return () => this.#exporter.renderShares(request);
    }
    const request = { ...settings, ...phraseCard(this.#context), title: this.#output.title };
    return () => this.#exporter.render(request);
  }

  /** Saves the file and offers its QR images; false where it offered none, which are then wiped. */
  #publish(file: MnemoCodeCardFile, sample: boolean, current: () => boolean): boolean {
    if (!current()) return false;
    MnemoCodeDownload.bytes(file.bytes, file.mimeType, file.fileName);
    if (!current()) return false;
    this.#status.textContent = sample
      ? `Saved ${file.fileName}: sample cards with a random sample phrase.`
      : mnemoCodeCardSavedNote(file);
    if (sample) return false;
    this.#offeredQr = (file.qrCodes ?? []).map((code) => new OfferedQr(code, current));
    this.#qrImages.replaceChildren(...this.#offeredQr.map((offered) => offered.element));
    this.#qrSection.hidden = this.#offeredQr.length === 0;
    // New images start concealed, and Show QR codes says so.
    this.#qrSection.dispatchEvent(new CustomEvent("secret-content-reset"));
    return true;
  }

  #start(sample: boolean): void {
    const jobs = this.#context.jobs;
    // A refused second press must not replace the first job's input capture or status.
    if (!jobs.ready || jobs.runningJob !== null) return;
    const current = this.#inputs.capture();
    void jobs
      .runHeavy(sample ? "MnemoCode sample cards" : "A MnemoCode card export", async () => {
        this.#activeCurrent = current;
        this.#forgetQrImages();
        this.#status.classList.remove("warning");
        this.#status.textContent = sample ? "Drawing sample cards…" : "Rendering cards…";
        try {
          const render = this.#captureRender(sample);
          await nextFrame();
          if (!current()) return;
          const file = render();
          let offered = false;
          try {
            offered = this.#publish(file, sample, current);
          } finally {
            file.bytes.fill(0);
            if (!offered) wipeQrImages(file.qrCodes);
          }
        } finally {
          this.#activeCurrent = undefined;
        }
      })
      .catch((cause: unknown) => {
        if (current()) this.#failed(cause, sample);
      });
  }

  /** Says why an export of the inputs still current failed. */
  #failed(cause: unknown, sample: boolean): void {
    this.#status.classList.add("warning");
    this.#status.textContent =
      cause instanceof Error
        ? cause.message
        : sample
          ? "Sample cards failed."
          : "Card export failed.";
  }
}

/**
 * MnemoCode's PNG of a QR code the choice asks for, shown concealed until Show QR codes, with a
 * button under it that saves it as a file, as the command line saves qr-code.png beside the cards.
 * Once saved, the PNG bytes are wiped and the button says so; the image stays until the cards are
 * retired.
 */
class OfferedQr {
  readonly element = document.createElement("div");
  readonly #code: PrintedQr;
  readonly #image: QrImageView;

  constructor(code: PrintedQr, current: () => boolean) {
    this.#code = code;
    const cards = code.reference === "cards";
    this.#image = QrImageView.ofPng(document, code.png, {
      label: cards ? "QR code of the cards" : `QR code of share ${code.reference}`,
      concealed: true,
    });
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary compact";
    button.textContent = cards
      ? "Save the QR code image (PNG)"
      : `Save the QR code image of share ${code.reference} (PNG)`;
    button.addEventListener("click", () => {
      if (!current()) return;
      const name = qrImageName(code.reference);
      try {
        MnemoCodeDownload.bytes(code.png, "image/png", name);
      } finally {
        // The saved bytes are wiped; the image stays on screen until the cards are retired.
        this.#code.png.fill(0);
      }
      button.disabled = true;
      button.textContent = `Saved ${name}`;
    });
    this.element.className = "qr-image-item";
    this.element.append(this.#image.element, button);
  }

  /** Wipes the PNG, as far as the runtime allows, and its image; the button stays. */
  wipe(): void {
    this.#image.wipe();
    this.#code.png.fill(0);
  }
}

/** Browser feature adapter; the library remains the authority for the logical card-text limit. */
export class MnemoCodeCardsFeature implements RecoveryFeature {
  /** Keep input intact; capture validates the library's rules before reading a private source. */
  install(context: RecoveryFeatureContext): void {
    // Native maxlength counts UTF-16 units and silently truncates text before validation.
    for (const field of cardTextFields()) field.removeAttribute("maxlength");
    // The cards' known answers, the heir sheet's and the share cards' among them.
    mnemoCodeSelfTest.addCards();
    const section = required<HTMLElement>("#mnemocode-cards-section");
    installSecretToggle(
      "#toggle-mnemocode-cards-qr",
      `#mnemocode-cards-qr-images .${QR_IMAGE_CLASS}`,
      "Show QR codes",
      "Hide QR codes",
    );
    const source = new CardSource(section);
    new CardExport(context, section, source, new CardOutput(source));
  }
}

/** Compatibility entry consumed by the recovery feature composition. */
export const recoveryFeature: RecoveryFeature = new MnemoCodeCardsFeature();
