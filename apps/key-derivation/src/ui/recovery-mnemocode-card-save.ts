// The button that draws MnemoCode's cards and saves them as one file, for the places that print
// cards outside Encode's pipeline: the Preview cards tab and the shares that Forgotten wrote again.
// One drawing at a time; an edit, a Clear or a lost readiness before the file is ready saves nothing.
import {
  MnemoCodeCardExporter,
  wipeQrImages,
  type MnemoCodeCardFile,
} from "@ckd/recovery-backup/mnemocode-cards.js";
import { InputRevision } from "./recovery-input-revision.js";
import { MnemoCodeDownload } from "./recovery-mnemocode-download.js";
import { failureText } from "./recovery-mnemocode-section-run.js";
import { JobClock, formatDuration, nextFrame } from "./recovery-progress.js";
import { required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";

/** The shortest drawing whose time the status line gives; a quicker one would read "0 s". */
const TIMED_FROM_MS = 1000;

/** What a place that saves cards lends its button. */
export interface CardSavePlace {
  /** The start of its ids: its block or panel, `-save` and `-status`. */
  readonly ids: string;
  /** The element whose edits and Clear outdate a drawing. */
  readonly root: HTMLElement;
  /** The job's name in the line that names a running job. */
  readonly job: string;
  readonly texts: {
    readonly drawing: string;
    readonly stale: string;
    readonly failed: string;
    /** What the saved file holds, after its name. */
    readonly saved: string;
  };
  /** Reads every setting at the press; the function returned draws the file. */
  readonly capture: () => (exporter: MnemoCodeCardExporter) => MnemoCodeCardFile;
}

/** Owns the button, its status line, the invented details and the lifetime of a drawing. */
export class CardSave {
  readonly #context: RecoveryFeatureContext;
  readonly #place: CardSavePlace;
  readonly #exporter = new MnemoCodeCardExporter();
  readonly #button: HTMLButtonElement;
  readonly #status: HTMLElement;
  readonly #inputs: InputRevision;
  /** Whether cards are being drawn, so that an edit says that nothing will be saved. */
  #drawing = false;

  constructor(context: RecoveryFeatureContext, place: CardSavePlace) {
    this.#context = context;
    this.#place = place;
    this.#button = required<HTMLButtonElement>(`#${place.ids}-save`);
    this.#status = required<HTMLElement>(`#${place.ids}-status`);
    this.#inputs = new InputRevision(place.root, () => {
      this.#status.classList.remove("warning");
      this.#status.textContent = this.#drawing ? place.texts.stale : "";
    });
    // Clear, Clear all and leaving the page forget the invented person and company too.
    this.#inputs.bindPageLifetime(() => this.#exporter.forgetDetails());
    this.#inputs.bindReadiness(context.jobs);
    context.jobs.onChange(() => this.#refresh());
    this.#refresh();
    this.#button.addEventListener("click", () => this.#save());
  }

  /** The settings changed where the block's own edits are not read: a drawing saves nothing. */
  revise(): void {
    this.#inputs.revise();
  }

  /** What the cards print changed: the next ones get an invented person and company of their own. */
  sourceChanged(): void {
    this.#exporter.forgetDetails();
    this.revise();
  }

  /** The button waits for MnemoCode's self-test and for any other job of the panel. */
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
      .runHeavy(this.#place.job, () => this.#draw(current, clock))
      .catch((cause: unknown) => {
        if (!current()) return;
        this.#status.classList.add("warning");
        this.#status.textContent = failureText(cause, this.#place.texts.failed);
      });
  }

  /** Reads every setting before the first asynchronous turn, then draws and saves the file. */
  async #draw(current: () => boolean, clock: JobClock): Promise<void> {
    this.#drawing = true;
    try {
      this.#status.classList.remove("warning");
      this.#status.textContent = this.#place.texts.drawing;
      const draw = this.#place.capture();
      await nextFrame();
      if (!current()) return;
      const file = draw(this.#exporter);
      try {
        MnemoCodeDownload.bytes(file.bytes, file.mimeType, file.fileName);
        const elapsed = clock.elapsed();
        const took = elapsed >= TIMED_FROM_MS ? ` in ${formatDuration(elapsed)}` : "";
        this.#status.textContent = `Saved ${file.fileName}${took}: ${this.#place.texts.saved}`;
      } finally {
        file.bytes.fill(0);
        wipeQrImages(file.qrCodes);
      }
    } finally {
      this.#drawing = false;
    }
  }
}
