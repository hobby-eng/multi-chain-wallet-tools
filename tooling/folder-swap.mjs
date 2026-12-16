// Replacing a folder of built files as one step. It imports Node's own modules only, as its callers
// run in the release workflow without installed packages.
import { cpSync, existsSync, renameSync, rmSync } from "node:fs";

/**
 * Puts back the folder `target` that a swap (replaceFolder) cut off between its two renames left
 * under `<target>.previous`, and removes a `<target>.previous` that a finished swap left behind.
 */
export function recoverInterruptedSwap(target) {
  const previous = `${target}.previous`;
  if (existsSync(previous) && !existsSync(target)) renameSync(previous, target);
  rmSync(previous, { force: true, recursive: true });
}

/**
 * Puts the complete folder `next` in the place of `target`. Each rename is atomic; between the two,
 * the previous folder waits under `<target>.previous`, from where recoverInterruptedSwap restores it
 * if the swap was cut off there. A failure before the swap leaves `target` as it was.
 */
export function replaceFolder(next, target) {
  const previous = `${target}.previous`;
  recoverInterruptedSwap(target);
  if (existsSync(target)) renameSync(target, previous);
  try {
    renameSync(next, target);
  } catch (error) {
    if (existsSync(previous)) renameSync(previous, target);
    throw error;
  }
  rmSync(previous, { force: true, recursive: true });
}

/**
 * Copies the folder `source` into the place of `target` through a complete copy beside it, under
 * `<target>.next`, which `check` judges before it replaces `target`: a copy that fails, is cut off
 * or that `check` refuses leaves `target` as it was (AUD-035-BLD010).
 */
export function replaceFolderWithCopy(source, target, check) {
  const staging = `${target}.next`;
  rmSync(staging, { force: true, recursive: true });
  try {
    cpSync(source, staging, { recursive: true });
    check(staging);
    replaceFolder(staging, target);
  } finally {
    rmSync(staging, { force: true, recursive: true });
  }
}
