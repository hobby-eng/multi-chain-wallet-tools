// The steps of the Encode button, which each part of the MnemoCode panel registers when the
// build has it: the backup itself (the codes, their split, or a cross-stitch pattern), then the
// extras (the cards, the sheet for heirs). The pipeline runs the one backup step that applies and
// then every extra that applies, and saves what they made (BackupFiles): one ZIP for a backup
// without a split, or each file on its own, so that shares stay apart.
import { ZipArchive } from "@ckd/export/zip-archive.js";
import type { MnemoCodeBackupPlan } from "./recovery-mnemocode-backup-plan.js";
import { MnemoCodeDownload } from "./recovery-mnemocode-download.js";

/** One part of what the Encode button makes. */
export interface BackupStep {
  /** The step's name; a step registered again under it takes the earlier one's place. */
  readonly name: string;
  /** "backup" makes the backup itself; an "extra" comes after it. */
  readonly role: "backup" | "extra";
  /** Whether the step runs under `plan`. */
  applies(plan: MnemoCodeBackupPlan): boolean;
  /** The words the summary line gives the step, for an extra that applies. */
  summary?(plan: MnemoCodeBackupPlan): string;
  /**
   * Makes the step's part under `plan`, adding its files to `files`; false where it made nothing
   * for the inputs that are still current, which ends the run.
   */
  run(plan: MnemoCodeBackupPlan, files: BackupFiles): Promise<boolean>;
  /** Takes the step's result back, with every secret it holds, when the backup goes. */
  forget(): void;
}

/** The registered steps, in the order the features install them. */
class BackupSteps {
  readonly #steps: BackupStep[] = [];

  register(step: BackupStep): void {
    const at = this.#steps.findIndex((known) => known.name === step.name);
    if (at === -1) this.#steps.push(step);
    else this.#steps[at] = step;
  }

  /** The backup step that applies under `plan`; none where the build has none for it. */
  backup(plan: MnemoCodeBackupPlan): BackupStep | undefined {
    return this.#steps.find((step) => step.role === "backup" && step.applies(plan));
  }

  /** Takes back what every step shows and holds. */
  forget(): void {
    // Each step is forgotten even where another's cleanup fails; the first failure is then said.
    const failures: unknown[] = [];
    for (const step of this.#steps)
      try {
        step.forget();
      } catch (cause) {
        failures.push(cause);
      }
    if (failures.length > 0) throw failures[0];
  }

  /** The extras that apply under `plan`, in their order. */
  extras(plan: MnemoCodeBackupPlan): readonly BackupStep[] {
    return this.#steps.filter((step) => step.role === "extra" && step.applies(plan));
  }
}

/** The steps of the page's one pipeline. */
export const backupSteps = new BackupSteps();

/** A file a step made, owned until it is saved or forgotten. */
interface MadeFile {
  readonly name: string;
  readonly label: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

/**
 * The files of one press of Encode, owned until the backup is forgotten, which wipes them; saving
 * one copies it. Saved as one ZIP, or each with its own button.
 */
export class BackupFiles {
  #files: MadeFile[] = [];

  /** Takes `bytes` as the file `name`; `label` names its own Save button. */
  add(name: string, label: string, mimeType: string, bytes: Uint8Array): void {
    this.#files.push({ name, label, mimeType, bytes: new Uint8Array(bytes) });
  }

  /** Takes `text` as the file `name`. */
  addText(name: string, label: string, text: string): void {
    const bytes = new TextEncoder().encode(text);
    try {
      this.add(name, label, "text/plain", bytes);
    } finally {
      bytes.fill(0);
    }
  }

  get count(): number {
    return this.#files.length;
  }

  /** The Save buttons of the files: one for a ZIP of them all, named `zipName`, or one each. */
  buttons(zipName: string | undefined): readonly HTMLButtonElement[] {
    if (zipName !== undefined)
      return this.#files.length === 0
        ? []
        : [this.#button(`Save backup (${zipName})`, () => this.#saveZip(zipName))];
    return this.#files.map((file) =>
      this.#button(`Save ${file.label}`, () =>
        MnemoCodeDownload.bytes(file.bytes, file.mimeType, file.name),
      ),
    );
  }

  #saveZip(zipName: string): void {
    const entries = Object.fromEntries(
      this.#files.map((file) => [file.name, new Uint8Array(file.bytes)]),
    );
    const archive = ZipArchive.pack(entries);
    try {
      MnemoCodeDownload.bytes(archive, "application/zip", zipName);
    } finally {
      archive.fill(0);
    }
  }

  #button(label: string, save: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.textContent = label;
    button.addEventListener("click", save);
    return button;
  }

  /** Wipes every file. */
  wipe(): void {
    for (const file of this.#files) file.bytes.fill(0);
    this.#files = [];
  }
}
