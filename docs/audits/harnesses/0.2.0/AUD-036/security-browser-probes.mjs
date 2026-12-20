import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadPlaywright } from "../../../../../tooling/playwright-loader.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ headless: true });
const observations = {};
try {
  const context = await browser.newContext();
  const inspector = await context.newPage();
  await inspector.goto(
    pathToFileURL(
      resolve(root, "dist/multi-chain-edition/psbt-inspector/PSBT_Multisig_Inspector.html"),
    ).href,
  );
  await inspector.locator("#psbt-self-test-status.passed").waitFor();
  await inspector.locator('[data-mode="bip38"]').click();
  const key = "00".repeat(31) + "01";
  await inspector.locator("#bip38-plain-keys").fill(key);
  observations.bip38 = await inspector.locator("#bip38-plain-keys").evaluate((element) => ({
    value: element.value,
    type: element.type,
    classes: element.className,
    ariaHidden: element.getAttribute("aria-hidden"),
  }));
  observations.bip38Aria = await inspector.locator("#bip38-plain-keys").ariaSnapshot();
  await inspector.close();

  const deriver = await context.newPage();
  await deriver.goto(
    pathToFileURL(
      resolve(root, "dist/multi-chain-edition/key-derivation/Wallet_Key_Derivation_Tool.html"),
    ).href,
  );
  await deriver.locator("#crypto-self-test-status.passed").waitFor();
  await deriver.locator("#recovery-backup-mode").click();
  await deriver.locator('[data-recovery-tab][aria-controls="mhfe-panel"]').click();
  await deriver.locator('[data-operation-tab][aria-controls="mhfe-password-panel"]').click();
  await deriver.locator("#mhfe-password-make").click();
  const result = deriver.locator("#mhfe-password-result textarea").first();
  await result.waitFor();
  const show = deriver.locator("#mhfe-password-result button").filter({ hasText: /show/i }).first();
  await show.click();
  observations.generated = await result.inputValue();
  await deriver.evaluate(() => {
    globalThis.__detached = document.querySelector("#mhfe-password-result textarea");
  });
  await deriver.locator("#clear-all").click();
  observations.detachedAfterClear = await deriver.evaluate(() => globalThis.__detached.value);
  await context.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(observations, null, 2));
assert.equal(observations.bip38Aria.includes("00".repeat(31) + "01"), false);
assert.equal(observations.detachedAfterClear, "");
