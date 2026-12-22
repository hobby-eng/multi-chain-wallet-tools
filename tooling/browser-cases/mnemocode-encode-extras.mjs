import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import decodeQr from "qr/decode.js";
import { DecoyForm, decoyText } from "../browser-regressions/decoy-samples.mjs";
import { BrowserFixtures } from "../browser-regressions/fixtures.mjs";
import { mnemoCodeInNode } from "../browser-regressions/mnemocode-in-node.mjs";
import { MnemoCodePipeline } from "../browser-regressions/mnemocode-pipeline.mjs";
import {
  assertSamePixels,
  canvasSize,
  pngPixels,
  qrImagePixels,
  qrImageState,
} from "../browser-regressions/qr-pixels.mjs";
import { shownField, shownSecret } from "./shown-secret.mjs";

// The public BIP39 test phrase of the fixtures, MnemoCode's published date example and synthetic
// visible texts only. Encode as MnemoCode 0.3.0 asks: the Seedshift dates last, and the codes kept
// in a decoy QR whose visible text the person chooses, read back by Decode, with an empty text
// refused.
const { mnemonic } = BrowserFixtures;
const DATES = "23-09-2026";

const tab = (page, name) =>
  page.locator(`[data-operation-tab][aria-controls="mnemocode-${name}-panel"]`).click();

