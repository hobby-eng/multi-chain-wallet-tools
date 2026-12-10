// Backups read from files and folders, as MnemoCode's Autodetect and `--input-file <folder>` read
// them (its `files` module): the files of printed cards, QR code images and cross-stitch patterns'
// PDFs go into MnemoCode one by one, and it lists every backup and every set of shares it found,
// with what is missing. The page shows the list; only the entry chosen gives its codes or shares.
// MnemoCode reads each file and refuses what it does not take; this module bounds a pick as
// MnemoCode's command line reads a folder, and gives the shapes the page shows.
import { MEBIBYTE } from "@ckd/core/byte-units.js";
import type { FoundBackups } from "@ckd/mnemocode-wasm/mnemocode.js";
import { mnemocode, type MnemoCodeBinding } from "./mnemocode-engine.js";
import { isEncodedFormat, type EncodedFormat } from "./mnemocode-facts.js";

/** What the page says after codes of printed cards fill a field: their last cards are decoys. */
export const CARDS_WORD_COUNT_NOTE =
  "These codes come from printed cards, whose last cards are decoys: choose how many words the seed phrase has.";

/**
 * MnemoCode's bounds of a pick, as its command line reads a folder: the most files read, how many
 * folders down below the folder picked, and the most bytes of each file. A folder has no byte
 * limit of its own.
 */
export interface PickBounds {
  readonly files: number;
  readonly depth: number;
  readonly fileBytes: number;
}

/** MnemoCode's bounds of a pick. */
export function pickBounds(binding: MnemoCodeBinding = mnemocode()): PickBounds {
  return {
    files: binding.backupFolderMaxFiles(),
    depth: binding.backupFolderMaxDepth(),
    fileBytes: binding.backupFileMaxBytes(),
  };
}

/** How many folders down, as the page says it. */
const foldersDown = (depth: number): string =>
  `${depth} ${depth === 1 ? "folder" : "folders"} down`;

/** What the page says of the bounds of a pick, beside the choice of files. */
export function pickBoundsNote(bounds: PickBounds): string {
  return `At most ${bounds.files.toLocaleString("en-US")} of them are read, up to ${foldersDown(bounds.depth)}, each file at most ${bounds.fileBytes / MEBIBYTE} MiB.`;
}

/** The form of a backup's codes as MnemoCode names it (`FoundBackups.form`); none for another name. */
function backupForm(form: string | undefined): EncodedFormat | "legend" | undefined {
  return form === "legend" || isEncodedFormat(form) ? form : undefined;
}

/**
 * A file of a pick, as the browser gives it: its name, with its path below the folder picked where
 * a folder was picked ("backup/cards/card-designs.pdf"), and its size.
 */
export interface PickedFile {
  readonly name: string;
  readonly size: number;
}

/**
 * A pick admitted by `bounds`: the files to read; those too large to read, by name; how many have
 * a name of another ending, which hold nothing MnemoCode reads; and how many were left aside for
 * lying deeper than MnemoCode reads or for coming after its most files.
 */
export interface AdmittedPick<File extends PickedFile> {
  readonly bounds: PickBounds;
  readonly read: readonly File[];
  readonly tooLarge: readonly string[];
  readonly otherEndings: number;
  readonly tooDeep: number;
  readonly beyondMost: number;
}

// BACKUP_FILE_ENDINGS, hasBackupEnding, pathParts and folderOrder are a deliberate copy of how
// MnemoCode's command line walks a folder (crates/mnemocode-cli/src/commands/card_files.rs, ENDINGS
// and files_at; crates/mnemocode-cli/src/os/files.rs, files_ending): its binding exports only the
// three bounds. A change goes to both.

/** The endings of the files MnemoCode's command line reads in a folder: PDF, PNG and JPEG. */
const BACKUP_FILE_ENDINGS = Object.freeze(["pdf", "png", "jpg", "jpeg"] as const);

/**
 * Whether `name` ends in one of `BACKUP_FILE_ENDINGS`, in any case. A file name whose only dot is
 * its first character, such as ".png", has no ending, as Rust's `Path::extension` reads it.
 */
function hasBackupEnding(name: string): boolean {
  const own = name.slice(name.lastIndexOf("/") + 1);
  const dot = own.lastIndexOf(".");
  const ending = dot < 1 ? "" : own.slice(dot + 1).toLowerCase();
  return (BACKUP_FILE_ENDINGS as readonly string[]).includes(ending);
}

/** The folders of `name` below the folder picked, and its own name last. */
function pathParts(name: string): string[] {
  const parts = name.split("/");
  // A folder's files are named from the folder picked, which is not a level below it.
  return parts.length > 1 ? parts.slice(1) : parts;
}

/**
 * The order in which MnemoCode's command line reads a folder: the files of a folder by name, then
 * each folder inside it by name, with its files and folders, in turn.
 */
