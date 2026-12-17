import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { BrowserFixtures } from "../browser-regressions/fixtures.mjs";
import { MnemoCodePipeline } from "../browser-regressions/mnemocode-pipeline.mjs";
import { smoothPicture } from "../../test/support/synthetic-png.mjs";
import { shownField } from "./shown-secret.mjs";

// The public BIP39 test phrase of the fixtures, MnemoCode's published date example and a synthetic
// picture only; every file read back is one the page saved itself.
const DATES = "23-09-2026";
const SMOOTH = Buffer.from(smoothPicture());
const FOREIGN = Buffer.from("%PDF-1.7\n%%EOF\n");

/** The folder of the files picked: the ignored results folder, since a pick mixes no buffers. */
const FOLDER = resolve("test-results/mnemocode-backup-files");

/** Files as the person picks them: each written to the folder and picked by its path. */
function picked(files) {
  mkdirSync(FOLDER, { recursive: true });
  return files.map((file) => {
    const path = resolve(FOLDER, file.name);
    writeFileSync(path, file.buffer);
    return path;
  });
}

/** A file one byte over MnemoCode's limit. */
function oversizedFile() {
  return { name: "large.pdf", buffer: Buffer.alloc(64 * 1024 * 1024 + 1) };
}

/**
 * Cards, a QR code image, a pattern and share patterns, all made by the Encode button: the
 * first two in the ZIP of a backup of colors, the pattern in the ZIP of an Embroidery, and the share
 * patterns each from its own Save button.
 */
async function makeFiles(page, waitText) {
  await page.locator("#mnemocode-encode-format").selectOption("colors");
  await page.locator("#mnemocode-card-file-format").selectOption("pdf");
  await page.locator("#mnemocode-card-page-size").selectOption("a6");
  await page.locator("#mnemocode-encode-qr").selectOption("ordinary");
  await MnemoCodePipeline.createBackup(page);
  const zipped = await MnemoCodePipeline.backupZip(page);
  const cards = MnemoCodePipeline.entry(zipped, /^cards/u);
  const qr = MnemoCodePipeline.entry(zipped, /^qr-code\.png$/u);
  await page.locator("#mnemocode-encode-format").selectOption("embroidery");
  await page.locator("#mnemocode-stitch-picture").setInputFiles({
    name: "smooth.png",
    mimeType: "image/png",
    buffer: SMOOTH,
  });
  await page.locator("#mnemocode-stitch-size:not([disabled])").waitFor();
  await MnemoCodePipeline.createBackup(page);
  await waitText(page, "#mnemocode-stitch-status", /^Pattern made in /u);
  const pattern = MnemoCodePipeline.entry(
    await MnemoCodePipeline.backupZip(page),
    /^cross-stitch-pattern\.pdf$/u,
  );
  await page.locator("#mnemocode-split-set").selectOption("2 of 3");
  await MnemoCodePipeline.createBackup(page);
  await waitText(page, "#mnemocode-stitch-status", /^Share patterns made in /u);
  // Each share's pattern reports its rows and how far it looks from the picture.
  for (const share of [1, 2, 3])
    assert.match(
      await page.locator("#mnemocode-stitch-result").textContent(),
      new RegExp(
        `Share ${share}: \\d+ rows · \\d+\\.\\d apart from the picture, seen from a little distance\\.`,
        "u",
      ),
    );
  const shares = [];
  for (const share of [1, 2, 3])
    shares.push(await MnemoCodePipeline.savedFile(page, `Save share ${share} pattern (PDF)`));
  return { cards, qr, pattern, shares };
}

/** Picks `files` in the tab `prefix` and waits for the list. */
async function pick(page, prefix, files, waitText) {
  await page.locator(`#mnemocode-${prefix}-files-pick`).setInputFiles(picked(files));
  await waitText(page, `#mnemocode-${prefix}-files-status`, /found\./u);
  return page.locator(`#mnemocode-${prefix}-files-list article`);
}

