import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { BrowserFixtures } from "../browser-regressions/fixtures.mjs";
import { MnemoCodePipeline } from "../browser-regressions/mnemocode-pipeline.mjs";
import { smoothPicture } from "../../test/support/synthetic-png.mjs";
import { shownField } from "./shown-secret.mjs";

// The public BIP39 test phrase of the fixtures, linked from Generate & Derive, MnemoCode's
// published date example and a synthetic picture only.
const DATES = "23-09-2026";
/** The line under the status that says what the backup's ZIP holds, or that shares stay apart. */
const contents = async (page) =>
  (await page.locator("#mnemocode-backup-contents").textContent()) ?? "";
const SMOOTH = Buffer.from(smoothPicture());
const FOLDER = resolve("test-results/mnemocode-pipeline");
const hasPdfText = spawnSync("pdftotext", ["-v"]).error === undefined;

/** The text of a PDF, by Poppler; none where Poppler is missing. */
function pdfText(bytes, name) {
  if (!hasPdfText) return undefined;
  mkdirSync(FOLDER, { recursive: true });
  const path = resolve(FOLDER, name);
  writeFileSync(path, bytes);
  return spawnSync("pdftotext", ["-layout", path, "-"], { encoding: "utf8" }).stdout.replace(
    /\s+/gu,
    " ",
  );
}

/** Files as the person picks them, written to the ignored results folder first. */
function picked(files) {
  mkdirSync(FOLDER, { recursive: true });
  return files.map(({ name, bytes }) => {
    const path = resolve(FOLDER, name);
    writeFileSync(path, bytes);
    return path;
  });
}

const tab = (page, name) =>
  page.locator(`[data-operation-tab][aria-controls="mnemocode-${name}-panel"]`).click();
const summary = (page) => page.locator("#mnemocode-pipeline-summary").textContent();
const heirsLine = (page) => page.locator("#mnemocode-heirs-line").textContent();

/** Opens Encode with the linked phrase, MnemoCode Seedshift and the sheet for heirs wanted. */
async function open(context, profile, run, openWithLinkedPhrase) {
  const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
  await tab(page, "create");
  await page.locator("#mnemocode-encode-mode").selectOption("seedshift");
  await page.locator("#mnemocode-heirs").check();
  return page;
}

/** The sheet for heirs names the backup chosen, where Poppler reads its text. */
function checkSheet(run, bytes, words) {
  assert.equal(bytes.subarray(0, 5).toString("latin1"), "%PDF-");
  const text = pdfText(bytes, "mnemocode-heirs.pdf");
  if (text === undefined) {
    run.checks.push("Poppler's pdftotext is missing: the sheet's words were not read.");
    return;
  }
  for (const word of words) assert.match(text, word);
}

/** A phrase restored from `shares` in Restore, with MnemoCode Seedshift and its dates. */
async function restored(page, waitText, shares) {
  // The first share goes into Decode, which hands it to Restore by itself.
  await tab(page, "decode");
  await page.locator("#mnemocode-input").fill(shares[0]);
  await page.locator("#mnemocode-restore-panel").waitFor({ state: "visible" });
  await page.locator("#mnemocode-restore-mode").selectOption("seedshift");
  await page.locator("#mnemocode-restore-dates").fill(DATES);
  await waitText(page, "#mnemocode-restore-count", /^1 of the 2 shares needed are here\.$/u);
  // The second share completes the set: the restore starts without a press.
  const field = page.locator("#mnemocode-restore-shares");
  await field.fill(`${(await field.evaluate((field) => field.value)).trim()}\n${shares[1]}`);
  await waitText(page, "#mnemocode-restore-count", /^2 of the 2 shares needed are here\.$/u);
  await waitText(page, "#mnemocode-restore-status", /The phrase is restored\./u);
  return shownField(page.locator("#mnemocode-restore-result textarea").last());
}

/** The restored shares again, with the Seedshift answer withdrawn, then denied (AUD-045-FUN001). */
async function unansweredSeedshift(page, waitText) {
  const phrases = page.locator("#mnemocode-restore-result textarea");
  await page.locator("#mnemocode-restore-mode").selectOption("");
  assert.equal(await phrases.count(), 0);
  await page.locator("#mnemocode-restore").click();
  await waitText(page, "#mnemocode-restore-status", /^Choose above whether Seedshift was used/u);
  assert.equal(await phrases.count(), 0);
  await page.locator("#mnemocode-restore-mode").selectOption("direct");
  await waitText(page, "#mnemocode-restore-status", /The phrase is restored\./u);
  assert.notEqual(await shownField(phrases.last()), BrowserFixtures.mnemonic);
  assert.match(
    (await page.locator("#mnemocode-restore-result").textContent()) ?? "",
    /which the shares cannot confirm/u,
  );
}

