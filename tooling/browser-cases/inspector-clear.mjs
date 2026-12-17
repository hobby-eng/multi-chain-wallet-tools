import assert from "node:assert/strict";

// Synthetic text only: no key, phrase or password of anyone's. Each tab's Clear and Clear all bring
// the Inspector's tabs back to the fields and text of a fresh load, Coin and Network included, and
// a tab's Clear leaves the other tabs as they are.
const TYPED = "synthetic clear check";
const NUMBER = "7";

/**
 * The fields and the shown text of every tab, by its name. A block hidden inside a tab is left out
 * of the text, as a result or a refusal is hidden until shown.
 */
function tabStates(page) {
  return page.evaluate(() => {
    const states = {};
    for (const root of document.querySelectorAll("[data-clear-scope]")) {
      const fields = [];
      for (const field of root.querySelectorAll("input, textarea, select")) {
        const value =
          field.type === "checkbox" || field.type === "radio" ? field.checked : field.value;
        fields.push(`${field.id || field.name || field.tagName}=${value}`);
      }
      const copy = root.cloneNode(true);
      for (const node of copy.querySelectorAll("[hidden]")) node.remove();
      states[root.dataset.clearScope] = {
        fields,
        text: copy.textContent.replace(/\s+/gu, " "),
      };
    }
    return states;
  });
}

/** The first field or text of `scope` that differs from the fresh page, or undefined. */
function difference(fresh, now, scope) {
  const before = fresh[scope];
  const after = now[scope];
  if (after.fields.length !== before.fields.length)
    return `fields ${before.fields.length} -> ${after.fields.length}`;
  const at = after.fields.findIndex((entry, index) => entry !== before.fields[index]);
  if (at !== -1) return `field ${before.fields[at]} -> ${after.fields[at]}`;
  if (after.text === before.text) return undefined;
  const from = [...after.text].findIndex((character, index) => character !== before.text[index]);
  const near = (text) => text.slice(Math.max(0, from - 60), from + 60);
  return `text "${near(before.text)}" -> "${near(after.text)}"`;
}

/**
 * Changes every field of the open tab that is shown when its turn comes (a menu can hide or show
 * others), then presses its first shown primary action.
 */
async function fillTab(page, panel) {
  for (const select of await page.locator(`${panel} select`).elementHandles()) {
    if (!(await select.isVisible()) || !(await select.isEnabled())) continue;
    const options = await select.$$eval("option:not([disabled])", (items) =>
      items.map((item) => item.value),
    );
    const current = await select.evaluate((field) => field.value);
    const other = options.findLast((value) => value !== current);
    if (other !== undefined) await select.selectOption(other);
  }
  for (const field of await page.locator(`${panel} textarea, ${panel} input`).elementHandles()) {
    if (!(await field.isVisible()) || !(await field.isEnabled())) continue;
    const type = await field.getAttribute("type");
    if (type === "checkbox" || type === "radio") {
      await field.click();
      continue;
    }
    if (type === "file" || type === "button" || !(await field.isEditable())) continue;
    await field.fill(type === "number" ? NUMBER : TYPED);
  }
  const action = page.locator(`${panel} button.primary:visible`).first();
  if ((await action.count()) > 0 && (await action.isEnabled())) await action.click();
}

/** The tabs of the build: its mode buttons and the scope each one opens. */
async function modeTabs(page) {
  const tabs = [];
  for (const button of await page.locator("[data-mode]:visible").all()) {
    const panel = `#${await button.getAttribute("aria-controls")}`;
    const scope = await page.locator(panel).getAttribute("data-clear-scope");
    assert.ok(scope, `${panel} is no Clear scope`);
    tabs.push({ button, panel, scope });
  }
  return tabs;
}

export class InspectorClearCase {
  #page;

  constructor(page) {
    this.#page = page;
  }

  async run() {
    const page = this.#page;
    await page.locator("[data-mode]:not([disabled])").first().waitFor();
    const tabs = await modeTabs(page);
    assert.ok(tabs.length > 0, "the build shows no tab");
    const fresh = await tabStates(page);
    const cleared = [];
    for (const { button, panel, scope } of tabs) {
      await button.click();
      await fillTab(page, panel);
      assert.notEqual(
        difference(fresh, await tabStates(page), scope),
        undefined,
        `filling the ${scope} tab changed nothing`,
      );
      await page.locator(`${panel} [data-clear-tab]`).click();
      assert.equal(await page.locator("#clear-status").textContent(), `Cleared the ${scope} tab.`);
      const now = await tabStates(page);
      for (const other of Object.keys(fresh))
        assert.equal(difference(fresh, now, other), undefined, `${other} after the ${scope} Clear`);
      cleared.push(scope);
    }
    // Clear all: two tabs filled, every tab back.
    for (const { button, panel } of tabs.slice(0, 2)) {
      await button.click();
      await fillTab(page, panel);
    }
    await page.locator("#clear-all").click();
    assert.equal(await page.locator("#clear-status").textContent(), "Cleared every tab.");
    const now = await tabStates(page);
    for (const scope of Object.keys(fresh))
      assert.equal(difference(fresh, now, scope), undefined, `${scope} after Clear all`);
    return { tabsCleared: cleared, clearAll: true };
  }
}
