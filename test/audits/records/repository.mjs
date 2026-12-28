/**
 * The repository as the collection sees it: its root, its files and Git. Every other module of
 * report-versions reads and lists files through this one.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The repository root: this module lives in test/audits/records/. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

/** A repository file's text. */
export const read = (path) => readFileSync(join(ROOT, path), "utf8");

/** Whether a repository path is a file. */
export const isFile = (path) =>
  statSync(join(ROOT, path), { throwIfNoEntry: false })?.isFile() ?? false;

export function git(...args) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
}

/** Git-visible files (tracked and untracked, not ignored) that exist, repository-relative. */
export function visibleFiles() {
  return [...new Set(git("ls-files", "-co", "--exclude-standard", "-z").split("\0"))]
    .filter((name) => name !== "" && isFile(name))
    .sort();
}