/** Encode's pipeline once per form, each with the sheet for heirs, read back to the phrase. */
export class MnemoCodePipelineCase {
  /** Codes split 2 of 3: each share and the sheet saved apart, two shares restore the phrase. */
  static async codesShares(context, profile, run, openWithLinkedPhrase, waitText) {
    const page = await open(context, profile, run, openWithLinkedPhrase);
    await page.locator("#mnemocode-encode-format").selectOption("unicode");
    await page.locator("#mnemocode-split-set").selectOption("2 of 3");
    await page.locator("#mnemocode-split-form").selectOption("unicode");
    assert.equal(
      await summary(page),
      "Phrase → MnemoCode Seedshift → Unicode codes · 2 of 3 shares → + heirs sheet",
    );
    // Shares in another form, then a complete copy beside them in the representation: the route
    // names what will be written, as the line of the made backup does (AUD-044-UI004).
    await page.locator("#mnemocode-split-form").selectOption("ur");
    assert.match(await summary(page), /→ Compact UR · 2 of 3 shares → /u);
    await page.locator("#mnemocode-split-copy").check();
    assert.match(
      await summary(page),
      /→ Compact UR · 2 of 3 shares · complete backup in Mapped Unicode code points → /u,
    );
    await page.locator("#mnemocode-split-copy").uncheck();
    await page.locator("#mnemocode-split-form").selectOption("unicode");
    assert.equal(await page.locator("#mnemocode-encode-repair-field").isVisible(), false);
    assert.match(await heirsLine(page), /Shamir shares, 2 of 3, as Unicode codes, .* 12 words\./u);
    // A later answer of stage 3 follows through to the summary and the sheet's line.
    await page.locator("#mnemocode-encode-format").selectOption("embroidery");
    assert.match(await summary(page), /→ Embroidery · 2 of 3 shares → \+ heirs sheet$/u);
    assert.match(await heirsLine(page), /cross-stitch patterns of Shamir shares, 2 of 3/u);
    await page.locator("#mnemocode-encode-format").selectOption("unicode");
    await page.locator("#mnemocode-encode-dates").fill(DATES);
    assert.match(
      await MnemoCodePipeline.createBackup(page),
      /^Backup made · MnemoCode Seedshift · .+ · 2 of 3 shares · 12 words$/u,
    );
    assert.match(await contents(page), /keep the shares apart/u);
    // The shares' own check, folded, takes the place of one copy's.
    assert.equal(await page.locator("#mnemocode-split-check-section").isVisible(), true);
    assert.equal(await page.locator("#mnemocode-encode-check-section").isVisible(), false);
    assert.deepEqual(await page.locator("#mnemocode-backup-files button").allTextContents(), [
      "Save share 1",
      "Save share 2",
      "Save share 3",
      "Save instructions for heirs (PDF)",
    ]);
    const shares = [];
    for (const share of [1, 3]) {
      const file = await MnemoCodePipeline.savedFile(page, `Save share ${share}`);
      assert.equal(file.name, `share-${share}.txt`);
      shares.push(file.bytes.toString("utf8").trim());
    }
    const sheet = await MnemoCodePipeline.savedFile(page, "Save instructions for heirs");
    checkSheet(run, sheet.bytes, [/Restore/u, /MnemoCode Seedshift/u]);
    assert.equal(await restored(page, waitText, shares), BrowserFixtures.mnemonic);
    await unansweredSeedshift(page, waitText);
    assert.deepEqual(run.requests, []);
    run.checks.push(
      "Restore with the Seedshift question open again: the phrase goes, Restore phrase asks for the answer and restores nothing; No Seedshift gives the decoy, with a line that the shares cannot confirm it.",
      "Encode's pipeline, Unicode codes split 2 of 3 with the sheet for heirs: the summary and the sheet's line follow stage 3, each share and the sheet are saved apart; a share typed into Decode goes to Restore by itself, whose live line counts 1 then 2 of the 2 shares needed, and the second share restores the phrase without a press.",
    );
  }

