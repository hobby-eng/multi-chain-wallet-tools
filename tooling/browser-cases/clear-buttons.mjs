import assert from "node:assert/strict";
import { BrowserFixtures } from "../browser-regressions/fixtures.mjs";
import { MHFE_ZERO_12 } from "../../test/support/mhfe-zero-12.ts";
import { flatPicture } from "../../test/support/synthetic-png.mjs";

// The public BIP39 test phrase of the fixtures and MHFE's public zero-12 vector only. Each tab's
// Clear and the top bar's Clear all bring the Deriver back to the fields and text of a fresh load:
// a phrase typed or linked into each tab, its first action's result, and an MHFE decryption that
// runs (one 2 GiB Argon2 job, stopped about a second after it starts) all go.
const { mnemonic } = BrowserFixtures;
const DERIVE = "Generate & Derive";
/** What the case types into the tabs; none of it may stay anywhere in a tab after its Clear. */
const SECRETS = [mnemonic, MHFE_ZERO_12.password, MHFE_ZERO_12.container];
/**
 * The offer to import the phrase of Generate & Derive, which a fresh tab shows too whenever
 * Generate & Derive holds a phrase: it belongs to that tab, not to the one cleared.
 */
const OFFER = ".recovery-source-offer";
const FLAT = Buffer.from(flatPicture());
/** The panels a phrase of Generate & Derive can be linked into, by the menu's target. */
const LINK_TARGETS = {
  "wallet-matcher-panel": "matcher",
  "seedqr-panel": "seedqr",
  "mhfe-panel": "mhfe",
  "slip39-panel": "slip39",
  "sskr-panel": "sskr",
  "gordian-envelope-panel": "gordian-envelope",
  "codex32-panel": "codex32",
  "mnemocode-panel": "mnemocode",
};

/**
 * The fields and text of every tab, by its name, the offer left out. Text is that of the operation
 * tabs not shown too, so that a result left there counts; a block hidden inside them is left out,
 * as some say other words once their code first fills them.
 */
function tabStates(page) {
  return page.evaluate(
    ({ offer, secrets }) => {
      const states = {};
      for (const root of document.querySelectorAll("[data-clear-scope]")) {
        const state = (states[root.dataset.clearScope] ??= {
          fields: [],
          text: "",
          linked: 0,
          secrets: 0,
        });
        // Hidden blocks count here: a phrase kept out of sight is still kept.
        const kept = (text) => secrets.filter((secret) => text.includes(secret)).length;
        state.secrets += kept(root.textContent);
        for (const field of root.querySelectorAll("input, textarea, select")) {
          state.secrets += kept(field.value);
          if (field.closest(offer) !== null) continue;
          const value =
            field.type === "checkbox" || field.type === "radio" ? field.checked : field.value;
          state.fields.push(`${field.id || field.name || field.tagName}=${value}`);
        }
        const copy = root.cloneNode(true);
        for (const node of copy.querySelectorAll(`${offer}, [hidden]:not([data-operation-panel])`))
          node.remove();
        state.text += copy.textContent.replace(/\s+/gu, " ");
        state.linked += root.querySelectorAll("[data-linked-source-for]").length;
      }
      return states;
    },
    { offer: OFFER, secrets: SECRETS },
  );
}

/**
 * The states of a fresh page once every tab was open once (MHFE loads its package's choices when
 * its tab first opens) and the page stopped filling its lists.
 */
async function settledStates(page) {
  await page.locator("#recovery-backup-mode").click();
  for (const tab of await page.locator("[data-recovery-tab]").all()) {
    await tab.click();
    const panel = await tab.getAttribute("aria-controls");
    for (const operation of await page.locator(`#${panel} [data-operation-tab]`).all())
      await operation.click();
  }
  await page.locator("#derive-generate-mode").click();
  let previous = await tabStates(page);
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await page.waitForTimeout(500);
    const current = await tabStates(page);
    if (JSON.stringify(current) === JSON.stringify(previous)) return current;
    previous = current;
  }
  throw new Error("The Deriver's tabs did not settle after loading.");
}

/** The first field or text of `scope` that differs from the fresh page, or undefined. */
function difference(fresh, now, scope) {
  const before = fresh[scope];
  const after = now[scope];
  const at = after.fields.findIndex((entry, index) => entry !== before.fields[index]);
  if (at !== -1 || after.fields.length !== before.fields.length)
    return `fields ${before.fields.length} -> ${after.fields.length}: ${before.fields[at]} -> ${after.fields[at]}`;
  if (after.linked !== 0) return "a linked phrase";
  if (after.secrets !== 0) return `${after.secrets} of the secrets typed`;
  if (after.text === before.text) return undefined;
  const from = [...after.text].findIndex((character, index) => character !== before.text[index]);
  const near = (text) => text.slice(Math.max(0, from - 60), from + 60);
  return `text "${near(before.text)}" -> "${near(after.text)}"`;
}

async function linkPhrase(page, target) {
  await page.locator("#derive-generate-mode").click();
  if ((await page.locator("#mnemonic").evaluate((field) => field.value)) !== mnemonic)
    await page.locator("#mnemonic").fill(mnemonic);
  await page.locator("#main-recovery-source-menu summary").click();
  await page.locator(`#main-recovery-source-menu [data-recovery-target="${target}"]`).click();
  await page.locator(`[data-linked-source-for="${target}"]`).waitFor();
}

/** Opens `panelId` in Recover & Back Up. */
async function openPanel(page, panelId) {
  await page.locator("#recovery-backup-mode").click();
  await page.locator(`[data-recovery-tab][aria-controls="${panelId}"]`).click();
}

