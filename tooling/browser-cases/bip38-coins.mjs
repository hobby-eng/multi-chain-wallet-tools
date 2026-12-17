import assert from "node:assert/strict";

// Published BIP39 zero-entropy phrase and a synthetic password; no real key is used.
const PHRASE = `${"abandon ".repeat(11)}about`;
const PASSWORD = "synthetic BIP38 password";

/** The coins whose P2PKH keys both tools encrypt besides Bitcoin and Dash: coin, result, forms. */
const COINS = [
  ["litecoin", "litecoin-legacy", /^L/u, /^T/u],
  ["dogecoin", "dogecoin", /^D/u, /^Q/u],
  ["bitcoin-cash", "bitcoin-cash", /^bitcoincash:q/u, /^[KL]/u],
];

/** The first value of a result field in the Deriver's address list. */
const first = (page, field) =>
  page
    .locator(`#address-list [data-copy-field="${field}"]`)
    .first()
    .evaluate(
      (button) =>
        button.parentElement.querySelector(".value")?.textContent ??
        button.closest(".row")?.querySelector(".value")?.textContent,
    );

/** Derives the coin's first key and encrypts it in the Deriver; answers its address, WIF and 6P key. */
async function deriverKey(page, coin, adapter, addressForm) {
  await page.locator("#coin").selectOption(coin);
  await page.locator(`#protocol-tabs [data-adapter-id="${adapter}"]`).click();
  // A coin's tab brings its own default count; one key is enough, and scrypt is slow.
  await page.locator("#count").fill("1");
  await page.locator("#derive-button").click();
  await page.waitForFunction(
    (pattern) =>
      new RegExp(pattern, "u").test(
        document.querySelector('#address-list [data-copy-field="address"]')?.parentElement
          ?.textContent ?? "",
      ),
    addressForm.source,
  );
  assert.equal(
    await page.locator("#bulk-bip38-panel").isVisible(),
    true,
    `${adapter} offers BIP38`,
  );
  await page.locator("#enable-bulk-bip38").check();
  await page.locator("#bulk-bip38-passphrase").fill(PASSWORD);
  await page.locator("#bulk-bip38-passphrase").press("Enter");
  await page.waitForFunction(() =>
    /Encrypted \d+ generated private key/u.test(
      document.querySelector("#bulk-bip38-status")?.textContent ?? "",
    ),
  );
  await page.locator("#toggle-result-secrets").click();
  const key = {
    address: await first(page, "address"),
    wif: await first(page, "privateKey"),
    encrypted: await first(page, "bip38EncryptedKey"),
  };
  await page.locator("#toggle-result-secrets").click();
  await page.locator("#enable-bulk-bip38").uncheck();
  return key;
}

/** Encrypts `wif` on the Inspector's Encrypt sub-tab and answers the card's text. */
async function inspectorEncrypt(page, coin, wif, repeat = PASSWORD) {
  await page.locator('[data-bip38-tab][aria-controls="bip38-encrypt-panel"]').click();
  await page.locator("#bip38-encrypt-chain").selectOption(coin);
  const keys = page.locator("#bip38-plain-keys");
  await keys.fill(wif);
  // AUD-036-SEC001: concealed, the field holds dots only, as the accessibility tree and a copy
  // read it, even while it has the focus; Show puts the key back and Hide dots it again.
  const dots = "•".repeat(wif.length);
  assert.equal(await keys.inputValue(), dots);
  assert.ok(!(await keys.ariaSnapshot()).includes(wif.slice(0, 12)));
  const copied = await keys.evaluate((field) => {
    field.select();
    const event = new ClipboardEvent("copy", { bubbles: true, cancelable: true });
    field.dispatchEvent(event);
    return event.defaultPrevented;
  });
  assert.equal(copied, true);
  // Keys typed and erased one by one land where the caret is.
  await keys.press("End");
  await keys.press("Backspace");
  await keys.press("Backspace");
  await keys.pressSequentially(wif.slice(-2));
  await keys.press("Home");
  await keys.pressSequentially("x");
  await keys.press("Delete");
  await keys.press("Backspace");
  await keys.pressSequentially(wif[0]);
  await page.locator("#toggle-bip38-plain-keys").click();
  assert.equal(await keys.inputValue(), wif);
  await page.locator("#toggle-bip38-plain-keys").click();
  assert.equal(await keys.inputValue(), dots);
  await page.locator("#bip38-encrypt-password").fill(PASSWORD);
  await page.locator("#bip38-encrypt-repeat").fill(repeat);
  await page.locator("#encrypt-bip38").click();
  if (repeat !== PASSWORD) {
    await page.locator("#bip38-encrypt-error:not([hidden])").waitFor();
    return page.locator("#bip38-encrypt-error").innerText();
  }
  await page.waitForFunction(() =>
    (document.querySelector("#bip38-encrypt-progress")?.textContent ?? "").startsWith(
      "Finished 1 keys",
    ),
  );
  return page.locator("#bip38-encrypt-result-list .bip38-result-card").first().innerText();
}

