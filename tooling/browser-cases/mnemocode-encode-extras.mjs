import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import decodeQr from "qr/decode.js";
import { BrowserFixtures } from "../browser-regressions/fixtures.mjs";
import { mnemoCodeInNode } from "../browser-regressions/mnemocode-in-node.mjs";
import {
  assertSamePixels,
  canvasSize,
  pngPixels,
  qrImagePixels,
  qrImageState,
} from "../browser-regressions/qr-pixels.mjs";

// The public BIP39 test phrase of the fixtures, MnemoCode's published date example and synthetic
// visible texts only. Encode as MnemoCode 0.3.0 asks: the Seedshift dates last, and the record kept
// as the hidden record of a QR code whose visible text the person chooses, read back by Decode,
// with an empty text refused.
const { mnemonic } = BrowserFixtures;
const DATES = "23-09-2026";

const tab = (page, name) =>
  page.locator(`[data-operation-tab][aria-controls="mnemocode-${name}-panel"]`).click();

export class MnemoCodeEncodeExtrasCase {
  /** Encode's dates field is the last choice, above Create record, at the page's width. */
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
    assert.ok(dates < (await top("#encode-mnemocode")));
    assert.equal(run.requests.length, 0);
    run.checks.push(
      "MnemoCode Encode asks the Seedshift dates last: below the mode, the representation, the repair words and the masked words, above Create record.",
    );
  }

  /** A record kept behind a chosen visible text, saved as PNG and read back by Decode. */
  static async hiddenRecord(context, profile, run, openWithLinkedPhrase, waitText) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
    await tab(page, "create");
    const section = page.locator("#mnemocode-hidden-section");
    assert.equal(await section.isHidden(), true, "no record, no hidden QR");
    await page.locator("#mnemocode-encode-mode").selectOption("seedshift");
    await page.locator("#mnemocode-encode-format").selectOption("english");
    await page.locator("#mnemocode-encode-dates").fill(DATES);
    await page.locator("#mnemocode-encode-repair").selectOption("3");
    await page.locator("#encode-mnemocode").click();
    await page.locator("#mnemocode-encode-result article").first().waitFor();
    await section.locator(":scope > summary").click();
    // Refused: an empty visible text.
    await page.locator("#mnemocode-hidden-decoy-kind").selectOption("text");
    await page.locator("#mnemocode-hidden-make").click();
    const result = page.locator("#mnemocode-hidden-result");
    await waitText(page, "#mnemocode-hidden-result", /^Fill in the decoy's text\.$/u);
    assert.equal(await result.locator("article").count(), 0);
    // Working: a chosen text, the record shown, the PNG saved.
    await page.locator("#mnemocode-hidden-decoy-text-text").fill("Meeting at noon");
    await page.locator("#mnemocode-hidden-make").click();
    const card = result.locator("article");
    await card.waitFor();
    assert.equal(await card.locator(".decoy-text").innerText(), "Meeting at noon");
    const save = card.getByRole("button", {
      name: "Save the QR code with the record hidden as PNG",
    });
    assert.equal(await save.isDisabled(), true, "saved only once the record is shown");
    // MnemoCode's PNG itself, blurred until Show record.
    const image = card.locator(".qr-image");
    assert.equal(await qrImageState(image), "concealed");
    await page.locator("#toggle-mnemocode-hidden-result").click();
    assert.equal(await qrImageState(image), "shown");
    const record = (await card.locator(".share-secret").textContent()) ?? "";
    assert.match(record, /^MNC2:seedshift:english:12\+3:/u);
    const [download] = await Promise.all([page.waitForEvent("download"), save.click()]);
    assert.equal(download.suggestedFilename(), "text-qr.png");
    const png = readFileSync(await download.path());
    const mnemocode = await mnemoCodeInNode();
    assert.equal(mnemocode.readHiddenQrPng(png), record);
    const shown = await qrImagePixels(image);
    assertSamePixels(shown, pngPixels(png), "The hidden record's QR shown");
    assert.equal(decodeQr(shown), "Meeting at noon");
    const canvas = await image.locator("canvas").elementHandle();
    // Decode's QR import reads the hidden record, and the phrase comes back.
    await tab(page, "decode");
    await page.locator("#mnemocode-decode-mode").selectOption("seedshift");
    await page.locator("#mnemocode-decode-dates").fill(DATES);
    const chooser = page.locator("#mnemocode-decode-panel label.file-choice").filter({
      hasText: "Import QR image",
    });
    await chooser.locator('input[type="file"]').setInputFiles({
      name: "text-qr.png",
      mimeType: "image/png",
      buffer: png,
    });
    await waitText(page, "#mnemocode-decode-record-note", /^MNC2 record/u);
    await page.locator("#decode-mnemocode").click();
    const phrase = page.locator("#mnemocode-decode-result textarea").first();
    await phrase.waitFor();
    assert.equal(await phrase.inputValue(), mnemonic);
    // A new result takes the QR and its pixels away.
    await tab(page, "create");
    await page.locator("#mnemocode-encode-format").selectOption("indexes");
    assert.equal(await result.locator("article").count(), 0);
    assert.deepEqual(await canvasSize(canvas), [0, 0]);
    assert.equal(run.requests.length, 0);
    run.checks.push(
      'MnemoCode hidden record: an MNC2 record kept behind the visible text "Meeting at noon", its PNG shown pixel for pixel and concealed with the record, saved only once shown, read back by MnemoCode and by Decode\'s QR import; an empty text refused; the QR goes with its result.',
    );
  }
}
