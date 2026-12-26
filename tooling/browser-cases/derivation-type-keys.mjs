import assert from "node:assert/strict";

const PHRASE = `${"abandon ".repeat(11)}about`; // Published BIP39 zero-entropy phrase.
const CORE = "m/44'/5'/0'/0/0";
const LEGACY = "m/0'/0/0";
const COINJOIN = "m/9'/5'/4'/0'/0/0";

/** What the group `tabs` shows: its choices, the checked one and the one that holds the focus. */
function group(page, tabs) {
  return page.locator(tabs).evaluate((element) => {
    const radios = [...element.querySelectorAll('[role="radio"]')].filter((radio) => !radio.hidden);
    const name = (radio) => radio.dataset.adapterId ?? radio.dataset.featureTab;
    const names = (shown) => radios.filter(shown).map(name);
    return {
      all: radios.map(name),
      checked: names((radio) => radio.getAttribute("aria-checked") === "true"),
      reached: names((radio) => radio.tabIndex === 0),
      focused: names((radio) => radio === document.activeElement),
    };
  });
}

/**
 * The derivation types are one radio group in the original and in the child wallet: one is checked,
 * the preview and the rows are its own, and the arrow keys, Home and End move through all of them
 * (AUD-045-UI001 to AUD-045-UI004).
 */
export class DerivationTypeKeysCase {
  static async run(page) {
    await page.locator("#crypto-self-test-status.passed").waitFor();
    await this.#legacySwitch(page);
    await this.#keys(page, "#protocol-tabs", "coinjoin");
    await this.#child(page);
    await page.locator("#clear-all").click();
    return { legacySwitchKeeps: ["dash-core", "coinjoin"], keys: ["original", "child"] };
  }

  /** The legacy option, switched before and after deriving, leaves the open type as it is. */
  static async #legacySwitch(page) {
    const coin = page.locator("#coin");
    if (await coin.isVisible()) await coin.selectOption("dash");
    const legacy = page.locator("#include-legacy-mobile");
    const open = async (type, path) => {
      assert.deepEqual((await group(page, "#protocol-tabs")).checked, [type]);
      const preview = (await page.locator("#path-preview").textContent()) ?? "";
      assert.ok(preview.startsWith(path), `${type}: ${preview}`);
    };
    const derived = async (path) => {
      await page.locator("#derive-button").click();
      await page.locator(`#address-list .path-column[title="${path}"]`).waitFor();
      assert.equal(await page.locator("#address-list .path-column[title]").count(), 1);
    };
    await page.locator("#count").fill("1");
    await page.locator("#include-coinjoin-addresses").check();
    await page.locator("#coinjoin-tab").click();
    // Before a phrase is entered, and then with rows on the page.
    for (const phrase of ["", PHRASE]) {
      await page.locator("#mnemonic").fill(phrase);
      for (const on of [true, false]) {
        await legacy.setChecked(on);
        await open("coinjoin", COINJOIN);
        if (phrase !== "") await derived(COINJOIN);
      }
    }
    await page.locator('#protocol-tabs [data-adapter-id="dash-core"]').click();
    for (const on of [true, false, true]) {
      await legacy.setChecked(on);
      await open("dash-core", CORE);
      await derived(CORE);
    }
    await page.locator('#protocol-tabs [data-adapter-id="dash-legacy-mobile"]').click();
    await open("dash-legacy-mobile", LEGACY);
    await derived(LEGACY);
    // The type that goes with its option gives way to Dash Core.
    await legacy.setChecked(false);
    await open("dash-core", CORE);
    await derived(CORE);
  }

  /** Every key from the checked type; `feature` is a tab of an optional feature, if one is shown. */
  static async #keys(page, tabs, feature) {
    const { all } = await group(page, tabs);
    if (feature !== undefined) assert.ok(all.includes(feature), all.join(" "));
    await page.locator(`${tabs} [role="radio"][aria-checked="true"]`).focus();
    const [first, second] = all;
    const last = all.at(-1);
    for (const [key, expected] of [
      ["Home", first],
      ["ArrowRight", second],
      ["ArrowLeft", first],
      ["ArrowUp", last],
      ["ArrowDown", first],
      ["End", last],
      ["Home", first],
    ]) {
      await page.keyboard.press(key);
      const { checked, reached, focused } = await group(page, tabs);
      assert.deepEqual({ checked, reached, focused }, one(expected), `${tabs} ${key}`);
    }
  }

  static async #child(page) {
    const tabs = "#bip85-wallet-tabs";
    const openChild = async () => {
      await page.locator("#mnemonic").fill(PHRASE);
      await page.locator("#include-bip85").check();
      await page.locator("#bip85-result").waitFor({ state: "visible" });
      await page.locator("#open-bip85-wallet").click();
      await page.locator("#bip85-wallet-workspace").waitFor({ state: "visible" });
    };
    const state = async () => ({
      types: await group(page, tabs),
      fields: await page
        .locator("#bip85-wallet-coin, #bip85-wallet-account, #bip85-wallet-start")
        .evaluateAll((fields) => fields.map(({ value }) => value)),
      preview: await page.locator("#bip85-wallet-path").textContent(),
    });
    await page.locator("#clear-all").click();
    await openChild();
    const fresh = await state();
    await this.#keys(page, tabs);

    // The type already shown, chosen again, keeps the branch and the rows ticked.
    await page.locator("#bip85-wallet-include-change").check();
    await page.locator("#bip85-wallet-count").fill("2");
    await page.locator("#derive-bip85-wallet").click();
    const branches = page.locator("#bip85-wallet-branch-tabs button");
    await branches.filter({ hasText: "Change" }).click();
    await page.locator("#bip85-wallet-select-none").click();
    await page.locator(`${tabs} [aria-checked="true"]`).click();
    // Longer than the delay after which a changed type would derive again.
    await page.waitForTimeout(1000);
    assert.equal(await page.locator("#bip85-wallet-branch-tabs .active").innerText(), "Change");
    assert.equal(await page.locator("#bip85-wallet-selected-count").innerText(), "0");

    // Clear all opens the child wallet again as a fresh page does.
    await page.locator(`${tabs} [role="radio"]:not([hidden])`).last().click();
    if (await page.locator("#bip85-wallet-account").isEditable())
      await page.locator("#bip85-wallet-account").fill("7");
    await page.locator("#clear-all").click();
    await openChild();
    const again = await state();
    // The focus follows the pointer, not Clear.
    assert.deepEqual(
      { ...again, types: { ...again.types, focused: [] } },
      { ...fresh, types: { ...fresh.types, focused: [] } },
    );
  }
}

/** The group's state while `choice` is the checked, reachable and focused one. */
function one(choice) {
  return { checked: [choice], reached: [choice], focused: [choice] };
}