/** Fills a panel: its linked phrase or a typed one, a group more where it has groups, then its first action. */
async function fillPanel(page, panelId) {
  const target = LINK_TARGETS[panelId];
  if (target !== undefined) await linkPhrase(page, target);
  await openPanel(page, panelId);
  if (target === undefined)
    await page.locator(`#${panelId} textarea:visible`).first().fill(mnemonic);
  const addGroup = page.locator(`#${panelId}`).getByRole("button", { name: "Add group" });
  if (await addGroup.isVisible()) await addGroup.click();
  const action = page.locator(`#${panelId} button.primary:visible`).first();
  if ((await action.count()) > 0 && (await action.isEnabled())) await action.click();
  // A picture for a cross-stitch pattern, read into its sizes, where the build has MnemoCode.
  if (panelId === "mnemocode-panel") {
    await page
      .locator("#mnemocode-stitch-picture")
      .setInputFiles({ name: "flat.png", mimeType: "image/png", buffer: FLAT });
    await page.locator("#mnemocode-stitch-size:not([disabled])").waitFor({ state: "attached" });
  }
}

/** MHFE's operation tabs that read a container as it is typed, with their container field. */
const MHFE_CONTAINERS = [
  ["mhfe-check-panel", "#mhfe-check-container"],
  ["mhfe-rekey-panel", "#mhfe-rekey-container"],
  ["mhfe-wallets-panel", "#mhfe-wallets-container"],
  ["mhfe-repair-panel", "#mhfe-repair-container"],
];

/**
 * Types the zero-12 container into MHFE's other operation tabs, each of which adapts to it, then
 * starts its decryption and waits until that job runs.
 */
async function startDecryption(page) {
  await openPanel(page, "mhfe-panel");
  for (const [panel, field] of MHFE_CONTAINERS) {
    await page.locator(`#mhfe-panel [aria-controls="${panel}"]`).click();
    await page.locator(field).fill(MHFE_ZERO_12.container);
  }
  await page.locator('#mhfe-panel [aria-controls="mhfe-restore-panel"]').click();
  await page.locator("#mhfe-container").fill(MHFE_ZERO_12.container);
  await page.locator("#mhfe-decrypt-password").fill(MHFE_ZERO_12.password);
  await page.locator("#mhfe-decrypt").click();
  await page.locator("#recovery-busy").waitFor({ state: "visible" });
  await page.waitForTimeout(1000);
}

async function jobStopped(page) {
  await page.locator("#recovery-busy").waitFor({ state: "hidden", timeout: 10000 });
  assert.equal(await page.locator("#mhfe-decrypt-stop").isVisible(), false);
}

async function status(page) {
  return page.locator("#clear-status").innerText();
}

/** Clear in each tab and Clear all, against the states of a fresh load. */
export class ClearButtonsCase {
  static async run(page) {
    const fresh = await settledStates(page);
    assert.ok(await page.locator("#clear-all").isVisible(), "Clear all shows in Generate & Derive");
    const panels = await page
      .locator("[data-recovery-panel][data-clear-scope]")
      .evaluateAll((roots) => roots.map((root) => [root.id, root.dataset.clearScope]));
    const cleared = [];
    for (const [panelId, scope] of panels) {
      await fillPanel(page, panelId);
      if (panelId === "mhfe-panel") await startDecryption(page);
      assert.notEqual(difference(fresh, await tabStates(page), scope), undefined, scope);
      const clear = page.locator(`#${panelId} [data-clear-tab]`);
      assert.equal(await clear.getAttribute("aria-label"), `Clear tab: the ${scope} tab`);
      await clear.click();
      if (panelId === "mhfe-panel") await jobStopped(page);
      await page.waitForTimeout(500);
      const now = await tabStates(page);
      assert.equal(difference(fresh, now, scope), undefined, `${scope} after its Clear`);
      assert.equal(await status(page), `Cleared the ${scope} tab.`);
      // The Clear of one tab leaves Generate & Derive, where the linked phrase came from.
      if (LINK_TARGETS[panelId] !== undefined)
        assert.equal(
          await page.locator("#mnemonic").evaluate((field) => field.value),
          mnemonic,
          scope,
        );
      cleared.push(scope);
    }
    assert.ok(await page.locator("#clear-all").isVisible(), "Clear all shows in Recover & Back Up");

    await page.locator("#derive-generate-mode").click();
    await page.locator("#mnemonic").fill(mnemonic);
    await page.locator("#results").waitFor({ state: "visible" });
    // Another coin where the build has several, and another derivation type.
    if (await page.locator("#coin").isVisible())
      await page.locator("#coin").selectOption({ index: 1 });
    await page.locator("#protocol-tabs [data-adapter-id]").nth(1).click();
    await page.locator("#derive-form [data-clear-tab]").click();
    await page.waitForTimeout(500);
    assert.equal(difference(fresh, await tabStates(page), DERIVE), undefined, DERIVE);
    assert.equal(await page.locator("#results").isVisible(), false);
    assert.equal(await status(page), `Cleared the ${DERIVE} tab.`);

    // Several tabs at once, with a job running, then Clear all from Recover & Back Up.
    for (const [panelId] of panels.slice(0, 3)) await fillPanel(page, panelId);
    if (panels.some(([panelId]) => panelId === "mhfe-panel")) await startDecryption(page);
    await page.locator("#clear-all").click();
    if (panels.some(([panelId]) => panelId === "mhfe-panel")) await jobStopped(page);
    await page.waitForTimeout(500);
    const now = await tabStates(page);
    for (const scope of Object.keys(fresh))
      assert.equal(difference(fresh, now, scope), undefined, `${scope} after Clear all`);
    assert.equal(await page.locator("#mnemonic").evaluate((field) => field.value), "");
    assert.equal(await status(page), "Cleared every tab.");
    return { tabsClearedAlone: [DERIVE, ...cleared], clearAllEmptiesEveryTab: true };
  }
}