/** Decrypts `encrypted` on the Decrypt sub-tab and answers the card's text, private keys shown. */
async function inspectorDecrypt(page, coin, encrypted) {
  await page.locator('[data-bip38-tab][aria-controls="bip38-decrypt-panel"]').click();
  await page.locator("#bip38-chain").selectOption(coin);
  await page.locator("#bip38-encrypted-key").fill(encrypted);
  await page.locator("#bip38-password").fill(PASSWORD);
  await page.locator("#decrypt-bip38").click();
  await page.waitForFunction(() =>
    /· 1 recovered/u.test(document.querySelector("#bip38-progress")?.textContent ?? ""),
  );
  await page.locator("#toggle-bip38-result").click();
  const wifs = await page
    .locator("[data-bip38-secret]")
    .evaluateAll((inputs) => inputs.map((input) => input.value));
  const text = await page.locator("#bip38-result-list .bip38-result-card").first().innerText();
  await page.locator("#clear-bip38").click();
  return { text, wifs };
}

/**
 * BIP38 of Litecoin Legacy, Dogecoin and Bitcoin Cash keys in both tools: the Deriver's string and the
 * Inspector's Encrypt of the same WIF agree byte for byte, since BIP38 without EC multiplication
 * draws no randomness; Decrypt gives back the address and the WIF; a WIF of another coin and a
 * repeated password that differs are refused.
 */
export class Bip38CoinsCase {
  static async run(deriver, inspector) {
    await deriver.locator("#mnemonic").fill(PHRASE);
    await inspector.locator('[data-mode="bip38"]').click();
    const keys = new Map();
    for (const [coin, adapter, addressForm, wifForm] of COINS) {
      const key = await deriverKey(deriver, coin, adapter, addressForm);
      assert.match(key.address ?? "", addressForm);
      assert.match(key.wif ?? "", wifForm);
      assert.match(key.encrypted ?? "", /^6PY/u, "a compressed key's BIP38 string");
      const card = await inspectorEncrypt(inspector, coin, key.wif);
      assert.ok(
        card.includes(key.encrypted),
        `${coin}: the Inspector encrypts as the Deriver does`,
      );
      assert.ok(card.includes(key.address), `${coin}: the card names the key's address`);
      const recovered = await inspectorDecrypt(inspector, coin, key.encrypted);
      assert.ok(recovered.text.includes(key.address));
      assert.ok(recovered.wifs.includes(key.wif), `${coin}: Decrypt gives back the WIF`);
      keys.set(coin, key);
    }
    const litecoin = keys.get("litecoin");
    const refused = await inspectorEncrypt(inspector, "dogecoin", litecoin.wif);
    assert.match(refused, /belongs to another coin or network/u);
    assert.match(
      await inspectorEncrypt(inspector, "litecoin", litecoin.wif, "another password"),
      /The two passwords differ/u,
    );
    await inspector.locator("#clear-bip38").click();
    assert.equal(await inspector.locator("#bip38-plain-keys").inputValue(), "");
    return "BIP38 of Litecoin, Dogecoin and Bitcoin Cash: Deriver and Inspector Encrypt agree, Decrypt restores; another coin's WIF and differing passwords refused";
  }
}
