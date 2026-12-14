// "From files or a folder" in Decode, Re-encode and Restore, as MnemoCode's Autodetect reads a
// folder: the files of cards, QR code images and cross-stitch patterns picked one by one or as a
// whole folder go through MnemoCode (mnemocode-files.ts), which lists every backup and set of
// shares it found. The person chooses one; the tab is filled with its codes or shares as if they
// were typed, and the list is forgotten. Reading runs a file at a time, with progress and Cancel.
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { whenMnemoCodeLoaded } from "@ckd/recovery-backup/mnemocode-engine.js";
import {
  admitPick,
  FoundBackupList,
  membersFound,
  pickBounds,
  pickBoundsNote,
  readBackupFiles,
  type ChosenBackup,
  type FoundBackup,
} from "@ckd/recovery-backup/mnemocode-files.js";
import { FileChoice } from "@ckd/ui/file-choice.js";
import { paragraph, required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";

/** Which entries a tab takes: Decode takes both, and hands a set of shares to Restore. */
export type PickTaking = "both" | "backups" | "shares";

/** The note of an entry that a tab does not take, and where it is read. */
const READ_ELSEWHERE: Readonly<Record<Exclude<PickTaking, "both">, string>> = {
  backups: "Shares are restored in the Restore tab.",
  shares: "A backup that is not split is read in Decode.",
};

/** The folder a pick of a folder came from: the first part of its files' paths. */
function rootOf(files: readonly File[]): string | undefined {
  const path = files[0]?.webkitRelativePath ?? "";
  return path.includes("/") ? path.slice(0, path.indexOf("/")) : undefined;
}

/** What one entry of the list says: its note, the shares found, why it is incomplete, its files. */
function entryLines(entry: FoundBackup): string[] {
  return [
    entry.note,
    ...(entry.isShares ? [membersFound(entry)] : []),
    ...(entry.trouble === undefined ? [] : [`Incomplete: ${entry.trouble}.`]),
    `Files: ${entry.files.join(", ")}.`,
  ];
}

/** The entry's warning, of trouble in files it does not need: the set stays readable. */
function entryWarning(entry: FoundBackup): HTMLElement[] {
  return entry.warning === undefined ? [] : [paragraph(entry.warning, "field-note warning")];
}

/** What the page says of the files a pick takes. */
const PICK_NOTE =
  "Printed cards (PDF, PNG or JPEG), QR code images and cross-stitch patterns' PDFs: files whose names end in .pdf, .png, .jpg or .jpeg. Every backup and set of shares found is listed with the files it was read from; choose one. Files of anything else are counted and left aside.";

export class BackupFilePick {
  readonly #taking: PickTaking;
  readonly #use: (chosen: ChosenBackup) => void;
  readonly #status: HTMLElement;
  readonly #list: HTMLElement;
  readonly #stop: HTMLButtonElement;
  readonly #choices: readonly FileChoice[];
  #found: FoundBackupList | undefined;
  #reading = 0;

  /**
   * The pick of the tab `prefix` (`#mnemocode-{prefix}-files…`), taking `taking` entries; `use`
   * fills the tab with the entry chosen.
   */
  constructor(
    context: RecoveryFeatureContext,
    prefix: string,
    taking: PickTaking,
    use: (chosen: ChosenBackup) => void,
  ) {
    this.#taking = taking;
    this.#use = use;
    this.#status = required<HTMLElement>(`#mnemocode-${prefix}-files-status`);
    this.#list = required<HTMLElement>(`#mnemocode-${prefix}-files-list`);
    this.#stop = required<HTMLButtonElement>(`#mnemocode-${prefix}-files-stop`);
    this.#choices = [
      new FileChoice(required<HTMLInputElement>(`#mnemocode-${prefix}-files-pick`), "Choose files"),
      new FileChoice(
        required<HTMLInputElement>(`#mnemocode-${prefix}-folder-pick`),
        "Choose a folder",
      ),
    ];
    for (const choice of this.#choices)
      choice.onChoose(() => {
        const files = choice.files;
        choice.clear();
        if (files.length > 0) void this.#read(context, files);
      });
    this.#stop.addEventListener("click", () => this.#cancel("Reading stopped; nothing was kept."));
    // MnemoCode's bounds of a pick are named once it is loaded.
    const note = required<HTMLElement>(`#mnemocode-${prefix}-files-note`);
    note.textContent = PICK_NOTE;
    whenMnemoCodeLoaded((binding) => {
      note.textContent = `${PICK_NOTE} ${pickBoundsNote(pickBounds(binding))}`;
    });
    window.addEventListener("pagehide", () => this.forget());
    WipeRegistry.of(document).register(note, () => this.forget());
  }

  /** Forgets the list and what MnemoCode keeps of it. */
  forget(): void {
    this.#reading += 1;
    this.#stop.hidden = true;
    this.#found?.[Symbol.dispose]();
    this.#found = undefined;
    this.#list.replaceChildren();
  }

  #cancel(message: string): void {
    this.forget();
    this.#status.textContent = message;
  }

  async #read(context: RecoveryFeatureContext, files: readonly File[]): Promise<void> {
    this.forget();
    const reading = this.#reading;
    const stopped = (): boolean => reading !== this.#reading;
    this.#status.classList.remove("warning");
    try {
      if (!context.jobs.ready) throw new Error("MnemoCode is not ready yet.");
      const pick = admitPick(
        files.map((file) => ({
          file,
          name: file.webkitRelativePath || file.name,
          size: file.size,
        })),
      );
      this.#stop.hidden = false;
      const found = await readBackupFiles(
        pick,
        async ({ file }) => new Uint8Array(await file.arrayBuffer()),
        {
          root: rootOf(files),
          stopped,
          onProgress: ({ read, total }) => {
            if (!stopped())
              this.#status.textContent = `Reading ${Math.min(read + 1, total)} of ${total} files…`;
          },
        },
      );
      if (found === undefined || stopped()) {
        found?.[Symbol.dispose]();
        return;
      }
      this.#stop.hidden = true;
      this.#found = found;
      this.#show(found);
    } catch (cause) {
      if (stopped()) return;
      this.forget();
      this.#status.classList.add("warning");
      this.#status.textContent =
        cause instanceof Error ? cause.message : "The files could not be read.";
    }
  }

  /**
   * Lists what was found, each entry chosen by the person alone: none is filled in by itself, also
   * where only one was found, as a pick read in part may hold others.
   */
  #show(found: FoundBackupList): void {
    const aside = found.aside.join(" ");
    const where = found.readInPart ? " in what was read" : "";
    this.#status.textContent =
      found.entries.length === 0
        ? `No backup and no share found${where}. ${aside}`.trim()
        : `${found.entries.length} found${where}. ${aside}`.trim();
    for (const [at, entry] of found.entries.entries()) {
      const item = document.createElement("article");
      item.className = "mnemocode-file-entry";
      const title = document.createElement("strong");
      title.textContent = entry.label;
      item.append(
        title,
        ...entryLines(entry).map((line) => paragraph(line, "field-note")),
        ...entryWarning(entry),
      );
      const elsewhere =
        this.#taking === "both"
          ? undefined
          : entry.isShares === (this.#taking === "backups")
            ? READ_ELSEWHERE[this.#taking]
            : undefined;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary compact";
      button.textContent = entry.isShares ? "Restore from these shares" : "Read this backup";
      button.addEventListener("click", () => this.#choose(at));
      button.disabled = entry.trouble !== undefined || elsewhere !== undefined;
      if (elsewhere !== undefined) item.append(paragraph(elsewhere, "field-note"));
      item.append(button);
      this.#list.append(item);
    }
  }

  #choose(at: number): void {
    const found = this.#found;
    if (found === undefined) return;
    try {
      const chosen = found.chosen(at);
      this.forget();
      this.#status.textContent = `${found.entries[at]?.label ?? "The backup"} is in the field above.`;
      this.#use(chosen);
    } catch (cause) {
      this.#status.classList.add("warning");
      this.#status.textContent = cause instanceof Error ? cause.message : "It cannot be read.";
    }
  }
}
