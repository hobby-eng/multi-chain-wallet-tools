import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import decodeQr from "qr/decode.js";
import { mnemoCodeInNode } from "../browser-regressions/mnemocode-in-node.mjs";
import { pngPixels, qrImageState } from "../browser-regressions/qr-pixels.mjs";
import { shownField } from "./shown-secret.mjs";

// Published BIP39 zero-entropy phrase; only synthetic shares and records are generated.
const PHRASE = `${"abandon ".repeat(11)}about`;

/**
 * The share tabs, each with its ids, what Create needs beyond the phrase, the label of its cards'
 * Save PNG, and how many of its shares Restore needs.
 */
const TABS = [
  {
    prefix: "slip39",
    panel: "slip39",
    source: "#slip39-source-mnemonic",
    fields: { "#slip39-threshold": "2", "#slip39-count": "3" },
    create: "#create-slip39-shares",
    restore: "#restore-slip39-shares",
    label: (index) => `share ${index + 1}`,
    needed: 2,
  },
  {
    prefix: "sskr",
    panel: "sskr",
    source: "#sskr-source",
    fields: {},
    create: "#create-sskr",
    restore: "#restore-sskr",
    label: (index) => `share ${index + 1}`,
    needed: 2,
  },
  {
    prefix: "codex32",
    panel: "codex32",
    source: "#codex32-source",
    fields: { "#codex32-threshold": "2", "#codex32-count": "3" },
    create: "#create-codex32",
    restore: "#restore-codex32",
    label: (index) => `share ${index + 1}`,
    needed: 2,
  },
  {
    prefix: "envelope",
    panel: "gordian-envelope",
    source: "#envelope-source",
    fields: {},
    create: "#create-envelope",
    restore: "#restore-envelope",
    label: () => "seed envelope record",
    needed: 1,
  },
];

const restoreFields = {
  slip39: "#slip39-shares",
  sskr: "#sskr-shares",
  codex32: "#codex32-shares",
};

/**
 * Each share tab's QR codes, inside its share cards: concealed with the shares until Show, saved by
 * the card's Save PNG; in a build with MnemoCode, each share or record hidden in its own decoy QR,
 * whose saved PNG holds its own decoy and the share, and restores the phrase.
 */
export class ShareDecoyQrCase {
  static async run(page) {
    const done = [];
    await page.locator("#recovery-backup-mode").click();
    for (const tab of TABS) {
      const button = page.locator(`[data-recovery-tab][aria-controls="${tab.panel}-panel"]`);
      if ((await button.count()) === 0) continue;
      done.push(`${tab.prefix}: ${await ShareDecoyQrCase.#tab(page, tab, button)}`);
    }
    return done.join("; ");
  }

  static async #tab(page, tab, button) {
    await button.click();
    await ShareDecoyQrCase.#operation(page, tab, "create");
    await page.locator(tab.source).fill(PHRASE);
    for (const [field, value] of Object.entries(tab.fields)) await page.locator(field).fill(value);
    await ShareDecoyQrCase.#ordinary(page, tab);
    if ((await page.locator(`#${tab.prefix}-qr-form`).count()) === 0)
      return "QR codes in the cards";
    await ShareDecoyQrCase.#hidden(page, tab);
    return "QR codes in the cards; each in its own decoy QR, restored from saved PNGs";
  }

  static #operation(page, tab, name) {
    return page.locator(`[data-operation-tab][aria-controls="${tab.panel}-${name}-panel"]`).click();
  }

  /** The cards, and their share texts after Show; checks the first card's QR and Save PNG. */
  static async #created(page, tab) {
    const result = `#${tab.prefix}-create-result`;
    const cards = page.locator(`${result} article`);
    await cards.first().waitFor();
    assert.equal(await page.locator(`${result} .qr-trigger, ${result} .decoy-text`).count(), 0);
    const image = cards.first().locator(".qr-image");
    const save = cards
      .first()
      .getByRole("button", { name: `Save the QR code of ${tab.label(0)} as PNG` });
    assert.equal(await qrImageState(image), "concealed", "the QR hides with its share");
    assert.equal(await save.isDisabled(), true);
    await page.locator(`#toggle-${tab.prefix}-created`).click();
    assert.equal(await qrImageState(image), "shown", "Show shows the QR with its share");
    assert.equal(await save.isDisabled(), false);
    const shares = await page.locator(`${result} .share-secret`).allTextContents();
    assert.equal(await cards.count(), shares.length, "one card per share, nothing repeated");
    return { cards, shares };
  }

  static async #save(cards, tab, index) {
    const page = cards.page();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      cards
        .nth(index)
        .getByRole("button", { name: `Save the QR code of ${tab.label(index)} as PNG` })
        .click(),
    ]);
    return { name: download.suggestedFilename(), png: readFileSync(await download.path()) };
  }

  static async #ordinary(page, tab) {
    await page.locator(tab.create).click();
    const { cards, shares } = await ShareDecoyQrCase.#created(page, tab);
    const { png } = await ShareDecoyQrCase.#save(cards, tab, 0);
    assert.equal(decodeQr(pngPixels(png)), shares[0], "the saved PNG is the share's own QR");
    await page.locator(`#toggle-${tab.prefix}-created`).click();
    assert.equal(await qrImageState(cards.first().locator(".qr-image")), "concealed");
  }

  static async #hidden(page, tab) {
    await page.locator(`#${tab.prefix}-qr-form-hidden`).check();
    assert.equal(await page.locator(`#${tab.prefix}-decoy`).isVisible(), true);
    await page.locator(`#${tab.prefix}-decoy-kind`).selectOption("contact");
    await page.locator(`#${tab.prefix}-decoy-generate`).click();
    await page.locator(tab.create).click();
    const { cards, shares } = await ShareDecoyQrCase.#created(page, tab);
    const mnemocode = await mnemoCodeInNode();
    const saved = [];
    for (const index of shares.keys()) saved.push(await ShareDecoyQrCase.#save(cards, tab, index));
    const decoys = saved.map(({ png }) => decodeQr(pngPixels(png)));
    // Generate gives every share its own invented contact; ordinary scanners read only that.
    for (const decoy of decoys) assert.match(decoy, /^BEGIN:VCARD/u);
    assert.equal(new Set(decoys).size, shares.length, "each share has its own decoy");
    for (const [index, { name, png }] of saved.entries()) {
      assert.equal(name, `contact-qr-${index + 1}.png`);
      assert.equal(mnemocode.readHiddenQrPng(png), shares[index], "the hidden record is the share");
    }
    await ShareDecoyQrCase.#restored(page, tab, shares, saved.slice(0, tab.needed));
  }

  /** Imports the saved PNGs under the restore field, and checks the shares and the phrase. */
  static async #restored(page, tab, shares, saved) {
    await ShareDecoyQrCase.#operation(page, tab, "restore");
    const field = restoreFields[tab.prefix] ?? "#envelope-records";
    await page.locator(field).fill("");
    await page
      .locator(`${field} + .field-imports .file-choice input[type=file]`)
      .first()
      .setInputFiles(saved.map(({ name, png }) => ({ name, mimeType: "image/png", buffer: png })));
    await page.waitForFunction((selector) => document.querySelector(selector).value !== "", field);
    assert.deepEqual(
      (await page.locator(field).evaluate((field) => field.value)).trim().split("\n"),
      shares.slice(0, tab.needed),
      "Import QR images reads the shares, not the decoys",
    );
    await page.locator(tab.restore).click();
    const recovered = page.locator(`#${tab.prefix}-restore-result textarea`).first();
    await recovered.waitFor();
    assert.equal(await shownField(recovered), PHRASE);
  }
}
