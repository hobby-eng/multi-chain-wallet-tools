import assert from "node:assert/strict";
import { MnemoCodePipeline } from "../browser-regressions/mnemocode-pipeline.mjs";
import { readFileSync } from "node:fs";
import { BrowserFixtures } from "../browser-regressions/fixtures.mjs";
import { mnemoCodeInNode } from "../browser-regressions/mnemocode-in-node.mjs";
import { shownField } from "./shown-secret.mjs";

// The public BIP39 test phrase of the fixtures and MnemoCode's published date example only. Repair
// words, each feature working and refused: Encode with 3 or 6 of them and its MNC2 record, Decode of
// codes that end with them, a ? filled and a code put right, the MNC2 record read whole, the
// written-copy check, Re-encode and Forgotten's date search through them, and a QR code read whole.
const { mnemonic } = BrowserFixtures;
const DATES = "23-09-2026";

const tab = (page, name) =>
  page.locator(`[data-operation-tab][aria-controls="mnemocode-${name}-panel"]`).click();

/** Encode's codes, with the repair words chosen, and the record it saves. */
async function encoded(page, { mode, format, repair }) {
  await tab(page, "create");
  await page.locator("#mnemocode-encode-mode").selectOption(mode);
  await page.locator("#mnemocode-encode-format").selectOption(format);
  if (mode !== "direct") await page.locator("#mnemocode-encode-dates").fill(DATES);
  await page.locator("#mnemocode-encode-repair").selectOption(repair);
  await page.locator("#mnemocode-create-backup").click();
  const codes = page.locator("#mnemocode-encode-result > .share-secret").first();
  await codes.waitFor();
  // Save record, as Copy, waits until the codes are shown.
  await page.locator("#toggle-mnemocode-created").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#mnemocode-encode-save-record").click(),
  ]);
  return {
    // What the codes are, in the "?" of What to write down.
    label: (await page.locator("#mnemocode-encode-codes-note").textContent()) ?? "",
    codes: ((await codes.textContent()) ?? "").split(" "),
    record: readFileSync(await download.path(), "utf8"),
  };
}

/** Decode's answer for `text`, with the repair words and the word count chosen. */
async function decoded(page, text, { mode, repair = "", words = "" }) {
  await tab(page, "decode");
  await page.locator("#mnemocode-decode-mode").selectOption(mode);
  if (mode !== "direct") await page.locator("#mnemocode-decode-dates").fill(DATES);
  await page.locator("#mnemocode-decode-words").selectOption(words);
  await page.locator("#mnemocode-input").fill(text);
  if (!(await page.locator("#mnemocode-decode-repair").isDisabled()))
    await page.locator("#mnemocode-decode-repair").selectOption(repair);
  await page.locator("#decode-mnemocode").click();
  const result = page.locator("#mnemocode-decode-result");
  await page.waitForFunction(
    () => (document.querySelector("#mnemocode-decode-result")?.textContent ?? "") !== "",
  );
  const phrase = result.locator("textarea").first();
  return {
    text: await result.innerText(),
    phrase: (await phrase.count()) === 0 ? undefined : await shownField(phrase),
  };
}

/**
 * Codes with `?` at `unread` and, at `wrong`, another of their own codes, a word of the same form,
 * places from 0.
 */
function damaged(codes, { unread, wrong }) {
  const copy = [...codes];
  if (unread !== undefined) copy[unread] = "?";
  if (wrong !== undefined) copy[wrong] = codes.find((code) => code !== codes[wrong]);
  return copy.join(" ");
}