function folderOrder(left: PickedFile, right: PickedFile): number {
  const a = pathParts(left.name);
  const b = pathParts(right.name);
  for (let at = 0; ; at++) {
    const aFile = at === a.length - 1;
    const bFile = at === b.length - 1;
    if (aFile !== bFile) return aFile ? -1 : 1;
    const x = a[at] ?? "";
    const y = b[at] ?? "";
    if (x !== y) return x < y ? -1 : 1;
    if (aFile) return 0;
  }
}

/**
 * The files of a pick that are read, as MnemoCode's command line reads a folder: those whose names
 * end in .pdf, .png, .jpg or .jpeg, at most `bounds.depth` folders below the folder picked, in its
 * order, up to `bounds.files`; each file above `bounds.fileBytes` set aside by name; empty files
 * skipped. Files of other endings are counted, not read, and do not count toward the most files.
 */
export function admitPick<File extends PickedFile>(
  files: readonly File[],
  bounds: PickBounds = pickBounds(),
): AdmittedPick<File> {
  const named = files.filter((file) => hasBackupEnding(file.name));
  const shallow = named.filter((file) => pathParts(file.name).length - 1 <= bounds.depth);
  const kept = [...shallow].sort(folderOrder).slice(0, bounds.files);
  return {
    bounds,
    read: kept.filter((file) => file.size > 0 && file.size <= bounds.fileBytes),
    tooLarge: kept.filter((file) => file.size > bounds.fileBytes).map((file) => file.name),
    otherEndings: files.length - named.length,
    tooDeep: named.length - shallow.length,
    beyondMost: shallow.length - kept.length,
  };
}

/** One backup or set of shares that MnemoCode found, as the page lists it: nothing secret. */
export interface FoundBackup {
  readonly label: string;
  readonly note: string;
  /** Why it cannot be read yet, such as "1 share, 2 needed". */
  readonly trouble: string | undefined;
  /** What is wrong with files of it that are not needed. */
  readonly warning: string | undefined;
  readonly files: readonly string[];
  readonly isShares: boolean;
  /** The members of its set that were found, from 1. */
  readonly members: readonly number[];
  /** The group of each member found, from 1, in the order of `members`. */
  readonly groups: readonly number[];
  /** How many shares restore it, for a set of one group. */
  readonly needed: number | undefined;
  /** How many cards, decoys included: the page asks how many words the phrase has. */
  readonly cards: number | undefined;
  readonly form: EncodedFormat | "legend" | undefined;
}

/**
 * What an entry says of the members of its set found, with how many are needed: by group where
 * they come from several groups or from another than the first, since members of different groups
 * may share a number.
 */
export function membersFound(entry: FoundBackup): string {
  const needed = entry.needed === undefined ? "" : `; ${entry.needed} needed`;
  if (entry.members.length === 0) return `Shares found: none${needed}.`;
  if (entry.groups.every((group) => group === 1))
    return `Shares found: ${entry.members.join(", ")}${needed}.`;
  const byGroup = new Map<number, number[]>();
  for (const [at, member] of entry.members.entries()) {
    const group = entry.groups[at] ?? 1;
    byGroup.set(group, [...(byGroup.get(group) ?? []), member]);
  }
  const groups = [...byGroup].map(([group, members]) => `${members.join(", ")} of group ${group}`);
  return `Shares found: ${groups.join("; ")}${needed}.`;
}

/**
 * What the page says of `other` files that gave nothing, as MnemoCode counts them in
 * `FoundBackups.other`: files of another kind, QR codes that hold no backup, and files past the
 * card codes that one pick reads at most.
 */
export function otherFilesNote(other: number): string {
  const files = other === 1 ? "1 file gave" : `${other.toLocaleString("en-US")} files gave`;
  return `${files} nothing: no backup MnemoCode reads, such as a QR code of something else, or past the most card codes one pick reads.`;
}

/**
 * What the page says where a pick was read only in part: a backup or a share may be among what was
 * not read, so the page offers none of those found as the only one or as complete.
 */
export const READ_IN_PART_NOTE =
  "The files hold more than was read: other backups or shares may be among what was not read, so none of those found is the only one, nor known to be complete.";

/**
 * Whether a pick was read only in part: its cards held more codes than one pick reads, which
 * MnemoCode says (`FoundBackups.incomplete`), or it held more files than MnemoCode reads
 * (`backupFolderMaxFiles`), which the page left aside. The one rule for both: a backup past what
 * was read may be missing.
 */
function readInPart(found: FoundBackups, pick: AdmittedPick<PickedFile>): boolean {
  return found.incomplete || pick.beyondMost > 0;
}

