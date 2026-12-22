import assert from "node:assert/strict";
import decodeQr from "qr/decode.js";
import { pngPixels } from "../browser-regressions/qr-pixels.mjs";

const PHRASE = `${"abandon ".repeat(11)}about`; // Published BIP39 zero-entropy phrase.
/** The phrase's first Injective account, m/44'/60'/0'/0/0, in both of its forms. */
const ACCOUNT = {
  address: "inj1npvwllfr9dqr8erajqqr6s0vxnk2ak55re90dz",
  evmAddress: "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
};

/**
 * Each form of an Injective account that a row shows has a payment QR code, read back from its
 * drawn picture: the 0x form is in Advanced mode for the coin and in Simple mode too for USDC, and
 * it is the address alone, as inj1… is (AUD-044-UI003).
 */
export class InjectiveAddressQrCase {
  static async run(page) {
    await page.locator("#crypto-self-test-status.passed").waitFor();
    await page.locator("#mnemonic").fill(PHRASE);
    await page.locator("#coin").selectOption("injective");
    await InjectiveAddressQrCase.#shows(page, "basic", ["address"]);
    await InjectiveAddressQrCase.#shows(page, "advanced", ["address", "evmAddress"]);
    await page.locator("#coin").selectOption("usdc");
    await page.locator("#token-network").selectOption("injective");
    await InjectiveAddressQrCase.#shows(page, "basic", ["address", "evmAddress"]);
    await InjectiveAddressQrCase.#shows(page, "advanced", ["address", "evmAddress"]);
    await page.locator("#clear-all").click();
    return { decodedForms: Object.keys(ACCOUNT), contexts: ["injective", "usdc on injective"] };
  }

  /** The row in `mode` shows exactly the account's `forms`, each with the QR code of its text. */
  static async #shows(page, mode, forms) {
    await page.locator(`#mode-${mode}`).click();
    await page.locator("#count").fill("1");
    await page.locator("#derive-button").click();
    const copies = page.locator("#address-list [data-copy-field]");
    await page.waitForFunction((address) => {
      const buttons = document.querySelectorAll('#address-list [data-copy-field="address"]');
      const value = (button) =>
        (button.closest(".table-value-wrap") ?? button.closest(".row"))?.querySelector(".value");
      return buttons.length === 1 && value(buttons[0])?.textContent === address;
    }, ACCOUNT.address);
    const keys = await copies.evaluateAll((buttons) =>
      buttons.map((button) => button.dataset.copyField),
    );
    assert.deepEqual(
      keys.filter((key) => key in ACCOUNT),
      forms,
      `the forms shown in ${mode}`,
    );
    for (const form of forms) {
      const actions = page
        .locator(`#address-list [data-copy-field="${form}"]`)
        .locator(
          "xpath=ancestor::*[contains(@class,'field-actions') or contains(@class,'table-value-wrap')][1]",
        );
      await actions.locator(".qr-trigger").click();
      const picture = actions.locator("svg[role=img]");
      await picture.waitFor({ state: "visible" });
      assert.equal(await actions.locator(".payment-qr-payload").innerText(), ACCOUNT[form]);
      assert.equal(decodeQr(pngPixels(await picture.screenshot())), ACCOUNT[form]);
      await actions.locator(".qr-trigger").click();
    }
  }
}