export class MnemoCodeRepairWordsCase {
  /** Encode with repair words and its MNC2 record; Decode through them; the refusals of each. */
  static async encodeAndDecode(context, profile, run, openWithLinkedPhrase) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
    const made = await encoded(page, { mode: "seedshift", format: "english", repair: "3" });
    // What the codes are, and that the repair words come last, in the "?" of What to write down.
    assert.match(made.label, /, then 3 repair words\./u);
    assert.match(
      made.label,
      /The last 3 codes are repair words: write them after the codes, in this order\./u,
    );
    assert.equal(made.codes.length, 15);
    assert.equal(made.record, `MNC2:seedshift:english:12+3:${made.codes.join(" ")}`);
    // The sheet for heirs names the repair words of the encoded copy, from the choices above.
    await page.locator("#mnemocode-heirs").check();
    await MnemoCodePipeline.createBackup(page);
    const { bytes } = MnemoCodePipeline.entry(
      await MnemoCodePipeline.backupZip(page),
      /heirs.*\.pdf$/u,
    );
    assert.equal(bytes.subarray(0, 5).toString("latin1"), "%PDF-");
    // A ? filled and a wrong code put right, with no word count: the count of the codes tells it.
    const read = await decoded(page, damaged(made.codes, { unread: 1, wrong: 7 }), {
      mode: "seedshift",
      repair: "3",
    });
    assert.equal(read.phrase, mnemonic, read.text);
    assert.match(read.text, /Replaced by the repair words: the code at place 8\./u);
    assert.match(read.text, /Filled in by the repair words: the code at place 2\./u);
    assert.match(read.text, /Correct the written copy/u);
    // Six repair words, Direct Unicode codes, every code apart.
    const six = await encoded(page, { mode: "direct", format: "unicode", repair: "6" });
    assert.equal(six.codes.length, 18);
    assert.match(six.record, /^MNC2:direct:unicode:12\+6:/u);
    const unicode = await decoded(page, damaged(six.codes, { unread: 0 }), {
      mode: "direct",
      repair: "6",
      words: "12",
    });
    assert.equal(unicode.phrase, mnemonic, unicode.text);
    // Refused: twelve codes said to end with 3 repair words; the Original Seedshift and colors.
    const plain = made.codes.slice(0, 12).join(" ");
    const tooFew = await decoded(page, plain, { mode: "seedshift", repair: "3" });
    assert.equal(tooFew.phrase, undefined);
    assert.match(
      tooFew.text,
      /^These codes are no seed phrase of 12 to 24 words followed by 3 repair words/u,
    );
    await tab(page, "create");
    for (const [mode, format, why] of [
      ["seedshift-legacy", "english", /The Original Seedshift takes no repair words\./u],
      ["direct", "colors", /^Colors take no repair words/u],
    ]) {
      await page.locator("#mnemocode-encode-mode").selectOption(mode);
      await page.locator("#mnemocode-encode-format").selectOption(format);
      assert.equal(
        await page.locator("#mnemocode-encode-repair").evaluate((field) => field.value),
        "",
      );
      assert.equal(
        await page.locator('#mnemocode-encode-repair option[value="3"]').isDisabled(),
        true,
      );
      assert.match((await page.locator("#mnemocode-encode-repair-note").textContent()) ?? "", why);
    }
    assert.equal(run.requests.length, 0);
    run.checks.push(
      "MnemoCode repair words: Encode with 3 (English, Seedshift) and 6 (Unicode, Direct), MNC2 record saved, the sheet for heirs saved; Decode filled a ? and put a wrong code right with and without a word count; refused: 12 codes said to end with repair words, the Original Seedshift and colors offer none.",
    );
  }

  /** An MNC2 record read whole; the written-copy check, Re-encode and Forgotten through it. */
  static async recordAndTabs(context, profile, run, openWithLinkedPhrase, waitText) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
    const made = await encoded(page, { mode: "seedshift", format: "indexes", repair: "6" });
    // The written-copy check reads the codes through their repair words and names each place.
    const check = page.locator("#mnemocode-encode-check-section");
    // Folded under the result until opened.
    assert.equal(await check.getAttribute("open"), null);
    await check.locator(":scope > summary").click();
    assert.match(
      (await check.locator("#mnemocode-encode-check-repair-note").textContent()) ?? "",
      /^Type the codes with their 6 repair words/u,
    );
    await page.locator("#mnemocode-encode-check-backup").fill(damaged(made.codes, { wrong: 13 }));
    await page.locator("#mnemocode-encode-check-dates").fill(DATES);
    await page.locator("#mnemocode-encode-check").click();
    assert.equal(
      await page.locator("#mnemocode-encode-check-result").innerText(),
      "The word number at place 14 differs from the result.",
    );
    // Decode: an MNC2 record names its repair words; a word count of another length is refused.
    const record = damaged(made.record.split(" "), { unread: 3 });
    // The record names its mode: Seedshift chosen here only shows the dates field.
    const read = await decoded(page, record, { mode: "seedshift" });
    assert.equal(read.phrase, mnemonic, read.text);
    assert.match(
      await page.locator("#mnemocode-decode-record-note").innerText(),
      /^MNC2 record · mode seedshift · BIP39 word numbers \(1–2048\), with repair words\./u,
    );
    assert.equal(await page.locator("#mnemocode-decode-repair").isDisabled(), true);
    const held = await decoded(page, made.record, { mode: "seedshift", words: "15" });
    assert.match(
      held.text,
      /The record holds 12 words and repair words after them, not 15 words\./u,
    );
    // Re-encode reads the record through its repair words.
    await tab(page, "reencode");
    await page.locator("#mnemocode-reencode-input").fill(record);
    await page.locator("#mnemocode-reencode-dates").fill(DATES);
    await page.locator("#mnemocode-reencode-read").click();
    await page.locator("#mnemocode-reencode-confirmation:not([hidden])").waitFor();
    assert.match(
      await page.locator("#mnemocode-reencode-result").innerText(),
      /Filled in by the repair words: the code at place 4\./u,
    );
    // Forgotten: the dates of the record, a digit forgotten, searched against the wallet.
    await tab(page, "forgotten");
    await page.locator("#mnemocode-forgotten-kind-date").check();
    await page.locator("#mnemocode-forgotten-codes").fill(made.record);
    await page.locator("#mnemocode-forgotten-dates").fill("?3-09-2026");
    await page.locator("#mnemocode-forgotten-wallet-fingerprint-choice").check();
    await page.locator("#mnemocode-forgotten-wallet-fingerprint").fill("73c5da0a");
    await page.locator("#mnemocode-forgotten-search").click();
    await waitText(page, "#mnemocode-forgotten-status", /Search complete/u);
    assert.match(await page.locator("#mnemocode-forgotten-result").innerText(), /Matched 1 of/u);
    assert.equal(run.requests.length, 0);
    run.checks.push(
      "MnemoCode MNC2 record (word numbers, Seedshift, 6 repair words): the written-copy check names a miswritten repair word; Decode fills a ? of the record and refuses another word count; Re-encode reads it through its repair words; Forgotten searches its dates.",
    );
  }

  /** A QR code of a record, or of codes, read whole: a word count chosen before cuts nothing. */
  static async qrReadWhole(context, profile, run, openWithLinkedPhrase, waitText) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
    const mnemocode = await mnemoCodeInNode();
    // The public BIP39 vector of 24 words: entropy of zero bytes.
    const twentyFour = `${"abandon ".repeat(23)}art`;
    const backup = mnemocode.EncodedBackup.encode(twentyFour, undefined, "unicode", "direct");
    const codes = backup.codes();
    backup.free();
    await tab(page, "decode");
    await page.locator("#mnemocode-decode-mode").selectOption("direct");
    await page.locator("#mnemocode-decode-words").selectOption("12");
    const chooser = page.locator("#mnemocode-decode-panel label.file-choice").filter({
      hasText: "Import QR image",
    });
    await chooser.locator('input[type="file"]').setInputFiles({
      name: "codes-qr.png",
      mimeType: "image/png",
      buffer: Buffer.from(mnemocode.qrPng(codes)),
    });
    await waitText(page, "#mnemocode-decode-codes-note", /fingerprint/u);
    await page.locator("#decode-mnemocode").click();
    const phrase = page.locator("#mnemocode-decode-result textarea").first();
    await phrase.waitFor();
    assert.equal(await shownField(phrase), twentyFour);
    // The same codes typed, written apart, are cut to the word count chosen, as printed cards end
    // with decoys.
    await page.locator("#mnemocode-input").fill(codes.match(/.{4}/gu).join(" "));
    await page.locator("#decode-mnemocode").click();
    await waitText(page, "#mnemocode-decode-result", /checksum|phrase/iu);
    assert.notEqual(
      await page
        .locator("#mnemocode-decode-result textarea")
        .first()
        .evaluate((field) => field.value)
        .catch(() => ""),
      twentyFour,
    );
    assert.equal(run.requests.length, 0);
    run.checks.push(
      "MnemoCode Decode: the codes of a QR code are read whole, a word count of 12 chosen before cuts none of the 24; the same codes typed are cut to it (AUD-019-FUN001).",
    );
  }
}
