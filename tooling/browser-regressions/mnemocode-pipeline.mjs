// The steps a browser case takes through Encode's pipeline: press the Encode button, wait until it says
// what it made, and save its files from the Save buttons it offers, the ZIP of a backup without a
// split among them.
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";

const STATUS = "#mnemocode-backup-status";

/** Presses the Encode button and waits until it says what it made or why it made nothing. */
async function createBackup(page) {
  await page.locator("#mnemocode-create-backup").click();
  await page.waitForFunction(
    (selector) => {
      const status = document.querySelector(selector);
      return (
        status !== null &&
        (status.classList.contains("warning") ||
          (status.textContent ?? "").startsWith("Backup made"))
      );
    },
    STATUS,
    { timeout: 120_000 },
  );
  return (await page.locator(STATUS).textContent()) ?? "";
}

/** The file that the backup's Save button `label` saves: its name and bytes. */
async function savedFile(page, label) {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 120_000 }),
    page.locator("#mnemocode-backup-files button", { hasText: label }).click(),
  ]);
  const bytes = readFileSync(await download.path());
  // `buffer` too, as the cases name the bytes of a file they pick.
  return { name: download.suggestedFilename(), bytes, buffer: bytes };
}

/** The files in the ZIP of a backup without a split, by name. */
async function backupZip(page) {
  const zip = await savedFile(page, "Save backup (backup.zip)");
  return unzipSync(new Uint8Array(zip.bytes));
}

/** The entry of `entries` whose name `pattern` matches, as a file. */
function entry(entries, pattern) {
  const name = Object.keys(entries).find((key) => pattern.test(key));
  if (name === undefined)
    throw new Error(`No file like ${String(pattern)} in ${Object.keys(entries).join(", ")}`);
  const bytes = Buffer.from(entries[name]);
  return { name, bytes, buffer: bytes };
}

/** Creates a backup without a split and gives the file of its cards. */
async function savedCards(page) {
  const status = await createBackup(page);
  if (!status.startsWith("Backup made")) throw new Error(status);
  return entry(await backupZip(page), /^cards/u);
}

/** The Encode pipeline's steps of the browser cases. */
export const MnemoCodePipeline = Object.freeze({
  createBackup,
  savedFile,
  backupZip,
  entry,
  savedCards,
  STATUS,
});
