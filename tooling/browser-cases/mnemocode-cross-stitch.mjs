import assert from "node:assert/strict";
import { BrowserFixtures } from "../browser-regressions/fixtures.mjs";
import { MnemoCodePipeline } from "../browser-regressions/mnemocode-pipeline.mjs";
import { flatPicture, smoothPicture } from "../../test/support/synthetic-png.mjs";
import { shownField, shownSecret } from "./shown-secret.mjs";

// The public BIP39 test phrase of the fixtures, MnemoCode's published date example and synthetic
// pictures only.
const DATES = "23-09-2026";

// Pictures of 400 by 300 pixels, as Playwright gives files: in a Buffer.
const SMOOTH = Buffer.from(smoothPicture());
const FLAT = Buffer.from(flatPicture());

/**
 * `line` with one row's stitches changed by one: a row of 1000 stitches or more that is not the
 * biggest, whose last two digits the legend reads, so that only a correction reads it. The row
 * does not end in 9, so that only its last digit changes.
 */
function mistyped(line) {
  const rows = line.split(" ").map((row) => row.split(":").map(Number));
  const biggest = Math.max(...rows.map(([, stitches]) => stitches));
  const at = rows.findIndex(
    ([, stitches]) => stitches >= 1000 && stitches < biggest - 1 && stitches % 10 !== 9,
  );
  assert.notEqual(at, -1, "setup: the legend has a row of 1000 stitches or more");
  rows[at][1] += 1;
  return { line: rows.map((row) => row.join(":")).join(" "), row: at + 1 };
}

/** The id of each element in document order, of those named. */
async function documentOrder(page, ids) {
  return page.evaluate((names) => {
    const all = [...document.querySelectorAll("[id]")].map((element) => element.id);
    return names.map((name) => all.indexOf(name));
  }, ids);
}

/**
 * Encode's Embroidery, chosen as its Representation: a pattern made in MnemoCode's worker, saved
 * with its legend's QR code and read back by Decode; then a 2-of-3 set of share patterns, read
 * back from their typed legends in Restore and from a share's legend in Decode.
 */
