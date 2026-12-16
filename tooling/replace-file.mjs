// Writing built and generated files without following a link at their place or above it. It imports
// Node's own modules only, as the release workflow runs some of its callers without installed
// packages.
import { randomBytes } from "node:crypto";
import { lstatSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** The repository: every file the build and its generators write lies under it. */
const REPOSITORY_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** Whether `path` lies under `root`. */
function within(root, path) {
  const inside = relative(resolve(root), resolve(path));
  return inside !== "" && !isAbsolute(inside) && inside !== ".." && !inside.startsWith(`..${sep}`);
}

/**
 * Refuses `path` when a folder between `root` and it is a symbolic link: a release record or an
 * executable written there would land wherever the link leads (AUD-036-BLD001). The folder must
 * exist.
 */
export function assertUnlinkedFolders(root, path) {
  const folder = dirname(resolve(path));
  if (realpathSync(folder) !== join(realpathSync(root), relative(resolve(root), folder)))
    throw new Error(
      `${relative(root, path)} lies behind a symbolic link; nothing is written there.`,
    );
}

/**
 * The root whose folders `path` is checked below: `root` when given, the repository when the path
 * lies in it, none for a file elsewhere, such as a test's temporary folder.
 */
function checkedRoot(path, root) {
  if (root !== undefined) return root;
  return within(REPOSITORY_ROOT, path) ? REPOSITORY_ROOT : undefined;
}

/** A new name beside `path` for what is written or kept there for a moment. */
function besideName(path, kind) {
  return resolve(
    dirname(path),
    `.${basename(path)}.${process.pid}.${randomBytes(6).toString("hex")}.${kind}`,
  );
}

/** Writes `data` to a new file at `path`, refusing one that exists, a link included. */
function writeNew(path, data, mode) {
  // "wx" creates the file and refuses one that exists, a link included.
  writeFileSync(path, data, mode === undefined ? { flag: "wx" } : { flag: "wx", mode });
}

/**
 * Writes `data` to `path` through a new file beside it, which then takes the name: a symbolic link
 * already at `path` is replaced, never followed, so that its target keeps its bytes, and a failed
 * write leaves the previous file as it was (AUD-035-BLD002). A folder between `root` (by default
 * the repository, for a path in it) and the file that is a symbolic link is refused before
 * anything is written (AUD-036-BLD001). `mode`, for an executable, is the new file's permissions.
 */
export function replaceFile(path, data, mode, root) {
  const checked = checkedRoot(path, root);
  if (checked !== undefined) assertUnlinkedFolders(checked, path);
  const temporary = besideName(path, "partial");
  try {
    writeNew(temporary, data, mode);
    renameSync(temporary, path);
  } catch (error) {
    // A file that "wx" refused is not this call's; one it began or could not rename is.
    if (error?.code !== "EEXIST") rmSync(temporary, { force: true });
    throw error;
  }
}

/**
 * Writes every `{ path, data, mode }` of `entries`, or none of them: each is written first to a new
 * file beside its place, and only once all are written do they take their names, each previous file
 * kept under a name of its own until the last one did. A failure that the process survives, while
 * the files are written or take their names, puts the previous files back and removes the new
 * ones, so that a set of generated files and the record that names them is not left half old and
 * half new (AUD-037-BLD003). A process killed between two renames can still leave the set mixed,
 * beside `.previous` and `.partial` files; the integrity and record checks then refuse it until it
 * is written again. Folders are checked as replaceFile checks them. `rename` stands in for
 * renameSync in the tests that make it fail.
 */
export function replaceFiles(entries, { root, rename = renameSync } = {}) {
  const paths = entries.map(({ path }) => resolve(path));
  if (new Set(paths).size !== paths.length) throw new Error("A file is given more than once.");
  for (const path of paths) {
    const checked = checkedRoot(path, root);
    if (checked !== undefined) assertUnlinkedFolders(checked, path);
    if (lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true)
      throw new Error(`${path} is a folder; no file replaces it.`);
  }
  const staged = [];
  try {
    for (const [index, { data, mode }] of entries.entries()) {
      const path = defined(paths[index]);
      const temporary = besideName(path, "partial");
      // Staged before it is written, so that a write that fails part way is removed too.
      staged.push({ path, temporary, previous: null, placed: false });
      writeNew(temporary, data, mode);
    }
    for (const entry of staged) {
      // A link at the place is kept as the link, never followed: its target keeps its bytes.
      if (lstatSync(entry.path, { throwIfNoEntry: false }) !== undefined) {
        const previous = besideName(entry.path, "previous");
        rename(entry.path, previous);
        entry.previous = previous;
      }
      rename(entry.temporary, entry.path);
      entry.placed = true;
    }
  } catch (error) {
    restoreStaged(staged, rename);
    throw error;
  }
  for (const { previous } of staged) if (previous !== null) rmSync(previous, { force: true });
}

/**
 * Puts every previous file of `staged` back, newest first, and removes what was written: each entry
 * is `{ path, temporary, previous, placed }`, its new file at `temporary` or, once `placed`, at
 * `path`, and the file it replaced at `previous` (null for none).
 */
export function restoreStaged(staged, rename = renameSync) {
  for (const entry of [...staged].reverse()) {
    try {
      if (entry.placed) rmSync(entry.path, { force: true });
      if (entry.previous !== null) rename(entry.previous, entry.path);
      rmSync(entry.temporary, { force: true });
    } catch {
      // The other entries are still put back; the failure that started this is the one reported.
    }
  }
}

function defined(value) {
  if (value === undefined) throw new Error("A file has no place.");
  return value;
}