export class MnemoCodeEncodeExtrasCase {
  /** Encode's dates field is the last choice, above the Encode button, at the page's width. */
  static async datesLast(context, profile, run, openWithLinkedPhrase) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
    await tab(page, "create");
    await page.locator("#mnemocode-encode-mode").selectOption("seedshift");
    await page.locator("#mnemocode-encode-format").selectOption("indexes");
    await page.locator("#mnemocode-show-masked-words").waitFor();
    const top = async (selector) => (await page.locator(selector).boundingBox())?.y ?? NaN;
    const dates = await top("#mnemocode-encode-dates-field");
    for (const before of [
      "#mnemocode-encode-format",
      "#mnemocode-encode-repair",
      "#mnemocode-show-masked-words",
    ])
      assert.ok((await top(before)) < dates, before);
    assert.ok(dates < (await top("#mnemocode-create-backup")));
    assert.equal(run.requests.length, 0);
    run.checks.push(
      "MnemoCode Encode asks the Seedshift dates last: below the mode, the representation, the repair words and the masked words, above the Encode button.",
    );
  }

  /**
   * Encode's QR choice "Hidden in a decoy QR": the codes kept behind a chosen visible text, shown
   * in the QR code block, saved as PNG and read back by Decode.
   */
  static async hiddenRecord(context, profile, run, openWithLinkedPhrase, waitText) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
    await tab(page, "create");
    const block = page.locator("#mnemocode-qr-output");
    const decoy = page.locator("#mnemocode-encode-qr-decoy");
    assert.equal(await decoy.isHidden(), true, "the decoy's fields show only for a decoy QR");
    await page.locator("#mnemocode-encode-mode").selectOption("seedshift");
    await page.locator("#mnemocode-encode-format").selectOption("english");
    await page.locator("#mnemocode-encode-qr").selectOption("hidden");
    assert.equal(await decoy.isVisible(), true);
    await page.locator("#mnemocode-encode-qr-decoy-kind").selectOption("text");
    await page.locator("#mnemocode-encode-dates").fill(DATES);
    // Refused: an empty visible text, and nothing of the backup stays.
    await page.locator("#mnemocode-create-backup").click();
    await waitText(page, "#mnemocode-backup-status", /^Fill in the decoy's text\.$/u);
    assert.equal(await block.isHidden(), true);
    assert.equal(await page.locator("#mnemocode-backup-files button").count(), 0);
    // Working: a chosen text, the QR code shown, the PNG saved.
    await page.locator("#mnemocode-encode-qr-decoy-text-text").fill("Meeting at noon");
    await page.locator("#mnemocode-create-backup").click();
    await waitText(page, "#mnemocode-backup-status", /^Backup made · /u);
    const image = block.locator(".qr-image");
    await image.waitFor();
    const save = page.locator("#mnemocode-qr-save");
    // MnemoCode's PNG itself, concealed until Show; Save as PNG only while it is shown.
    assert.equal(await qrImageState(image), "concealed");
    assert.equal(await save.isHidden(), true);
    await page.locator("#toggle-mnemocode-qr").click();
    assert.equal(await qrImageState(image), "shown");
    assert.equal(await save.isVisible(), true);
    const written =
      (await shownSecret(page.locator("#toggle-mnemocode-created"), () =>
        page.locator("#mnemocode-encode-result > .share-secret").first().textContent(),
      )) ?? "";
    const [download] = await Promise.all([page.waitForEvent("download"), save.click()]);
    assert.equal(download.suggestedFilename(), "qr-code.png");
    const png = readFileSync(await download.path());
    // It hides the codes as written, as MnemoCode's encode --qr-hidden does.
    const mnemocode = await mnemoCodeInNode();
    assert.equal(mnemocode.readHiddenQrPng(png), written);
    const shown = await qrImagePixels(image);
    assertSamePixels(shown, pngPixels(png), "The hidden codes' QR shown");
    assert.equal(decodeQr(shown), "Meeting at noon");
    // The backup's ZIP holds the same PNG.
    const zipped = MnemoCodePipeline.entry(
      await MnemoCodePipeline.backupZip(page),
      /^qr-code\.png$/u,
    );
    assert.deepEqual(new Uint8Array(zipped.bytes), new Uint8Array(png));
    await page.locator("#toggle-mnemocode-qr").click();
    assert.equal(await save.isHidden(), true);
    const canvas = await image.locator("canvas").elementHandle();
    // Decode's QR import reads the hidden codes, and the phrase comes back.
    await tab(page, "decode");
    await page.locator("#mnemocode-decode-mode").selectOption("seedshift");
    await page.locator("#mnemocode-decode-dates").fill(DATES);
    const chooser = page.locator("#mnemocode-decode-panel label.file-choice").filter({
      hasText: "Import QR image",
    });
    await chooser.locator('input[type="file"]').setInputFiles({
      name: "qr-code.png",
      mimeType: "image/png",
      buffer: png,
    });
    await page.waitForFunction(() => document.querySelector("#mnemocode-input")?.value !== "");
    await page.locator("#decode-mnemocode").click();
    const phrase = page.locator("#mnemocode-decode-result textarea").first();
    await phrase.waitFor();
    assert.equal(await shownField(phrase), mnemonic);
    // Another choice takes the QR and its pixels away.
    await tab(page, "create");
    await page.locator("#mnemocode-encode-format").selectOption("indexes");
    assert.equal(await block.isHidden(), true);
    assert.equal(await block.locator(".qr-image").count(), 0);
    assert.deepEqual(await canvasSize(canvas), [0, 0]);
    await MnemoCodeEncodeExtrasCase.#generated(page, waitText);
    assert.equal(run.requests.length, 0);
    run.checks.push(
      "Encode's decoy QR: the codes kept behind the visible text \"Meeting at noon\", shown concealed in the QR code block with Save as PNG only while shown, the PNG equal to the ZIP's and read back by MnemoCode and by Decode's QR import; an empty text refused; the QR goes with its backup; Generate's plausible contact, new on each click, shown by the decoy QR made with it.",
    );
  }

  /**
   * Generate fills the contact with plausible samples, new on each click, and the backup's decoy
   * QR shows the second set. Its "?" leads to the section of the QR code in docs/HELP.md.
   */
  static async #generated(page, waitText) {
    const decoy = new DecoyForm(page, "mnemocode-encode-qr");
    await decoy.assertHelp("deriver-mnemocode-encode-qr");
    const values = await decoy.generate("contact");
    await page.locator("#mnemocode-create-backup").click();
    await waitText(page, "#mnemocode-backup-status", /^Backup made · /u);
    const image = page.locator("#mnemocode-qr-output .qr-image");
    await image.waitFor();
    await page.locator("#toggle-mnemocode-qr").click();
    assert.equal(decodeQr(await qrImagePixels(image)), decoyText("contact", values));
    await page.locator("#toggle-mnemocode-qr").click();
  }
}