export class MnemoCodeCrossStitchCase {
  static async run(context, profile, run, openSeedShiftEncoding, waitText) {
    const { page } = await openSeedShiftEncoding(context, profile, run);
    // Embroidery is the sixth form: its settings come before the dates, as MnemoCode asks them,
    // and its result takes the place of the codes'.
    await page.locator("#mnemocode-encode-format").selectOption("embroidery");
    assert.equal(await page.locator("#mnemocode-codes-output").isVisible(), false);
    assert.equal(await page.locator("#mnemocode-encode-repair-field").isVisible(), false);
    assert.equal(await page.locator("#mnemocode-stitch-settings").isVisible(), true);
    const [settings, dates, made] = await documentOrder(page, [
      "mnemocode-stitch-settings",
      "mnemocode-encode-dates-field",
      "mnemocode-stitch-output",
    ]);
    assert.ok(settings < dates && dates < made, "the dates come after the pattern's settings");
    const make = page.locator("#mnemocode-create-backup");
    const status = "#mnemocode-stitch-status";
    // What stops a backup is said on the pipeline's own line.
    const refused = MnemoCodePipeline.STATUS;
    const picture = page.locator("#mnemocode-stitch-picture");

    await make.click();
    await waitText(page, refused, /^Choose a picture: a PNG, JPEG or WebP file\.$/u);
    // A flat picture cannot hold the phrase: another picture is asked for, and what was typed stays.
    await picture.setInputFiles({ name: "flat.png", mimeType: "image/png", buffer: FLAT });
    await page.locator("#mnemocode-stitch-size:not([disabled])").waitFor();
    await make.click();
    await waitText(page, refused, /Choose another picture or another size/u);
    assert.equal(
      await page.locator("#mnemocode-encode-dates").evaluate((field) => field.value),
      DATES,
    );
    await picture.setInputFiles({ name: "smooth.png", mimeType: "image/png", buffer: SMOOTH });
    // MnemoCode's sizes for the picture on 14-count Aida: the sheets, then a width typed.
    const size = page.locator("#mnemocode-stitch-size");
    await size
      .locator("option", { hasText: /^A\d, / })
      .first()
      .waitFor({ state: "attached" });
    assert.match(
      (await page.locator("#mnemocode-stitch-size-detail").textContent()) ?? "",
      /^More stitches give more detail: a photograph looks real from about \d+ across\.$/u,
    );
    assert.equal(await page.locator("#mnemocode-stitch-size-note").isVisible(), false);
    await size.selectOption("stitches");
    await page.locator("#mnemocode-stitch-width").fill("39");
    await make.click();
    await waitText(page, refused, /^Type a number from \d+ to \d+\.$/u);
    await page.locator("#mnemocode-stitch-width").fill("200");
    await make.click();
    await waitText(page, status, /^Pattern made in /u);

    const legend = page.locator("#mnemocode-stitch-result article .share-secret");
    assert.match((await legend.getAttribute("class")) ?? "", /\bconcealed\b/u);
    assert.match(
      await page.locator("#mnemocode-stitch-result").innerText(),
      /\d+ rows · 200 by 150 stitches, \d+ moved to set the counts/u,
    );
    await page.locator("#toggle-mnemocode-stitch-result").click();
    const line = ((await legend.textContent()) ?? "").trim();
    assert.match(line, /^\d+:\d+(?: \d+:\d+)+$/u);
    // A pattern without a split is saved as one ZIP: its PDF, its legend and the legend's QR code.
    const zipped = await MnemoCodePipeline.backupZip(page);
    assert.deepEqual(Object.keys(zipped).toSorted(), [
      "cross-stitch-legend.png",
      "cross-stitch-legend.txt",
      "cross-stitch-pattern.pdf",
    ]);
    const pdf = MnemoCodePipeline.entry(zipped, /\.pdf$/u).bytes;
    assert.equal(pdf.subarray(0, 5).toString("latin1"), "%PDF-");
    assert.equal(MnemoCodePipeline.entry(zipped, /\.txt$/u).bytes.toString("utf8"), `${line}\n`);
    const qr = MnemoCodePipeline.entry(zipped, /\.png$/u).bytes;
    assert.equal(qr.subarray(1, 4).toString("latin1"), "PNG");
    // Other dates retire the pattern shown.
    await page.locator("#mnemocode-encode-dates").fill("24-09-2026");
    assert.equal(await page.locator("#mnemocode-stitch-result article").count(), 0);

    const output = await decodeLegend(page, waitText, { line, pdf, qr });
    // With the Original Seedshift the pattern names the word to remember, which Decode asks for.
    await page.locator('[data-operation-tab][aria-controls="mnemocode-create-panel"]').click();
    await page.locator("#mnemocode-encode-mode").selectOption("seedshift-legacy");
    // The pattern of the same picture and size, made again in the other mode.
    await page.locator("#mnemocode-encode-dates").fill(DATES);
    await make.click();
    await waitText(page, status, /^Pattern made in /u);
    const word = page.locator("#mnemocode-stitch-result article", {
      has: page.locator("strong", { hasText: "Word to remember" }),
    });
    // MnemoCode TS 0.1.0's vectors end the Original Seedshift codes of this phrase with "addict".
    assert.equal(
      await shownSecret(page.locator("#toggle-mnemocode-stitch-result"), () =>
        word.locator(".share-secret").textContent(),
      ),
      "addict",
    );
    const original = (
      (await shownSecret(page.locator("#toggle-mnemocode-stitch-result"), () =>
        legend.first().textContent(),
      )) ?? ""
    ).trim();
    await page.locator('[data-operation-tab][aria-controls="mnemocode-decode-panel"]').click();
    await page.locator("#mnemocode-decode-mode").selectOption("seedshift-legacy");
    await page.locator("#mnemocode-input").fill(original);
    await page.locator("#mnemocode-decode-dates").fill(DATES);
    await page.locator("#mnemocode-decode-last-word").fill("addict");
    await page.locator("#decode-mnemocode").click();
    await output.waitFor();
    assert.equal(await shownField(output), BrowserFixtures.mnemonic);
    await sharePatterns(page, waitText);
    assert.deepEqual(run.requests, []);
    run.checks.push(
      "Embroidery, chosen as Encode's Representation, makes a pattern in MnemoCode's worker from a synthetic picture on the sizes MnemoCode offers, asks for another picture where one cannot hold the phrase, saves its PDF and its legend's QR code, and Decode reads its legend back from the PDF, the QR code and as typed with one row corrected and named, in the Seedshift chosen; an Original Seedshift pattern names its word to remember and decodes exactly with it; a 2-of-3 set of share patterns restores the phrase from two typed legends in Restore, and a share's legend typed into Decode goes to Restore.",
    );
  }
}

/**
 * A 2-of-3 set of share patterns of the phrase with MnemoCode Seedshift: Restore reads two legends
 * typed, and Decode hands a share's legend to Restore.
 */
