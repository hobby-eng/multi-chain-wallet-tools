import assert from "node:assert/strict";
import { shownSecret } from "./shown-secret.mjs";

const PHRASE = `${"abandon ".repeat(11)}about`; // Published BIP39 zero-entropy phrase.
/** The child wallet's passphrase: the passphrase of the official BIP39 test vectors. */
const CHILD_PASSPHRASE = "TREZOR";

/** The first main row's address, or null before the main results show one. */
const mainAddress = (page) =>
  page.evaluate(
    () =>
      document
        .querySelector('#address-list [data-copy-field="address"]')
        ?.parentElement?.querySelector(".value")?.textContent ?? null,
  );

/**
 * The Child seeds block between steps 01 and 02. Its switch row shows on load; ticking it opens the
 * block, which derives beside the main results without hiding them; Enter in one of its fields
 * starts its own derivation; and unticking it closes the block and empties every value it showed.
 */
export class Bip85BlockCase {
  static async run(page, coin) {
    await page.locator("#crypto-self-test-status.passed").waitFor();
    await page.locator("#clear-all").click();
    assert.deepEqual(
      await page.evaluate(() => {
        const follows = (first, next) =>
          Boolean(
            document.querySelector(first).compareDocumentPosition(document.querySelector(next)) &
            Node.DOCUMENT_POSITION_FOLLOWING,
          );
        return [
          follows(".input-panel", "#bip85-option"),
          follows("#bip85-option", "#bip85-panel"),
          follows("#bip85-panel", "#derivation-panel"),
        ];
      }),
      [true, true, true],
    );
    assert.equal(await page.locator("#include-bip85").isVisible(), true);
    assert.equal(await page.locator("#bip85-panel").isHidden(), true);

    await page.locator("#count").fill("1");
    await page.locator("#mnemonic").fill(PHRASE);
    await page.waitForFunction(() => document.querySelector("#address-list .value") !== null);
    const first = await mainAddress(page);
    await page.locator("#include-bip85").check();
    await page.locator("#bip85-result").waitFor({ state: "visible" });
    // AUD-035-SEC001: the concealed child holds no secret until Show.
    assert.equal(await page.locator("#bip85-output").evaluate((field) => field.value), "Hidden");
    const child = await shownSecret(page.locator("#toggle-bip85-secret"), () =>
      page.locator("#bip85-output").evaluate((field) => field.value),
    );
    assert.equal(child.split(" ").length, 12);
    assert.equal(await page.locator("#results").isVisible(), true);
    assert.equal(await page.locator("#derive-button").isVisible(), true);

    // The main derivation keeps working beside the open block and leaves its child alone.
    await page.locator("#start").fill("1");
    // The rows go first and come back with the new start: wait for a new address, not for none.
    await page.waitForFunction(
      (previous) =>
        ![previous, null, undefined].includes(
          document
            .querySelector('#address-list [data-copy-field="address"]')
            ?.parentElement?.querySelector(".value")?.textContent,
        ),
      first,
    );
    const second = await mainAddress(page);
    assert.equal(
      await shownSecret(page.locator("#toggle-bip85-secret"), () =>
        page.locator("#bip85-output").evaluate((field) => field.value),
      ),
      child,
    );

    // Enter in a field of the block derives its child, not the main results.
    await page.evaluate(() => {
      window.__mainRows = document.getElementById("address-list").firstElementChild;
    });
    await page.locator("#bip85-index").fill("1");
    await page.locator("#bip85-index").press("Enter");
    await page.waitForFunction(
      () => document.getElementById("bip85-path")?.textContent === "m/83696968'/39'/0'/12'/1'",
    );
    await page.locator("#bip85-result").waitFor({ state: "visible" });
    const indexOne = await shownSecret(page.locator("#toggle-bip85-secret"), () =>
      page.locator("#bip85-output").evaluate((field) => field.value),
    );
    assert.notEqual(indexOne, child);
    assert.equal(await page.evaluate(() => window.__mainRows?.isConnected === true), true);
    assert.equal(await mainAddress(page), second);

    await page.locator("#open-bip85-wallet").click();
    await page.locator("#bip85-wallet-coin").selectOption(coin);
    await page.locator("#bip85-wallet-count").fill("1");
    await page.locator("#bip85-child-passphrase").fill(CHILD_PASSPHRASE);
    await page.locator("#derive-bip85-wallet").click();
    await page.locator("#bip85-wallet-results").waitFor({ state: "visible" });
    await page.waitForFunction(() => document.querySelector("#bip85-wallet-list .value") !== null);

    // Unticking closes the block and empties what it showed; the main results stay.
    await page.evaluate(() => {
      window.__retiredChildNodes = [
        ...document.querySelectorAll("#bip85-wallet-results .secret-value, #bip85-wallet-list"),
      ];
    });
    await page.locator("#include-bip85").uncheck();
    assert.equal(await page.locator("#bip85-panel").isHidden(), true);
    assert.equal(await page.locator("#bip85-output").evaluate((field) => field.value), "");
    assert.equal(
      await page.locator("#bip85-child-passphrase").evaluate((field) => field.value),
      "",
    );
    assert.equal(await page.locator("#bip85-wallet-results").isHidden(), true);
    assert.equal(await page.locator("#bip85-wallet-list").textContent(), "");
    assert.equal(
      await page.evaluate(() => {
        const retired = window.__retiredChildNodes;
        delete window.__retiredChildNodes;
        delete window.__mainRows;
        return retired.length > 0 && retired.every((node) => node.textContent === "");
      }),
      true,
    );
    assert.equal(await mainAddress(page), second);

    // Ticked again, the block derives the phrase above anew, with the index it kept.
    await page.locator("#include-bip85").check();
    await page.locator("#bip85-result").waitFor({ state: "visible" });
    assert.equal(
      await shownSecret(page.locator("#toggle-bip85-secret"), () =>
        page.locator("#bip85-output").evaluate((field) => field.value),
      ),
      indexOne,
    );
    await page.locator("#derive-form [data-clear-tab]").click();
    assert.equal(await page.locator("#include-bip85").isChecked(), false);
    assert.equal(await page.locator("#bip85-panel").isHidden(), true);
    return {
      switchBetweenSteps01And02: true,
      mainResultsBesideBlock: true,
      enterDerivesChild: true,
      untickEmptiesBlock: true,
    };
  }
}