/** What the page says of the files of `pick` that gave nothing: `other` of them, or were not read. */
function asideNotes(other: number, pick: AdmittedPick<PickedFile>): string[] {
  const { bounds, tooLarge, tooDeep, beyondMost } = pick;
  const were = (count: number): string => (count === 1 ? "was" : "were");
  return [
    ...(other === 0 ? [] : [otherFilesNote(other)]),
    ...(tooLarge.length === 0 ? [] : [`Too large to read: ${tooLarge.join(", ")}.`]),
    ...(tooDeep === 0
      ? []
      : [
          `${tooDeep.toLocaleString("en-US")} ${tooDeep === 1 ? "file" : "files"} more than ${foldersDown(bounds.depth)} ${were(tooDeep)} left aside.`,
        ]),
    ...(beyondMost === 0
      ? []
      : [
          `Only the first ${bounds.files.toLocaleString("en-US")} files were read; ${beyondMost.toLocaleString("en-US")} more ${were(beyondMost)} left aside.`,
        ]),
  ];
}

/** What the chosen entry gives to the form it fills, as a person would type it. */
export type ChosenBackup =
  | {
      readonly kind: "backup";
      readonly text: string;
      readonly form: EncodedFormat | "legend" | undefined;
      /** Cards, decoys included: the word count is asked. */
      readonly cards: number | undefined;
    }
  | { readonly kind: "shares"; readonly shares: readonly string[] };

/** How far the reading of a pick has come. */
export interface PickProgress {
  readonly read: number;
  readonly total: number;
}

/**
 * The backups MnemoCode found in the files of a pick, kept in MnemoCode's memory until one is
 * chosen or the list goes; the list itself holds nothing secret.
 */
export class FoundBackupList implements Disposable {
  readonly #found: FoundBackups;
  readonly entries: readonly FoundBackup[];
  /**
   * Whether the pick was read only in part (READ_IN_PART_NOTE): none of the entries is then the
   * only one, nor known to be complete, and the page chooses none of them by itself.
   */
  readonly readInPart: boolean;
  /**
   * Files that gave nothing: of another ending, or read and found to hold no backup, a QR code of
   * something else and a file past the most card codes of a pick included.
   */
  readonly other: number;
  /** What the page says of the files of the pick that were not read; empty where all were. */
  readonly aside: readonly string[];

  constructor(found: FoundBackups, pick: AdmittedPick<PickedFile>) {
    this.#found = found;
    this.other = found.other + pick.otherEndings;
    this.readInPart = readInPart(found, pick);
    this.aside = [...asideNotes(this.other, pick), ...(this.readInPart ? [READ_IN_PART_NOTE] : [])];
    this.entries = Array.from({ length: found.count }, (_, at) => ({
      label: found.label(at) ?? "",
      note: found.note(at) ?? "",
      trouble: found.trouble(at),
      warning: found.warning(at),
      files: found.files(at),
      isShares: found.isShares(at),
      members: [...found.members(at)],
      groups: [...found.groups(at)],
      needed: found.needed(at),
      cards: found.cards(at),
      // A share's own form is no form of a backup's codes: a set is restored from its shares.
      form: found.isShares(at) ? undefined : backupForm(found.form(at)),
    }));
  }

  /** The codes or shares of the entry at `at`; refused for one that cannot be read yet. */
  chosen(at: number): ChosenBackup {
    const entry = this.entries[at];
    if (entry === undefined) throw new Error("Choose a backup or a set of shares from the list.");
    if (entry.trouble !== undefined) throw new Error(entry.trouble);
    if (entry.isShares) return { kind: "shares", shares: this.#found.shares(at) };
    return {
      kind: "backup",
      text: this.#found.text(at) ?? "",
      form: entry.form,
      cards: entry.cards,
    };
  }

  [Symbol.dispose](): void {
    this.#found.free();
  }
}

/**
 * Reads the files of a pick into MnemoCode one at a time: each file's bytes are read, handed over
 * and wiped, then the page is given a turn, so that progress shows and `stopped` ends the reading
 * between files. `root` is the folder picked, which MnemoCode leaves out of the notes.
 */
export async function readBackupFiles<File extends PickedFile>(
  pick: AdmittedPick<File>,
  read: (file: File) => Promise<Uint8Array>,
  options: Readonly<{
    root: string | undefined;
    onProgress: (progress: PickProgress) => void;
    stopped: () => boolean;
  }>,
): Promise<FoundBackupList | undefined> {
  const files = new (mnemocode().BackupFiles)();
  // `finish` takes the files over; until then they are freed here.
  let finished = false;
  try {
    for (const [at, file] of pick.read.entries()) {
      options.onProgress({ read: at, total: pick.read.length });
      const bytes = await read(file);
      try {
        if (options.stopped()) return undefined;
        files.add(bytes, file.name);
      } finally {
        bytes.fill(0);
      }
      // A turn for the page between files: its progress line and its Cancel button.
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (options.stopped()) return undefined;
    }
    options.onProgress({ read: pick.read.length, total: pick.read.length });
    // `finish` consumes the object before MnemoCode reads `root`: freed by it even when it refuses.
    finished = true;
    return new FoundBackupList(files.finish(options.root), pick);
  } finally {
    if (!finished) files.free();
  }
}
