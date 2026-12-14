// MnemoCode's card export on Encode: the cards of the phrase above or of the shares of a split,
// drawn by MnemoCode as one job at a time; the file goes into the backup's files and is wiped. The
// settings are read from recovery-mnemocode-card-settings.ts once a run; the QR code the cards
// print follows Encode's QR choice, whose images the result's QR code block shows
// (recovery-mnemocode-encode-qr.ts). Sample cards have a tab of their own
// (recovery-mnemocode-preview.ts).
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { backupSteps, type BackupFiles } from "./recovery-mnemocode-backup-steps.js";
import {
  MnemoCodeCardExporter,
  mnemoCodeFormatHasCards,
  wipeQrImages,
  type MnemoCodeCardFile,
} from "@ckd/recovery-backup/mnemocode-cards.js";
import { mnemoCodeDatesFor, type MnemoCodeMode } from "@ckd/recovery-backup/mnemocode.js";
import { mnemoCodeSelfTest } from "./recovery-mnemocode-self-test.js";
import { latestShares } from "./recovery-mnemocode-share-store.js";
import { required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";
import type { RecoveryFeature } from "./recovery-feature.js";
import { InputRevision } from "./recovery-input-revision.js";
import { nextFrame } from "./recovery-progress.js";
import {
  BACKUP_CARDS,
  CardOutput,
  CardSource,
  cardTextFields,
} from "./recovery-mnemocode-card-settings.js";

/** Said when any input of an export changes before its file is ready. */
const STALE_EXPORT =
  "The source or settings changed while the cards were drawn, so nothing was saved. Start the export again.";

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
 * The export of cards, one job at a time: any change of the source or the settings while the cards
 * are drawn saves nothing.
 */
class CardExport {
  readonly #context: RecoveryFeatureContext;
  readonly #source: CardSource;
  readonly #output: CardOutput;
  readonly #exporter = new MnemoCodeCardExporter();
  readonly #status = required<HTMLElement>("#mnemocode-cards-status");
  readonly #inputs: InputRevision;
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
      this.#status.classList.remove("warning");
      this.#status.textContent = this.#activeCurrent === undefined ? "" : STALE_EXPORT;
    });
    this.#watchSources();
    this.#inputs.bindReadiness(context.jobs);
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

  /** Draws the cards of the backup just made and gives their file to `files`. */
  async #export(files: BackupFiles): Promise<boolean> {
    const jobs = this.#context.jobs;
    if (!jobs.ready || jobs.runningJob !== null) return false;
    const current = this.#inputs.capture();
    required<HTMLElement>("#mnemocode-cards-output").hidden = false;
    this.#status.classList.remove("warning");
    this.#status.textContent = "Rendering cards…";
    return jobs.runHeavy("A MnemoCode card export", async () => {
      // An edit while the cards are drawn says that nothing was saved (STALE_EXPORT).
      this.#activeCurrent = current;
      const render = this.#captureRender();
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
        this.#status.textContent = `Cards drawn: ${file.fileName}.`;
        return current();
      } finally {
        file.bytes.fill(0);
        // The cards print their QR code; its image is the QR code block's (MnemoCodeEncodeQr).
        wipeQrImages(file.qrCodes);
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
    WipeRegistry.of(document).register(required("#mnemocode-source"), forget);
    window.addEventListener("pagehide", forget);
  }

  /** Read every setting and the selected source before the first asynchronous turn. */
  #captureRender(): () => MnemoCodeCardFile {
    const settings = this.#output.settings();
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
}

/** Browser feature adapter; the library remains the authority for the logical card-text limit. */
export class MnemoCodeCardsFeature implements RecoveryFeature {
  /** Keep input intact; capture validates the library's rules before reading a private source. */
  install(context: RecoveryFeatureContext): void {
    // Native maxlength counts UTF-16 units and silently truncates text before validation.
    for (const field of cardTextFields(BACKUP_CARDS)) field.removeAttribute("maxlength");
    // The cards' known answers, the heir sheet's and the share cards' among them.
    mnemoCodeSelfTest.addCards();
    const section = required<HTMLElement>("#mnemocode-cards-section");
    const source = new CardSource(section);
    new CardExport(context, section, source, new CardOutput(source, BACKUP_CARDS));
  }
}

/** Compatibility entry consumed by the recovery feature composition. */
export const recoveryFeature: RecoveryFeature = new MnemoCodeCardsFeature();
