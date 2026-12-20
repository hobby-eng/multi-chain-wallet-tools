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
  await inspector.locator('[data-mode="builder"]').click();
  await inspector.locator(".preimage-calculator > summary").click();
  await inspector.locator("#preimage-phrase").fill("synthetic audit phrase");
  await inspector.locator("#calculate-preimage").click();
  observations.inspectorConcealed = await inspector.evaluate(() => ({
    phrase: document.querySelector("#preimage-phrase").value,
    raw: document.querySelector("#preimage-raw").textContent,
    preimage: document.querySelector("#preimage-normalized").textContent,
    copyDisabled: document.querySelector('[data-copy="preimage-normalized"]').disabled,
    resultsAriaHidden: document.querySelector("#preimage-results").getAttribute("aria-hidden"),
  }));
  await inspector.evaluate(() => {
    globalThis.__auditCopied = [];
    navigator.clipboard.writeText = async (text) => {
      globalThis.__auditCopied.push(text);
    };
  });
  await inspector.locator('[data-copy="preimage-normalized"]').click();
  observations.inspectorClipboard = await inspector.evaluate(() => globalThis.__auditCopied);
  await inspector.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  observations.inspectorAfterPagehide = await inspector.evaluate(() => ({
    phrase: document.querySelector("#preimage-phrase").value,
    raw: document.querySelector("#preimage-raw").textContent,
    preimage: document.querySelector("#preimage-normalized").textContent,
    sha256: document.querySelector("#preimage-sha256").textContent,
  }));
  await inspector.close();

  const deriver = await context.newPage();
  await deriver.goto(
    pathToFileURL(
      resolve(
        root,
        "dist/multi-chain-edition/key-derivation/Wallet_Key_Derivation_Tool.html",
      ),
    ).href,
  );
  await deriver.locator("#crypto-self-test-status.passed").waitFor();
  await deriver.locator("#recovery-backup-mode").click();
  await deriver.locator('[data-recovery-tab][aria-controls="seedqr-panel"]').click();
  const mnemonic = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
  await deriver.locator("#seedqr-source").fill(mnemonic);
  await deriver.locator("#create-seedqr").click();
  await deriver.locator("#seedqr-create-result .share-secret").waitFor();
  observations.concealedSeedQr = await deriver.locator("#seedqr-create-result .share-secret").evaluate(
    (element) => ({
      text: element.textContent,
      ariaHidden: element.getAttribute("aria-hidden"),
      copyDisabled: element.closest("article").querySelector("button.secret-copy-action")?.disabled,
    }),
  );
  await deriver.locator('[aria-controls="seedqr-restore-panel"][data-operation-tab]').click();
  await deriver
    .locator("#seedqr-payload")
    .fill(observations.concealedSeedQr.text.trim());
  await deriver.locator("#restore-seedqr").click();
  await deriver.locator("#seedqr-restore-result textarea").waitFor();
  observations.concealedRecoveredPhrase = await deriver
    .locator("#seedqr-restore-result textarea")
    .evaluate((element) => ({
      value: element.value,
      ariaHidden: element.getAttribute("aria-hidden"),
      classes: element.className,
      copyDisabled: element.parentElement.querySelector("button.secret-action")?.disabled,
    }));
  await context.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(observations, null, 2));
assert.equal(observations.inspectorConcealed.copyDisabled, true, "concealed preimage Copy must be disabled");
assert.equal(observations.inspectorClipboard.length, 0, "concealed preimage must not reach clipboard");
assert.equal(observations.inspectorAfterPagehide.phrase, "", "pagehide must clear the phrase");
assert.equal(observations.inspectorAfterPagehide.preimage, "", "pagehide must clear the preimage");
assert.equal(observations.concealedSeedQr.ariaHidden, "true", "concealed SeedQR must leave accessibility text");
assert.equal(observations.concealedRecoveredPhrase.value, "", "concealed recovery field must not retain plaintext");