/** Decode, Re-encode's sibling, and Restore read the backups the page saved, from a pick of files. */
export class MnemoCodeBackupFilesCase {
  static async run(context, profile, run, openSeedShiftEncoding, waitText) {
    const { page } = await openSeedShiftEncoding(context, profile, run);
    const files = await makeFiles(page, waitText);
    assert.equal(files.cards.name, "cards-a6.pdf");
    assert.equal(files.qr.name, "qr-code.png");
    assert.deepEqual(
      files.shares.map((share) => share.name),
      ["share-1-pattern.pdf", "share-2-pattern.pdf", "share-3-pattern.pdf"],
    );
    const oversized = oversizedFile();

    // Decode: everything at once; the foreign PDF is read and counted, a text file counted without
    // being read, as the command line reads only PDF, PNG and JPEG names; the oversized one named.
    await page.locator('[data-operation-tab][aria-controls="mnemocode-decode-panel"]').click();
    assert.match(
      (await page.locator("#mnemocode-decode-files-note").textContent()) ?? "",
      /At most 1,024 of them are read, up to 6 folders down, each file at most 64 MiB\.$/u,
    );
    const entries = await pick(
      page,
      "decode",
      [
        files.cards,
        files.qr,
        files.pattern,
        { name: "letter.pdf", buffer: FOREIGN },
        { name: "notes.txt", buffer: FOREIGN },
        oversized,
      ],
      waitText,
    );
    assert.match(
      await page.locator("#mnemocode-decode-files-status").innerText(),
      /^3 found\. 2 files gave nothing: no backup MnemoCode reads, such as a QR code of something else, or past the most card codes one pick reads\. Too large to read: large\.pdf\.$/u,
    );
    assert.equal(await entries.count(), 3);
    // The pattern's legend: the legend does not say the Seedshift, which the mode chosen says.
    await entries
      .filter({ hasText: "Cross-stitch backup" })
      .getByRole("button", { name: "Read this backup" })
      .click();
    assert.equal(await entries.count(), 0, "the list goes once an entry is chosen");
    await page.locator("#mnemocode-decode-mode").selectOption("seedshift");
    await page.locator("#mnemocode-decode-dates").fill(DATES);
    await page.locator("#decode-mnemocode").click();
    const output = page.locator("#mnemocode-decode-result textarea").first();
    await output.waitFor();
    assert.equal(await shownField(output), BrowserFixtures.mnemonic);
    // The cards: their last cards are decoys, so the word count is asked.
    const again = await pick(page, "decode", [files.cards, files.qr], waitText);
    await again
      .filter({ hasText: "Cards of a backup" })
      .getByRole("button", { name: "Read this backup" })
      .click();
    await waitText(page, "#mnemocode-decode-result", /choose how many words the seed phrase has/u);
    assert.equal(
      await page.locator("#mnemocode-decode-format").evaluate((field) => field.value),
      "colors",
    );
    await page.locator("#mnemocode-decode-words").selectOption("12");
    await page.locator("#decode-mnemocode").click();
    await output.waitFor();
    assert.equal(await shownField(output), BrowserFixtures.mnemonic);

    // Restore: a complete set of share patterns, and an incomplete one.
    await page.locator('[data-operation-tab][aria-controls="mnemocode-restore-panel"]').click();
    const incomplete = await pick(page, "restore", [files.shares[1]], waitText);
    assert.match(await incomplete.innerText(), /Incomplete: /u);
    assert.equal(
      await incomplete.getByRole("button", { name: "Restore from these shares" }).isDisabled(),
      true,
    );
    const sets = await pick(page, "restore", [files.shares[0], files.shares[2]], waitText);
    assert.match(await sets.innerText(), /Shares found: 1, 3; 2 needed\./u);
    await sets.getByRole("button", { name: "Restore from these shares" }).click();
    await page.locator("#mnemocode-restore-mode").selectOption("seedshift");
    await page.locator("#mnemocode-restore-dates").fill(DATES);
    await page.locator("#mnemocode-restore").click();
    await waitText(page, "#mnemocode-restore-status", /The phrase is restored\./u);
    assert.equal(
      await shownField(page.locator("#mnemocode-restore-result textarea").last()),
      BrowserFixtures.mnemonic,
    );
    assert.deepEqual(run.requests, []);
    run.checks.push(
      "Cards, a QR code image, a pattern and share patterns saved by the page are picked as files: Decode lists them, counts a foreign PDF and a text file, names an oversized file, reads the pattern's legend with the Seedshift chosen and the cards with the word count asked; Restore restores a complete set of share patterns and refuses an incomplete one.",
    );
  }
}
