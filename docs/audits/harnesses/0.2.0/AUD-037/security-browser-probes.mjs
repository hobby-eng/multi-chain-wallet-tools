import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadPlaywright } from "../../../../../tooling/playwright-loader.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ headless: true });
const observations = {};
const phrase = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const second = "legal winner thank year wave sausage worth useful legal winner thank yellow";
try {
  const context = await browser.newContext();
  const inspector = await context.newPage();
  await inspector.goto(
    pathToFileURL(resolve(root, "dist/multi-chain-edition/psbt-inspector/PSBT_Multisig_Inspector.html")).href,
  );
  await inspector.locator("#psbt-self-test-status.passed").waitFor();
  await inspector.locator('[data-mode="bip38"]').click();
  await inspector.locator("#bip38-decrypt-tab").click();
  await inspector.locator("#bip38-password").fill("synthetic-BIP38-password");
  observations.bip38PasswordAria = await inspector.locator("#bip38-password").ariaSnapshot();
  await inspector.locator('[data-mode="builder"]').click();
  await inspector.locator(".preimage-calculator > summary").click();
  await inspector.locator("#preimage-phrase").fill("synthetic-preimage-phrase");
  observations.preimageAria = await inspector.locator("#preimage-phrase").ariaSnapshot();
  await inspector.locator('[data-mode="bip38"]').click();
  await inspector.locator("#bip38-encrypt-tab").click();
  await inspector.locator("#bip38-plain-keys").evaluate((field) => {
    field.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(
      field,
      "synthetic-IME-key",
    );
    field.dispatchEvent(
      new InputEvent("input", { bubbles: true, data: "synthetic-IME-key", isComposing: true }),
    );
  });
  observations.imeNative = await inspector.locator("#bip38-plain-keys").evaluate((field) =>
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").get.call(field),
  );
  observations.imeAria = await inspector.locator("#bip38-plain-keys").ariaSnapshot();
  await inspector.locator("#bip38-plain-keys").evaluate((field) =>
    field.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true })),
  );
  await inspector.close();

  const deriver = await context.newPage();
  await deriver.goto(
    pathToFileURL(resolve(root, "dist/multi-chain-edition/key-derivation/Wallet_Key_Derivation_Tool.html")).href,
  );
  await deriver.locator("#crypto-self-test-status.passed").waitFor();
  await deriver.locator("#recovery-backup-mode").click();
  await deriver.locator('[data-recovery-tab][aria-controls="multisig-panel"]').click();
  await deriver.locator("#multisig-cosigners").fill(`${phrase}\n${second}`);
  await deriver.locator("#run-multisig").click();
  await deriver.locator("#multisig-output").waitFor({ state: "visible" });
  await deriver.locator("#toggle-multisig-private").click();
  const secret = deriver.locator("#multisig-results .secret-value").first();
  await secret.waitFor();
  observations.multisigBeforeClear = await secret.evaluate((element) =>
    "value" in element ? element.value : element.textContent,
  );
  await deriver.evaluate(() => {
    globalThis.__multisigSecret = document.querySelector("#multisig-results .secret-value");
  });
  await deriver.locator("#clear-all").click();
  observations.multisigAfterClear = await deriver.evaluate(() =>
    "value" in globalThis.__multisigSecret
      ? globalThis.__multisigSecret.value
      : globalThis.__multisigSecret.textContent,
  );

  await deriver.locator("#recovery-backup-mode").click();
  await deriver.locator('[data-recovery-tab][aria-controls="codex32-panel"]').click();
  await deriver.locator('[data-operation-tab][aria-controls="codex32-restore-panel"]').click();
  await deriver.locator("#codex32-shares").fill("ms10testsxxxxxxxxxxxxxxxxxxxxxxxxxx4nzvca9cmczlw");
  await deriver.locator("#restore-codex32").click();
  const recovered = deriver.locator("#codex32-restore-result textarea");
  await recovered.waitFor();
  await deriver.locator("#codex32-restore-result .secret-toggle").click();
  observations.recoveredBeforeClear = await recovered.inputValue();
  await deriver.evaluate(() => {
    globalThis.__recoveredCopy = document.querySelector("#codex32-restore-result .secret-action");
    globalThis.__recoveredUse = [...document.querySelectorAll("#codex32-restore-result button")].find(
      (button) => button.textContent === "Use in Generate & Derive",
    );
    globalThis.__copied = [];
    navigator.clipboard.writeText = async (text) => {
      globalThis.__copied.push(text);
    };
  });
  await deriver.locator("#clear-all").click();
  await deriver.evaluate(() => {
    globalThis.__recoveredCopy.click();
    globalThis.__recoveredUse.click();
  });
  await deriver.waitForTimeout(20);
  observations.detachedActions = await deriver.evaluate(() => ({
    copied: globalThis.__copied,
    mnemonic: document.querySelector("#mnemonic").value,
  }));
  await context.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(observations, null, 2));
assert.equal(observations.bip38PasswordAria.includes("synthetic-BIP38-password"), false);
assert.equal(observations.preimageAria.includes("synthetic-preimage-phrase"), false);
assert.equal(observations.imeNative.includes("synthetic-IME-key"), false);
assert.equal(observations.imeAria.includes("synthetic-IME-key"), false);
assert.equal(observations.multisigAfterClear, "");
assert.deepEqual(observations.detachedActions.copied, []);
assert.equal(observations.detachedActions.mnemonic, "");