async function sharePatterns(page, waitText) {
  await page.locator('[data-operation-tab][aria-controls="mnemocode-create-panel"]').click();
  await page.locator("#mnemocode-encode-mode").selectOption("seedshift");
  await page.locator("#mnemocode-encode-dates").fill(DATES);
  await page.locator("#mnemocode-split-set").selectOption("2 of 3");
  await page.locator("#mnemocode-create-backup").click();
  await waitText(page, "#mnemocode-stitch-status", /^Share patterns made in /u);
  await page.locator("#toggle-mnemocode-stitch-result").click();
  const legends = [];
  for (const share of [1, 2, 3]) {
    const card = page.locator("#mnemocode-stitch-result article", {
      has: page.locator("strong", { hasText: `Share ${share} of 3, legend` }),
    });
    legends.push(((await card.locator(".share-secret").textContent()) ?? "").trim());
  }
  for (const legend of legends) assert.match(legend, /^\d+:\d+(?: \d+:\d+)+$/u);
  // Each share's files have their own Save buttons, so that the shares stay apart.
  const qr = await MnemoCodePipeline.savedFile(page, "Save share 2 QR code (PNG)");
  assert.equal(qr.name, "share-2-qr.png");
  assert.deepEqual(
    (await page.locator("#mnemocode-backup-files button").allTextContents()).slice(0, 2),
    ["Save share 1 pattern (PDF)", "Save share 1 QR code (PNG)"],
  );

  // Restore: the legends of shares 1 and 3, typed one per line.
  await page.locator('[data-operation-tab][aria-controls="mnemocode-restore-panel"]').click();
  await page.locator("#mnemocode-restore-mode").selectOption("seedshift");
  await page.locator("#mnemocode-restore-shares").fill(`${legends[0]}\n${legends[2]}`);
  await page.locator("#mnemocode-restore-dates").fill(DATES);
  await page.locator("#mnemocode-restore").click();
  await waitText(page, "#mnemocode-restore-status", /The phrase is restored\./u);
  assert.equal(
    await shownField(page.locator("#mnemocode-restore-result textarea").last()),
    BrowserFixtures.mnemonic,
  );

  // Decode: a share's legend goes to Restore, which keeps it as the first share.
  await page.locator('[data-operation-tab][aria-controls="mnemocode-decode-panel"]').click();
  await page.locator("#mnemocode-decode-mode").selectOption("seedshift");
  // A share's legend needs no press: Decode sends it to Restore by itself.
  await page.locator("#mnemocode-input").fill(legends[1]);
  await page.locator("#mnemocode-restore-panel").waitFor({ state: "visible" });
  // The share goes first, before those typed earlier.
  const kept = (
    await page.locator("#mnemocode-restore-shares").evaluate((field) => field.value)
  ).split("\n");
  assert.equal(kept[0]?.trim(), legends[1]);
}

/**
 * Decode reads the pattern's legend back: typed with one row mistyped, from the PDF and from the
 * QR code saved beside it. Returns Decode's output field.
 */
async function decodeLegend(page, waitText, { line, pdf, qr }) {
  // Decode reads the legend back, one row mistyped; the legend does not say the Seedshift, so the
  // mode chosen says it: without Seedshift the masked phrase comes back, with it the phrase.
  const typed = mistyped(line);
  await page.locator('[data-operation-tab][aria-controls="mnemocode-decode-panel"]').click();
  await page.locator("#mnemocode-decode-mode").selectOption("direct");
  await page.locator("#mnemocode-input").fill(typed.line);
  await waitText(
    page,
    "#mnemocode-decode-record-note",
    new RegExp(
      `^SeedStitch legend · the word numbers of a seed phrase\\. .* Row ${typed.row} of the legend did not fit;`,
      "u",
    ),
  );
  assert.equal(await page.locator("#mnemocode-decode-dates-field").isVisible(), false);
  await page.locator("#decode-mnemocode").click();
  const output = page.locator("#mnemocode-decode-result textarea").first();
  await output.waitFor();
  assert.notEqual(await shownField(output), BrowserFixtures.mnemonic);
  await page.locator("#mnemocode-decode-mode").selectOption("seedshift");
  await page.locator("#mnemocode-decode-dates").fill(DATES);
  await page.locator("#decode-mnemocode").click();
  await output.waitFor();
  assert.equal(await shownField(output), BrowserFixtures.mnemonic);

  // The saved PDF keeps the legend line on its key page: Decode reads it from the file.
  await page
    .locator(
      '#mnemocode-decode-panel label.file-choice:has-text("Open a cross-stitch pattern (PDF)") input',
    )
    .setInputFiles({
      name: "cross-stitch-pattern.pdf",
      mimeType: "application/pdf",
      buffer: pdf,
    });
  await waitText(
    page,
    "#mnemocode-decode-result",
    /The legend line was read from the pattern: the field holds the word numbers of its phrase\./u,
  );
  assert.match(
    await page.locator("#mnemocode-input").evaluate((field) => field.value),
    /^\d+(?: \d+){11}$/u,
  );
  await page.locator("#mnemocode-decode-format").selectOption("indexes");
  await page.locator("#decode-mnemocode").click();
  await output.waitFor();
  assert.equal(await shownField(output), BrowserFixtures.mnemonic);
  // The QR code saved beside it holds the legend line, which Decode's QR import reads.
  await page.locator("#mnemocode-input").fill("");
  await page
    .locator('#mnemocode-decode-panel label.file-choice:has-text("QR") input')
    .first()
    .setInputFiles({ name: "cross-stitch-legend.png", mimeType: "image/png", buffer: qr });
  await page.waitForFunction(() =>
    /^\d+:\d+(?: \d+:\d+)+$/u.test(document.querySelector("#mnemocode-input")?.value ?? ""),
  );
  assert.equal(await page.locator("#mnemocode-input").evaluate((field) => field.value), line);

  return output;
}