  /** One copy in colors printed as cards: one ZIP; the cards read back to the phrase. */
  static async cards(context, profile, run, openWithLinkedPhrase, waitText) {
    const page = await open(context, profile, run, openWithLinkedPhrase);
    await page.locator("#mnemocode-encode-format").selectOption("colors");
    await page.locator("#mnemocode-card-file-format").selectOption("pdf");
    await page.locator("#mnemocode-card-page-size").selectOption("a6");
    assert.equal(
      await summary(page),
      "Phrase → MnemoCode Seedshift → #RRGGBB colors → cards (PDF) → + heirs sheet",
    );
    // Words print no cards: the cards leave the summary, and the sheet's line names the words.
    await page.locator("#mnemocode-encode-format").selectOption("english");
    assert.equal(await page.locator("#mnemocode-cards-section").isVisible(), false);
    assert.equal(
      await summary(page),
      "Phrase → MnemoCode Seedshift → English BIP39 words → + heirs sheet",
    );
    assert.match(await heirsLine(page), /one encoded copy in English BIP39 words/u);
    await page.locator("#mnemocode-encode-format").selectOption("colors");
    assert.match(await heirsLine(page), /one encoded copy in #RRGGBB colors, .* 12 words\./u);
    await page.locator("#mnemocode-encode-dates").fill(DATES);
    assert.equal(
      await MnemoCodePipeline.createBackup(page),
      "Backup made · MnemoCode Seedshift · #RRGGBB colors · 12 words",
    );
    assert.match(await contents(page), /^backup\.zip holds: record · cards · /u);
    assert.equal(await page.locator("#mnemocode-cards-status").isVisible(), true);
    assert.match(await page.locator("#mnemocode-cards-status").innerText(), /^Cards drawn: /u);
    assert.equal(await page.locator("#mnemocode-encode-check-section").isVisible(), true);
    const zipped = await MnemoCodePipeline.backupZip(page);
    const names = Object.keys(zipped).toSorted();
    assert.equal(names.length, 3, names.join(", "));
    assert.ok(
      names.includes("cards-a6.pdf") && names.includes("mnemocode-heirs.pdf"),
      names.join(),
    );
    assert.ok(names.some((name) => /^mnemocode-[\d.]+-seedshift-colors\.mnc$/u.test(name)));
    checkSheet(run, MnemoCodePipeline.entry(zipped, /heirs/u).bytes, [
      /Decode/u,
      /MnemoCode Seedshift/u,
    ]);
    // Decode reads the printed cards, whose last codes are decoys, with the word count.
    const cards = MnemoCodePipeline.entry(zipped, /^cards/u);
    await tab(page, "decode");
    await page.locator("#mnemocode-decode-files-pick").setInputFiles(picked([cards]));
    await waitText(page, "#mnemocode-decode-files-status", /found\./u);
    await page
      .locator("#mnemocode-decode-files-list article", { hasText: "Cards of a backup" })
      .getByRole("button", { name: "Read this backup" })
      .click();
    await page.locator("#mnemocode-decode-words").selectOption("12");
    await page.locator("#mnemocode-decode-mode").selectOption("seedshift");
    await page.locator("#mnemocode-decode-dates").fill(DATES);
    await page.locator("#decode-mnemocode").click();
    const output = page.locator("#mnemocode-decode-result textarea").first();
    await output.waitFor();
    assert.equal(await shownField(output), BrowserFixtures.mnemonic);
    assert.deepEqual(run.requests, []);
    run.checks.push(
      "Encode's pipeline, colors printed as PDF cards with the sheet for heirs: the summary follows stage 3, one ZIP holds the record, the cards and the sheet, and Decode reads the cards back to the phrase.",
    );
  }

  /** Embroidery split 2 of 3: each share's pattern saved apart, two patterns restore the phrase. */
  static async embroideryShares(context, profile, run, openWithLinkedPhrase, waitText) {
    const page = await open(context, profile, run, openWithLinkedPhrase);
    await page.locator("#mnemocode-encode-format").selectOption("embroidery");
    await page.locator("#mnemocode-split-set").selectOption("2 of 3");
    assert.equal(await page.locator("#mnemocode-split-details").isVisible(), false);
    await page.locator("#mnemocode-stitch-picture").setInputFiles({
      name: "smooth.png",
      mimeType: "image/png",
      buffer: SMOOTH,
    });
    await page.locator("#mnemocode-stitch-size:not([disabled])").waitFor();
    assert.equal(
      await summary(page),
      "Phrase → MnemoCode Seedshift → Embroidery · 2 of 3 shares → + heirs sheet",
    );
    assert.match(await heirsLine(page), /cross-stitch patterns of Shamir shares, 2 of 3/u);
    await page.locator("#mnemocode-encode-dates").fill(DATES);
    assert.equal(
      await MnemoCodePipeline.createBackup(page),
      "Backup made · MnemoCode Seedshift · Embroidery · 2 of 3 shares · 12 words",
    );
    const patterns = [];
    for (const share of [1, 2]) {
      const file = await MnemoCodePipeline.savedFile(page, `Save share ${share} pattern (PDF)`);
      assert.equal(file.name, `share-${share}-pattern.pdf`);
      patterns.push(file);
    }
    const sheet = await MnemoCodePipeline.savedFile(page, "Save instructions for heirs");
    checkSheet(run, sheet.bytes, [/Restore/u, /MnemoCode Seedshift/u]);
    // Restore reads the two patterns' PDFs as a set of shares.
    await tab(page, "restore");
    await page.locator("#mnemocode-restore-files-pick").setInputFiles(picked(patterns));
    await waitText(page, "#mnemocode-restore-files-status", /found\./u);
    await page
      .locator("#mnemocode-restore-files-list article")
      .getByRole("button", { name: "Restore from these shares" })
      .click();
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
      "Encode's pipeline, Embroidery split 2 of 3 with the sheet for heirs: each share's pattern and the sheet are saved apart, and two patterns' PDFs restore the phrase.",
    );
  }
}
