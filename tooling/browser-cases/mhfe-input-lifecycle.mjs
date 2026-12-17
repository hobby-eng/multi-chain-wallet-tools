import assert from "node:assert/strict";
import { MHFE_ZERO_12 } from "../../test/support/mhfe-zero-12.ts";
import { shownSecret } from "./shown-secret.mjs";

// MHFE's public full-size zero-12 vector and independently generated four-word repair card.
const CONTAINER = MHFE_ZERO_12.container;
const CARD = MHFE_ZERO_12.repairWords.split(" ");
// The page's admission of an MHFE field: MHFE's typed line (TYPED_LINE_BYTES), in raw UTF-8 bytes.
// A copy of MHFE_INPUT_TEXT_BYTES (packages/recovery-backup/src/mhfe-input-text.ts), which this Node
// script cannot import: a change goes to both.
const RAW_INPUT_BYTES = 8192;

/** Actual host/WASM repair and raw-input admission; no Argon2 recovery or application-module fake. */
export class MhfeInputLifecycleCase {
  #page;
  constructor(page) {
    this.#page = page;
  }

  /** Checks both raw overflow paths, one exact card, and one repaired public container. */
  async run() {
    const page = this.#page;
    await page.locator('#mhfe-panel [aria-controls="mhfe-create-panel"]').click();
    const raw = " ".repeat(RAW_INPUT_BYTES + 1);
    await page.locator("#mhfe-source").fill(raw);
    assert.equal(
      (await page.locator("#mhfe-source").evaluate((field) => field.value)).length,
      raw.length,
    );
    await page.locator("#mhfe-encrypt").click();
    await this.#refusal("#mhfe-encrypt-status");
    assert.equal(await page.locator("#mhfe-encrypt-result").locator("textarea").count(), 0);
    assert.equal(await page.locator("#mhfe-source").evaluate((field) => field.value), raw);
    await page.locator('#mhfe-panel [aria-controls="mhfe-repair-panel"]').click();
    await page.locator("#mhfe-repair-words-container").fill(CONTAINER);
    await page.locator("#mhfe-repair-words-count").selectOption("4");
    await page.locator("#mhfe-repair-words-run").click();
    const card = page.locator("#mhfe-repair-words-result .mhfe-repair-grid");
    await card.waitFor();
    // AUD-035-SEC001: the concealed card holds no word until Show.
    assert.ok((await card.locator("span").allTextContents()).every((text) => text === "Hidden"));
    assert.deepEqual(
      await shownSecret(
        page
          .locator("#mhfe-repair-words-result")
          .getByRole("button", { name: "Show repair words" }),
        () => card.locator("span").allTextContents(),
      ),
      CARD.map((word, at) => `${at + 1}/${CARD.length} ${word}`),
    );
    // Hide conceals the card again; Show and Hide may leave its classes in another order.
    assert.deepEqual((await card.getAttribute("class")).split(" ").toSorted(), [
      "concealed",
      "mhfe-repair-grid",
      "share-secret",
    ]);
    const damaged = CONTAINER.split(" ");
    damaged[2] = "?";
    await page.locator("#mhfe-repair-container").fill(damaged.join(" "));
    await page.locator("#mhfe-repair-card").fill(CARD.join(" "));
    await page.locator("#mhfe-repair-container-run").click();
    const recovered = page.locator("#mhfe-repair-container-result textarea");
    await recovered.waitFor();
    assert.equal(
      await shownSecret(
        page
          .locator("#mhfe-repair-container-result")
          .getByRole("button", { name: "Show container" }),
        () => recovered.evaluate((field) => field.value),
      ),
      CONTAINER,
    );
    assert.ok((await recovered.getAttribute("class")).includes("concealed"));
    await page.locator("#mhfe-repair-card").fill("a".repeat(RAW_INPUT_BYTES + 1));
    await page.locator("#mhfe-repair-container-run").click();
    await this.#refusal("#mhfe-repair-container-result");
    assert.equal(await page.locator("#mhfe-repair-container-result textarea").count(), 0);
    return {
      exactCard: true,
      repairedPublicContainer: true,
      rawEncodeRefused: true,
      rawRepairRefused: true,
      argon2RecoveryRun: false,
    };
  }

  async #refusal(selector) {
    await this.#page.waitForFunction(
      ({ selector, limit }) =>
        document.querySelector(selector).textContent.includes(`longer than ${limit} bytes`),
      { selector, limit: RAW_INPUT_BYTES.toLocaleString("en-US") },
    );
  }
}
