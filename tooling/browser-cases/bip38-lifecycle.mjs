import assert from "node:assert/strict";

// Published BIP38 Satoshi scalar; Dash/test-network encodings independently computed
// with Python secp256k1/scrypt and OpenSSL AES after reproducing its published mainnet answer.
const PASSWORD = "Satoshi";
const PRIVATE_HEX = "09c2686880095b1a4c249ee3ac4eea8a014f11e6f986d0b5025ac1f39afbd9ae";
const ANSWERS = {
  bitcoin: {
    encryptedKey: "6PYLtMnXvfG3oJde97zRyLYFZCYizPU5T3LwgdYJz1fRhh16bU7u6PPmY7",
    address: "1HmPbwsvG5qJ3KJfxzsZRZWhbm1xBMuS8B",
    wif: "KwYgW8gcxj1JWJXhPSu4Fqwzfhp5Yfi42mdYmMa4XqK7NJxXUSK7",
  },
  dash: {
    encryptedKey: "6PYMfcjoDw2h66ho6AkKVzv9tQVv5dbeBG4mUQEaTzVQtJ2A2Ts4Sn4BpH",
    address: "XsTESCXpDo3tCFuFptBnH6CVS6beCGeKVh",
    wif: "XBcbxQ4zGQdkZdY5RCtvm591aj5ezUKJQLyTHsuFrCbCmU6nVyFo",
  },
};
const REGTEST = {
  encryptedKey: "6PYR63Hbut6L25z7t9mufV6wiiqcjfkV3AEKkyKCCNUZXoE6f8yoAc4JPq",
  address: "mxHLtzxu57GYpRnHgZqwFUj2Tkcf5LPQg5",
  wif: "cMufy3gUPnhZfjzxmriBdAT4Hw7VD7ok6on1sn2a2wy7d41whF9n",
};

/** Native page controls with actual KDFs; no application module or cryptographic replacement. */
export class Bip38LifecycleCase {
  #page;
  constructor(page) {
    this.#page = page;
  }

  /** Checks exact outputs, concealment, retained-field cleanup and stale queued-request admission. */
  async run() {
    const page = this.#page;
    await page.locator('[data-mode="bip38"]').click();
    // BIP38 keys opens on Encrypt; Decrypt is the second sub-tab.
    await page.locator('[data-bip38-tab][aria-controls="bip38-decrypt-panel"]').click();
    const bitcoin = (await page.locator('#bip38-chain option[value="bitcoin"]').count()) > 0;
    const chain = bitcoin ? "bitcoin" : "dash";
    const answer = ANSWERS[chain];
    await page.locator("#bip38-chain").selectOption(chain);
    await page.locator("#bip38-network").selectOption("mainnet");
    await this.#recover(answer);
    await this.#retainedFields(answer);
    await this.#staleQueue(answer);
    if (bitcoin) {
      await page.locator("#bip38-network").selectOption("regtest");
      await this.#recover(REGTEST);
    } else {
      assert.equal(await page.locator('#bip38-network option[value="regtest"]').count(), 0);
      await this.#recover(answer);
    }
    const fields = await page.locator("[data-bip38-secret]").elementHandles();
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    for (const field of fields) assert.equal(await field.evaluate((input) => input.value), "");
    assert.equal(await page.locator("#bip38-password").evaluate((field) => field.value), "");
    assert.equal(await page.locator("#bip38-result-list").locator("input").count(), 0);
    await this.#composition();
    await this.#preimage();
    return {
      chain,
      exactKey: true,
      queuedLiteralGuard: true,
      retainedFieldsCleared: true,
      regtest: bitcoin,
      dispatchedPageHide: true,
      concealedFieldsHoldDots: true,
      inputMethodRefused: true,
    };
  }

