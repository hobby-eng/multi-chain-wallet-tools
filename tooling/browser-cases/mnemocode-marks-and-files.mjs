import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { BrowserFixtures } from "../browser-regressions/fixtures.mjs";
import { mnemoCodeInNode } from "../browser-regressions/mnemocode-in-node.mjs";
import { shownSecret } from "./shown-secret.mjs";

// The public BIP39 test phrase of the fixtures and MnemoCode's published date example only. Three
// behaviours of MnemoCode 0.3.0, each working and refused: a mark that allows one word is searched,
// a QR code that holds no backup is counted among the files that gave nothing, and a share repair of
// shares with every element marked, which MnemoCode refuses only after minutes, shows its progress
// and stops on Cancel.
const { mnemonic } = BrowserFixtures;

/** The folder of the files picked: the ignored results folder. */
const FOLDER = resolve("test-results/mnemocode-marks-and-files");

/** Writes `files` ({ name, buffer }) to the folder and gives their paths, as a person picks them. */
function picked(files) {
  mkdirSync(FOLDER, { recursive: true });
  return files.map((file) => {
    const path = resolve(FOLDER, file.name);
    writeFileSync(path, file.buffer);
    return path;
  });
}

export class MnemoCodeMarksAndFilesCase {
  /** Forgotten: "abou*" allows one word, which MnemoCode searches; "xyzq*" allows none. */
  static async oneWordMarks(context, profile, run, openWithLinkedPhrase, waitText) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
    await page.locator('[data-operation-tab][aria-controls="mnemocode-forgotten-panel"]').click();
    const result = page.locator("#mnemocode-forgotten-result");
    const status = page.locator("#mnemocode-forgotten-status");
    await page.locator("#mnemocode-forgotten-where-places").check();
    await page.locator("#mnemocode-forgotten-wallet-none").check();
    await page.locator("#mnemocode-forgotten-phrase").fill(mnemonic.replace(/about$/u, "abou*"));
    await page.locator("#mnemocode-forgotten-search").click();
    await waitText(page, "#mnemocode-forgotten-status", /Search complete/u);
    assert.match(await result.innerText(), /^1 candidate\. A valid checksum/mu);
    assert.equal(
      await shownSecret(result.locator(".secret-toggle").first(), () =>
        result.locator(".candidate-found").first().textContent(),
      ),
      "12: about",
    );
    await page.locator("#mnemocode-forgotten-phrase").fill(mnemonic.replace(/about$/u, "xyzq*"));
    await page.locator("#mnemocode-forgotten-search").click();
    await waitText(page, "#mnemocode-forgotten-status", /No BIP39 word starts/u);
    assert.equal(await result.locator(".candidate-found").count(), 0);
    assert.doesNotMatch(await status.innerText(), /xyzq/u, "typed text is never repeated");
    assert.equal(run.requests.length, 0);
    run.checks.push(
      "MnemoCode Forgotten: a mark that allows one word (abou*) is searched and its word named; a prefix of no word is refused without repeating it.",
    );
  }

  /**
   * Forgotten's share repair of two shares with every element marked: the job's line moves while
   * MnemoCode steps it, and Cancel ends it, with its worker and memory, before it refuses them.
   */
  static async allMarkedShares(context, profile, run, openWithLinkedPhrase, waitText) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
    await page.locator('[data-operation-tab][aria-controls="mnemocode-forgotten-panel"]').click();
    await page.locator("#mnemocode-forgotten-kind-share").check();
    // A Bytewords share of 12 words has 29 elements: every one is marked.
    const marked = Array(29).fill("?").join(" ");
    await page.locator("#mnemocode-forgotten-shares").fill(`${marked}\n${marked}`);
    await page.locator("#mnemocode-forgotten-shares-wallet-none").check();
    const repair = page.locator("#mnemocode-forgotten-shares-repair");
    const stop = page.locator("#mnemocode-forgotten-shares-stop");
    const status = "#mnemocode-forgotten-shares-status";
    await repair.click();
    await waitText(page, status, /^Searching · |Search anyway/u);
    // A search larger than the limits is asked about first; the next press answers it.
    if (/Search anyway/u.test(await page.locator(status).innerText())) await repair.click();
    await waitText(page, status, /^Searching · /u);
    const first = await page.locator(status).innerText();
    await page.waitForFunction(
      ({ selector, before }) => {
        const now = document.querySelector(selector)?.textContent ?? "";
        return now.startsWith("Searching · ") && now !== before;
      },
      { selector: status, before: first },
      { timeout: 60_000 },
    );
    assert.equal(await stop.isVisible(), true);
    await stop.click();
    await waitText(page, status, /^Stopped\. The worker and its memory were discarded\.$/u);
    assert.equal(await stop.isVisible(), false);
    assert.equal(await page.locator("#mnemocode-forgotten-shares-result .share-secret").count(), 0);
    assert.equal(run.requests.length, 0);
    run.checks.push(
      "MnemoCode share repair of two shares with every element marked: the progress line moves while MnemoCode steps it, and Cancel ends the job before its refusal.",
    );
  }

  /** Decode's files: a QR code of something else is counted as a file that gave nothing. */
  static async qrOfSomethingElse(context, profile, run, openWithLinkedPhrase, waitText) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
    const mnemocode = await mnemoCodeInNode();
    const encoded = mnemocode.EncodedBackup.encode(mnemonic, "23-09-2026", "english", "seedshift");
    const record = encoded.record();
    encoded.free();
    const backupQr = { name: "backup-qr.png", buffer: Buffer.from(mnemocode.qrPng(record)) };
    const otherQr = {
      name: "wifi-qr.png",
      buffer: Buffer.from(mnemocode.qrPng("WIFI:T:WPA;S:Cafe;P:public-example;;")),
    };
    await page.locator('[data-operation-tab][aria-controls="mnemocode-decode-panel"]').click();
    const status = page.locator("#mnemocode-decode-files-status");
    const pick = page.locator("#mnemocode-decode-files-pick");
    await pick.setInputFiles(picked([backupQr, otherQr]));
    await waitText(page, "#mnemocode-decode-files-status", /found/u);
    assert.equal(
      await status.innerText(),
      "1 found. 1 file gave nothing: no backup MnemoCode reads, such as a QR code of something else, or past the most card codes one pick reads.",
    );
    await pick.setInputFiles(picked([otherQr]));
    await waitText(page, "#mnemocode-decode-files-status", /^No backup/u);
    assert.match(await status.innerText(), /^No backup and no share found\. 1 file gave nothing/u);
    assert.equal(await page.locator("#mnemocode-decode-files-list article").count(), 0);
    assert.equal(run.requests.length, 0);
    run.checks.push(
      "MnemoCode Decode files: a QR code that holds no backup is counted as a file that gave nothing, beside a backup's QR and alone.",
    );
  }
}
