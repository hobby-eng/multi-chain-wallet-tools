// MnemoCode's Preview cards tab (`mnemocode preview`, entry 7 of its menu): its card designs drawn
// with a random sample phrase, in the same settings as Encode's cards
// (recovery-mnemocode-card-settings.ts), and saved as one file. Nothing here reads a seed phrase:
// the samples are public test data, and not backups.
import {
  MnemoCodeCardExporter,
  MNEMOCODE_SAMPLE_WORD_COUNTS,
  wipeQrImages,
} from "@ckd/recovery-backup/mnemocode-cards.js";
import type { RecoveryFeature } from "./recovery-feature.js";
import { InputRevision } from "./recovery-input-revision.js";
import {
  CardOutput,
  SAMPLE_CARDS,
  SAMPLES,
  cardTextFields,
  fillSelect,
} from "./recovery-mnemocode-card-settings.js";
import { MnemoCodeDownload } from "./recovery-mnemocode-download.js";
import { failureText } from "./recovery-mnemocode-section-run.js";
import { JobClock, formatDuration, nextFrame } from "./recovery-progress.js";
import { required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";

/** Said when a setting, a Clear or MnemoCode's readiness changes before the file is ready. */
const STALE_PREVIEW =
  "Something changed while the preview was drawn, so nothing was saved. Save the preview again.";

/** The shortest drawing whose time the status line gives; a quicker one would read "0 s". */
const TIMED_FROM_MS = 1000;

/** The tab: its sample phrase length, the card settings, Save preview and the status line. */
class CardPreview {
  readonly #context: RecoveryFeatureContext;
  readonly #output = new CardOutput(SAMPLES, SAMPLE_CARDS);
  readonly #exporter = new MnemoCodeCardExporter();
  readonly #words = required<HTMLSelectElement>("#mnemocode-preview-words");
  readonly #button = required<HTMLButtonElement>("#mnemocode-preview-save");
  readonly #status = required<HTMLElement>("#mnemocode-preview-status");
  readonly #inputs: InputRevision;
  /** Whether a preview is being drawn, so that an edit says that nothing will be saved. */
  #drawing = false;

  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    fillSelect(
      this.#words,
      MNEMOCODE_SAMPLE_WORD_COUNTS.map((words) => ({ id: String(words), label: `${words} words` })),
    );
    this.#inputs = new InputRevision(required("#mnemocode-preview-panel"), () => {
      this.#status.classList.remove("warning");
      this.#status.textContent = this.#drawing ? STALE_PREVIEW : "";
    });
    // Clear, Clear all and leaving the page forget the invented person and company too.
    this.#inputs.bindPageLifetime(() => this.#exporter.forgetDetails());
    this.#inputs.bindReadiness(context.jobs);
    context.jobs.onChange(() => this.#refresh());
    this.#refresh();
    this.#button.addEventListener("click", () => this.#save());
  }

  /** Save preview waits for MnemoCode's self-test and for any other job of the panel. */
  #refresh(): void {
    const jobs = this.#context.jobs;
    this.#button.disabled = !jobs.ready || jobs.runningJob !== null;
  }

  #save(): void {
    const jobs = this.#context.jobs;
    // A refused second press must not replace the first job's capture or status.
    if (!jobs.ready || jobs.runningJob !== null) return;
    const current = this.#inputs.capture();
    const clock = new JobClock();
    void jobs
      .runHeavy("MnemoCode preview cards", () => this.#draw(current, clock))
      .catch((cause: unknown) => {
        if (!current()) return;
        this.#status.classList.add("warning");
        this.#status.textContent = failureText(cause, "The preview could not be drawn.");
      });
  }

  /** Reads every setting before the first asynchronous turn, then draws and saves the file. */
  async #draw(current: () => boolean, clock: JobClock): Promise<void> {
    this.#drawing = true;
    try {
      this.#status.classList.remove("warning");
      this.#status.textContent = "Drawing the sample cards…";
      const request = {
        ...this.#output.settings(),
        words: Number(this.#words.value),
        title: this.#output.title,
      };
      await nextFrame();
      if (!current()) return;
      const file = this.#exporter.renderSamples(request);
      try {
        MnemoCodeDownload.bytes(file.bytes, file.mimeType, file.fileName);
        const elapsed = clock.elapsed();
        const took = elapsed >= TIMED_FROM_MS ? ` in ${formatDuration(elapsed)}` : "";
        this.#status.textContent = `Saved ${file.fileName}${took}: sample cards with a random sample phrase.`;
      } finally {
        file.bytes.fill(0);
        wipeQrImages(file.qrCodes);
      }
    } finally {
      this.#drawing = false;
    }
  }
}

/** Installed with the mnemocode-cards feature, which builds the tab. */
export const recoveryFeature: RecoveryFeature = {
  install: (context) => {
    // Native maxlength counts UTF-16 units and silently truncates text before MnemoCode checks it.
    for (const field of cardTextFields(SAMPLE_CARDS)) field.removeAttribute("maxlength");
    new CardPreview(context);
  },
};