  async #recover(answer) {
    const page = this.#page;
    await page.locator("#bip38-encrypted-key").fill(answer.encryptedKey);
    await page.locator("#bip38-password").fill(PASSWORD);
    // AUD-037-SEC001: the password field holds dots only, where the accessibility tree and a copy
    // read it; the page's code reads the password.
    assert.equal(await page.locator("#bip38-password").inputValue(), "•".repeat(PASSWORD.length));
    assert.doesNotMatch(await page.locator("#bip38-password").ariaSnapshot(), /Satoshi/u);
    assert.equal(await page.locator("#bip38-password").evaluate((field) => field.value), PASSWORD);
    await page.locator("#decrypt-bip38").click();
    await page.waitForFunction(() =>
      document.getElementById("bip38-progress").textContent.startsWith("Finished "),
    );
    assert.equal(await page.locator("#bip38-error").isVisible(), false);
    assert.match(await page.locator("#bip38-result-list").innerText(), new RegExp(answer.address));
    // Hidden, a recovered key's field holds one dot for each character only (AUD-037-SEC001).
    assert.deepEqual(
      await page
        .locator("[data-bip38-secret]")
        .evaluateAll((inputs) => inputs.map((input) => input.value)),
      [answer.wif, PRIVATE_HEX].map((key) => "•".repeat(key.length)),
    );
    const tree = await page.locator("#bip38-result-list").ariaSnapshot();
    assert.equal(tree.includes(answer.wif) || tree.includes(PRIVATE_HEX), false);
    assert.equal(await page.locator("#bip38-password").evaluate((field) => field.value), "");
    assert.deepEqual(
      await page
        .locator("[data-bip38-secret]")
        .evaluateAll((inputs) => inputs.map((input) => input.type)),
      ["password", "password"],
    );
  }

  async #retainedFields(answer) {
    const page = this.#page;
    const fields = await page.locator("[data-bip38-secret]").elementHandles();
    const copy = await page.locator("[data-copy-bip38-secret]").elementHandles();
    await page.locator("#toggle-bip38-result").click();
    assert.equal(await fields[0].evaluate((input) => input.type), "text");
    // Shown, the fields hold the keys.
    assert.deepEqual(
      await Promise.all(fields.map((field) => field.evaluate((input) => input.value))),
      [answer.wif, PRIVATE_HEX],
    );
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    assert.equal(await fields[0].evaluate((input) => input.type), "password");
    assert.equal(await fields[0].evaluate((input) => input.value), "•".repeat(answer.wif.length));
    await page.locator("#clear-bip38").click();
    for (const field of fields) assert.equal(await field.evaluate((input) => input.value), "");
    for (const button of copy) assert.equal(await button.evaluate((input) => input.disabled), true);
  }

  /**
   * AUD-037-SEC002: an input method's text never stays in the concealed private-key field: it is
   * removed as it is written, the field says to show it first, and the typed keys stay as they
   * were. Chromium composes through its own input method interface; Firefox, which Playwright
   * gives no input method, gets the events a composition sends.
   */
  async #composition() {
    const page = this.#page;
    await page.locator('[data-bip38-tab][aria-controls="bip38-encrypt-panel"]').click();
    const keys = page.locator("#bip38-plain-keys");
    await keys.fill(PRIVATE_HEX);
    await keys.focus();
    await page.keyboard.press("End");
    const composed = "synthetic-IME-key";
    const engine = page.context().browser()?.browserType().name();
    if (engine === "chromium") {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Input.imeSetComposition", { text: "s", selectionStart: 1, selectionEnd: 1 });
      await cdp.send("Input.imeSetComposition", {
        text: composed,
        selectionStart: composed.length,
        selectionEnd: composed.length,
      });
      // The input method gives up, as one does after the page ended its composition. A text it
      // inserted instead would be an ordinary insertion, which the page takes as typed.
      await cdp.send("Input.imeSetComposition", { text: "", selectionStart: 0, selectionEnd: 0 });
      await cdp.detach();
    } else
      await keys.evaluate((field, text) => {
        const native = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
        field.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
        native.set.call(field, `${native.get.call(field)}${text}`);
        field.dispatchEvent(new InputEvent("input", { isComposing: true, data: text }));
        field.dispatchEvent(new CompositionEvent("compositionend", { data: text }));
      }, composed);
    const native = await keys.inputValue();
    assert.equal(native.includes("IME") || native.includes(composed.slice(0, 3)), false);
    assert.doesNotMatch(await keys.ariaSnapshot(), /IME/u);
    assert.equal(await keys.evaluate((field) => field.value), PRIVATE_HEX);
    await page.locator("#bip38-plain-keys + .field-note").waitFor();
    await this.#passwordComposition(engine);
    await this.#undo();
    await page.locator("#clear-bip38").click();
  }

  /**
   * A password field takes what a composition commits when it ends, so a dead key's accented
   * letter reaches the password whole (review R4-SEC-02); the field still holds dots only.
   */
  async #passwordComposition(engine) {
    const page = this.#page;
    const password = page.locator("#bip38-encrypt-password");
    await password.fill("ab");
    await password.focus();
    await page.keyboard.press("End");
    if (engine === "chromium") {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Input.imeSetComposition", { text: "´", selectionStart: 1, selectionEnd: 1 });
      await cdp.send("Input.insertText", { text: "é" });
      await cdp.detach();
    } else
      await password.evaluate((field) => {
        const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
        const dots = native.get.call(field);
        field.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
        native.set.call(field, `${dots}´`);
        field.dispatchEvent(new InputEvent("input", { isComposing: true, data: "´" }));
        native.set.call(field, `${dots}é`);
        field.dispatchEvent(new InputEvent("input", { isComposing: true, data: "é" }));
        field.dispatchEvent(new CompositionEvent("compositionend", { data: "é" }));
      });
    assert.equal(await password.evaluate((field) => field.value), "abé");
    assert.equal(await password.inputValue(), "•••");
  }

  /** While concealed, Undo writes no dot back as text of the secret (review R4-SEC-01). */
  async #undo() {
    const page = this.#page;
    const keys = page.locator("#bip38-plain-keys");
    await keys.fill("");
    await keys.focus();
    await page.keyboard.type("abcd");
    await keys.evaluate((field) => field.setSelectionRange(1, 3));
    await page.keyboard.press("Delete");
    assert.equal(await keys.evaluate((field) => field.value), "ad");
    await page.keyboard.press("ControlOrMeta+z");
    assert.equal(await keys.evaluate((field) => field.value), "ad");
    assert.equal(await keys.inputValue(), "••");
  }

  /** The preimage phrase is a password field that holds dots only too (AUD-037-SEC001). */
  async #preimage() {
    const page = this.#page;
    const builder = page.locator('[data-mode="builder"]');
    if ((await builder.count()) === 0 || !(await builder.isVisible())) return;
    await builder.click();
    await page.locator("details.preimage-calculator").evaluate((details) => (details.open = true));
    const phrase = page.locator("#preimage-phrase");
    await phrase.fill("synthetic preimage phrase");
    assert.match(await phrase.inputValue(), /^•+$/u);
    assert.doesNotMatch(await phrase.ariaSnapshot(), /synthetic/u);
    assert.equal(await phrase.evaluate((field) => field.value), "synthetic preimage phrase");
    await page.locator("#clear-preimage").click();
    assert.equal(await phrase.evaluate((field) => field.value), "");
  }

  async #staleQueue(answer) {
    const page = this.#page;
    const changed = "Synthetic literal typed after queueing";
    // One native event-loop turn guarantees both clicks occur before a KDF completion publishes.
    const queued = await page.evaluate(
      ({ key, password, changed }) => {
        const input = document.getElementById("bip38-encrypted-key");
        const secret = document.getElementById("bip38-password");
        const button = document.getElementById("decrypt-bip38");
        input.value = key;
        secret.value = "Synthetic preceding password";
        button.click();
        document.getElementById("clear-bip38").click();
        input.value = key;
        secret.value = password;
        button.click();
        secret.value = changed;
        return button.textContent;
      },
      { key: answer.encryptedKey, password: PASSWORD, changed },
    );
    assert.match(queued, /preceding/);
    await page.waitForFunction(
      () => document.getElementById("decrypt-bip38").textContent === "Decrypt keys",
    );
    assert.equal(await page.locator("#bip38-password").evaluate((field) => field.value), changed);
    assert.equal(await page.locator("[data-bip38-secret]").count(), 0);
    assert.equal(await page.locator("#bip38-results").isVisible(), false);
    assert.equal(await page.locator("#bip38-error").isVisible(), false);
  }
}
