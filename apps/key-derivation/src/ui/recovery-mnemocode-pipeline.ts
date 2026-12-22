// Encode as one pipeline, as MnemoCode's menu asks a new backup: the seed phrase, the Seedshift,
// the form, the split, the form's details, the extras, then the dates and one Encode button,
// which makes everything the choices name. Each stage shows only what the earlier ones make
// relevant, the summary line follows every choice, and the backup step and the extras that the
// build registers (recovery-mnemocode-backup-steps.ts) make the files, saved as one ZIP for a
// backup without a split or each on its own.
import {
  isEncodedFormat,
  isMaskingMode,
  isShareFormat,
} from "@ckd/recovery-backup/mnemocode-facts.js";
import { MNEMOCODE_PHRASE_WORD_COUNTS } from "@ckd/recovery-backup/mnemocode.js";
import { chosenRepairWords } from "./recovery-mnemocode-repair-words.js";
import { MnemoCodeBackupPlan } from "./recovery-mnemocode-backup-plan.js";
import { BackupFiles, backupSteps } from "./recovery-mnemocode-backup-steps.js";
import { MNEMOCODE_EMBROIDERY } from "./recovery-mnemocode-help.js";
import { InputRevision } from "./recovery-input-revision.js";
import {
  NO_SPLIT,
  OTHER_SET,
  chosenSetValue,
  chosenSplit,
} from "./recovery-mnemocode-share-choice.js";
import { required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";

/** The fields of the stages before the Encode button, whose edits retire the backup made. */
const STAGE_FIELDS = [
  "#mnemocode-encode-mode",
  "#mnemocode-encode-format",
  "#mnemocode-split-stage",
  "#mnemocode-encode-repair-field",
  "#mnemocode-encode-qr-field",
  "#mnemocode-cards-section",
  "#mnemocode-stitch-settings",
  "#mnemocode-show-masked-words-field",
  "#mnemocode-heirs-section",
  "#mnemocode-encode-dates-field",
].join(", ");

/** The name of the ZIP of a backup without a split; nothing in it says what it holds. */
const BACKUP_ZIP = "backup.zip";

/** The words of the phrase typed, where they are a length a seed phrase has. */
function typedWords(): number | undefined {
  const typed = required<HTMLTextAreaElement>("#mnemocode-source").value.trim();
  const count = typed === "" ? 0 : typed.split(/\s+/u).length;
  return MNEMOCODE_PHRASE_WORD_COUNTS.find((words) => words === count);
}

/**
 * The pipeline's choices as the fields hold them. The words of a phrase linked from Generate &
 * Derive are counted there (LinkedSources.linkedWordCount), never read here.
 */
export function readBackupPlan(context: RecoveryFeatureContext): MnemoCodeBackupPlan {
  const mode = required<HTMLSelectElement>("#mnemocode-encode-mode").value;
  const form = required<HTMLSelectElement>("#mnemocode-encode-format").value;
  if (!isMaskingMode(mode)) throw new Error("Choose a Seedshift.");
  if (!isEncodedFormat(form) && form !== MNEMOCODE_EMBROIDERY.value)
    throw new Error("Choose a representation.");
  const split = chosenSplit();
  const shareForm = document.querySelector<HTMLSelectElement>("#mnemocode-split-form")?.value;
  const repair = required<HTMLSelectElement>("#mnemocode-encode-repair");
  const linked = context.linkedWordCount?.("mnemocode") ?? null;
  return new MnemoCodeBackupPlan({
    mode,
    form: isEncodedFormat(form) ? form : MNEMOCODE_EMBROIDERY.value,
    split: split === undefined ? undefined : { threshold: split.threshold, count: split.count },
    shareForm: isShareFormat(shareForm) ? shareForm : undefined,
    wholeCopy: document.querySelector<HTMLInputElement>("#mnemocode-split-copy")?.checked === true,
    repair: isEncodedFormat(form) ? chosenRepairWords(repair, mode, form) : undefined,
    words: linked ?? typedWords(),
  });
}

/** The stages of Encode, their summary line and its one action. */
export class MnemoCodeEncodePipeline {
  readonly #context: RecoveryFeatureContext;
  readonly #panel = required<HTMLElement>("#mnemocode-create-panel");
  readonly #summary = required<HTMLElement>("#mnemocode-pipeline-summary");
  /** In the result's first block, which shows while it says something: the status line. */
  readonly #status = required<HTMLElement>("#mnemocode-backup-status");
  readonly #saves = required<HTMLElement>("#mnemocode-backup-files");
  readonly #contents = required<HTMLElement>("#mnemocode-backup-contents");
  readonly #create = required<HTMLButtonElement>("#mnemocode-create-backup");
  /** The fields of the stages; the results below them are no choice. */
  readonly #inputs: InputRevision;
  /** The files of the backup shown, wiped when it goes. */
  #files = new BackupFiles();

  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    this.#inputs = new InputRevision(required("#mnemocode-source"), () => this.#forget());
    for (const stage of this.#panel.querySelectorAll<HTMLElement>(STAGE_FIELDS))
      this.#inputs.watch(stage);
    this.#inputs.bindPageLifetime();
    this.#inputs.bindReadiness(context.jobs);
    document.addEventListener("recovery-source-change", (event) => {
      if (event instanceof CustomEvent && event.detail === "mnemocode") this.#inputs.revise();
    });
    for (const type of ["input", "change"])
      this.#panel.addEventListener(type, (event) => {
        // Results are not choices: a Show or a backup check below changes no stage.
        if (
          event.target instanceof Element &&
          event.target.closest("[data-pipeline-output]") !== null
        )
          return;
        this.#showStages();
      });
    this.#create.addEventListener("click", () => void this.#run());
    // The features installed after this one (shares, cards, heirs) fill their fields first.
    queueMicrotask(() => this.#showStages());
  }

  /** Shows what the choices make relevant, and the route of the summary line. */
  #showStages(): void {
    const form = required<HTMLSelectElement>("#mnemocode-encode-format").value;
    const embroidery = form === MNEMOCODE_EMBROIDERY.value;
    const set = chosenSetValue();
    const other = document.querySelector<HTMLElement>("#mnemocode-split-other");
    if (other !== null) other.hidden = set !== OTHER_SET;
    const details = document.querySelector<HTMLElement>("#mnemocode-split-details");
    if (details !== null) details.hidden = set === NO_SPLIT || embroidery;
    required<HTMLElement>("#mnemocode-stitch-settings").hidden = !embroidery;
    try {
      const plan = readBackupPlan(this.#context);
      const extras = backupSteps
        .extras(plan)
        .map((step) => step.summary?.(plan))
        .filter((words): words is string => words !== undefined);
      this.#summary.textContent = plan.summary(extras);
    } catch (cause) {
      this.#summary.textContent = cause instanceof Error ? cause.message : "";
    }
  }

  /** Takes the backup shown back: its files, its Save buttons and the results' places. */
  #forget(): void {
    this.#files.wipe();
    for (const output of this.#panel.querySelectorAll<HTMLElement>("[data-pipeline-output]"))
      output.hidden = true;
    this.#saves.replaceChildren();
    this.#saves.hidden = true;
    this.#contents.textContent = "";
    this.#contents.hidden = true;
    this.#say("");
    // Each step takes back its result and the secrets it holds, not only its place on the page;
    // last, so that a step whose cleanup fails leaves no Save button of this backup behind.
    backupSteps.forget();
  }

  /** Takes back what a stopped run made, and says `message` of it. */
  #stopped(message: string, warning: boolean): void {
    this.#forget();
    this.#say(message, warning);
  }

  /** Says `message` on the status line, whose block shows while it says something. */
  #say(message: string, warning = false): void {
    this.#status.classList.toggle("warning", warning);
    this.#status.textContent = message;
  }

  async #run(): Promise<void> {
    const jobs = this.#context.jobs;
    if (!jobs.ready || jobs.runningJob !== null) return;
    let current = (): boolean => false;
    const files = new BackupFiles();
    try {
      this.#inputs.revise();
      current = this.#inputs.capture();
      this.#files = files;
      const plan = readBackupPlan(this.#context);
      const backup = backupSteps.backup(plan);
      if (backup === undefined) throw new Error("This build makes no such backup.");
      this.#say("Making the backup…");
      for (const step of [backup, ...backupSteps.extras(plan)])
        if (!(await step.run(plan, files)) || !current()) {
          files.wipe();
          if (current()) this.#stopped("The backup stopped: nothing was made to save.", false);
          return;
        }
      this.#saves.replaceChildren(...files.buttons(plan.zipped ? BACKUP_ZIP : undefined));
      this.#saves.hidden = files.count === 0;
      this.#say(plan.madeLine);
      this.#contents.textContent = plan.zipped
        ? `${BACKUP_ZIP} holds: ${files.labels.join(" · ")}.`
        : "Each file has its own Save button: keep the shares apart from one another.";
      this.#contents.hidden = false;
    } catch (cause) {
      // What the earlier steps made is no backup without the later ones.
      files.wipe();
      if (!current()) return;
      this.#stopped(cause instanceof Error ? cause.message : "The backup was not made.", true);
    }
  }
}
