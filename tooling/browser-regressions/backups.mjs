import assert from "node:assert/strict";
import { ShareDecoyQrCase } from "../browser-cases/share-decoy-qr.mjs";
import { Slip39LifecycleCase } from "../browser-cases/slip39-lifecycle.mjs";
import { BrowserHarness } from "./host.mjs";
const { open, storageSnapshot, waitPanelReady, waitText } = BrowserHarness;
import { BrowserFixtures } from "./fixtures.mjs";
import { shownField } from "../browser-cases/shown-secret.mjs";
const { mnemonic } = BrowserFixtures;

async function recoveryBackupRoundTrips(context, profile, run) {
  const page = await open(context, profile, "key-derivation", run);
  const before = await storageSnapshot(page);
  await recoveryHelp(page);
  await mhfeWorkerCycle(page);

  for (const method of BACKUP_METHODS) {
    await clickStep(
      page.locator(`[data-recovery-tab][aria-controls="${method.panel}"]`),
      `Open ${method.panel}`,
    );
    const createPanel =
      method.createPanel ?? method.restorePanel.replace("-restore-panel", "-create-panel");
    await clickStep(
      page.locator(`[aria-controls="${createPanel}"][data-operation-tab]`),
      `Open ${createPanel}`,
    );
    await page.locator(method.source).fill(mnemonic);
    await clickStep(page.locator(method.create), `Create records in ${method.panel}`);
    const created = page.locator(`${method.createResult} .share-secret`);
    await created.nth(method.needed - 1).waitFor();
    // Each card shows its QR code beside its text, with Save PNG: no QR button or popover.
    const cardQrs = page.locator(`${method.createResult} article:has(.share-secret) .qr-image`);
    const savePngs = page.locator(
      `${method.createResult} button[aria-label^="Save the QR code of"]`,
    );
    if (method.qrAction === false) assert.equal(await savePngs.count(), 0);
    else {
      assert.ok((await savePngs.count()) >= method.needed);
      assert.equal(await cardQrs.count(), await savePngs.count());
      // Concealed records show neither their QR code nor an enabled Save PNG until revealed.
      assert.ok(
        (
          await cardQrs.evaluateAll((qrs) => qrs.map((qr) => qr.classList.contains("concealed")))
        ).every(Boolean),
      );
    }
    assert.equal(await page.locator(`${method.createResult} .share-qr-action`).count(), 0);
    const copyActions = page.locator(`${method.createResult} .secret-copy-action`);
    if ((await copyActions.count()) > 0) {
      assert.ok(
        (
          await copyActions.evaluateAll((buttons) => buttons.map((button) => button.disabled))
        ).every(Boolean),
      );
    }
    // AUD-035-SEC001: a concealed record holds no text until Show.
    assert.ok((await created.allTextContents()).every((text) => text === "Hidden"));
    await clickStep(page.locator(method.revealCreated), `Reveal records in ${method.panel}`);
    const payloads = await created.allTextContents();
    if ((await copyActions.count()) > 0) {
      assert.ok(
        (
          await copyActions.evaluateAll((buttons) => buttons.map((button) => button.disabled))
        ).every((disabled) => !disabled),
      );
    }
    if (method.qrAction !== false)
      assert.ok(
        (
          await cardQrs.evaluateAll((qrs) => qrs.map((qr) => qr.classList.contains("concealed")))
        ).every((concealed) => !concealed),
        `Show reveals the QR codes in ${method.panel}`,
      );
    await clickStep(
      page.locator(`[aria-controls="${method.restorePanel}"][data-operation-tab]`),
      `Open ${method.restorePanel}`,
    );
    await page.locator(method.shares).fill(payloads.slice(0, method.needed).join("\n"));
    await clickStep(page.locator(method.restore), `Restore records in ${method.panel}`);
    const recovered = page.locator(`${method.restoreResult} textarea`);
    await recovered.waitFor();
    assert.equal(await recovered.evaluate((field) => field.value), "Hidden");
    assert.equal(await shownField(recovered), mnemonic);
    const recoveredCopy = page.locator(`${method.restoreResult} .secret-action`);
    assert.equal(await recoveredCopy.isDisabled(), true);
    await clickStep(
      page.locator(`${method.restoreResult} button`).filter({ hasText: "Show phrase" }),
      `Reveal restored phrase in ${method.panel}`,
    );
    assert.equal(
      await recoveredCopy.isEnabled(),
      true,
      `Copy stays disabled after revealing the phrase restored in ${method.panel}.`,
    );
  }

  await clickStep(
    page.locator("#codex32-restore-result button").filter({ hasText: "Use in Generate & Derive" }),
    "Return restored Codex32 phrase to Deriver",
  );
  assert.equal(await page.locator("#mnemonic").evaluate((field) => field.value), mnemonic);
  assert.equal(await page.locator("#derive-form").isVisible(), true);
  assert.deepEqual(await storageSnapshot(page), before);
  assert.equal(run.requests.length, 0);
  await Slip39LifecycleCase.run(page);
  const decoyQr = await ShareDecoyQrCase.run(page);
  run.checks.push(`Share QR codes: ${decoyQr}`);
  run.checks.push(
    "Recovery help popovers; MHFE Worker initialization/PIM/Stop; SeedQR, MnemoCode, SLIP-39 (native worker Cancel/edit/Clear), and Codex32 exact browser round trips; QR actions; reveal-gated copy; in-memory return to Derive; storage/no HTTP",
  );
}

/** Cohesive backups cases; helpers stay private to this module. */
export class BackupBrowserCases {
  /** Shared recoveryBackupRoundTrips boundary for the native browser cases. */
  static recoveryBackupRoundTrips = recoveryBackupRoundTrips;
}

async function clickStep(locator, label) {
  try {
    await locator.click();
  } catch (error) {
    throw new BrowserActionError(label, error);
  }
}

class BrowserActionError extends Error {
  code = "browser.action";
  constructor(label, cause) {
    super(`${label}: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = "BrowserActionError";
  }
}
async function recoveryHelp(page) {
  await clickStep(page.locator("#recovery-backup-mode"), "Open Recover & Back Up");
  // Every help of this workspace names its section and has one link, "More", opened apart: to its
  // section of docs/HELP.md, or to the MHFE README section its data-help-more names. Generate &
  // Derive has option helps of its own (the wallet check); count only this workspace's.
  const recoveryHelp = "#recovery-workspace .recovery-help";
  const marks = await page.locator(recoveryHelp).evaluateAll((helps) =>
    helps.map((help) => {
      const links = [...help.querySelectorAll("a")];
      return {
        help: help.dataset.help ?? "",
        more:
          links.length === 1 &&
          links[0].firstChild?.textContent === "More" &&
          links[0].target === "_blank" &&
          links[0].rel === "noopener noreferrer",
      };
    }),
  );
  assert.ok(marks.length > 40, `only ${marks.length} helps in Recover & Back Up`);
  for (const mark of marks) {
    assert.match(mark.help, /^[a-z0-9-]+$/u);
    assert.equal(mark.more, true, `the help #${mark.help} has no single More link`);
  }
  const firstHelp = page.locator(recoveryHelp).first();
  await firstHelp.locator("summary").hover();
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.hasAttribute("open"),
    recoveryHelp,
  );
  await page.locator("#recovery-workspace .recovery-tabs-panel > .section-head").hover();
  await page.waitForFunction(
    (selector) => !document.querySelector(selector)?.hasAttribute("open"),
    recoveryHelp,
  );
  await firstHelp.locator("summary").evaluate((summary) => summary.click());
  assert.doesNotMatch(await firstHelp.locator(".recovery-help-popover").innerText(), /Example:/);
  await page.mouse.click(1, 1);
  assert.equal(await firstHelp.getAttribute("open"), null);
  // A help pinned open from the keyboard closes once Tab leaves it, so that it covers nothing the
  // keyboard reaches next, such as the tab's Clear tab.
  await firstHelp.locator("summary").focus();
  await page.keyboard.press("Enter");
  assert.notEqual(await firstHelp.getAttribute("open"), null, "Enter opens the help");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  assert.equal(await firstHelp.getAttribute("open"), null, "Tab past the help closes it");
}
async function mhfeWorkerCycle(page) {
  await clickStep(page.locator('[data-recovery-tab][aria-controls="mhfe-panel"]'), "Open MHFE");
  await waitPanelReady(page, "mhfe-panel");
  // Each mhfe operation has a tab; new phrases are drawn in Generate & Derive.
  assert.equal(await page.locator("#mhfe-panel [data-operation-tab]").count(), 8);
  await page.locator("#mhfe-source").fill(mnemonic);
  await page.locator("#mhfe-encrypt-password").fill("public browser test password");
  await page.locator("#mhfe-encrypt-password-confirm").fill("public browser test password");
  await page.locator("#mhfe-encrypt-pim-choice").selectOption("other");
  assert.equal(await page.locator("#mhfe-encrypt-pim").isVisible(), true);
  await page.locator("#mhfe-encrypt-pim-choice").selectOption("0");
  // The final-word mode of the old module is gone, and the page says which speed it runs at.
  assert.equal(await page.locator("#mhfe-encrypt-preserve-final-word").count(), 0);
  // The container starts as long as the phrase, without repair words; 24 words and repair words are
  // the person's choice.
  assert.equal(
    await page.locator("#mhfe-container-length").evaluate((field) => field.value),
    "same",
  );
  await page.waitForFunction(() => document.querySelector("#mhfe-repair-count")?.value === "0");
  await waitText(page, "#mhfe-mode", /Slow mode|Fast mode/u);
  await clickStep(
    page.locator('#mhfe-panel [data-operation-tab][aria-controls="mhfe-restore-panel"]'),
    "Open MHFE recovery",
  );
  // Detection, the package's words 0, is chosen until the person chooses a length.
  assert.equal(
    await page.locator("#mhfe-decrypt-source-words").evaluate((field) => field.value),
    "0",
  );
  await clickStep(
    page.locator('#mhfe-panel [data-operation-tab][aria-controls="mhfe-create-panel"]'),
    "Open MHFE encryption",
  );
  // Encode asks nothing about a BIP39 passphrase, as mhfe encrypt asks nothing; the list of what
  // to keep then names any passphrase of the wallet. Rekey still asks, and says why.
  assert.equal(await page.locator("#mhfe-encrypt-wallet-passphrase").count(), 0);
  assert.match(
    (await page.locator("#mhfe-rekey-wallet-passphrase").textContent()) ?? "",
    /Asked only so that the list of what to keep at the end is complete/u,
  );
  await clickStep(page.locator("#mhfe-encrypt"), "Start MHFE worker");
  await waitText(page, "#mhfe-encrypt-status", /Encrypting · round 1 of 12/u);
  assert.equal(await page.locator("#mhfe-encrypt-password").evaluate((field) => field.value), "");
  // One heavy job at a time: Decode waits, and the busy line says why.
  assert.equal(await page.locator("#mhfe-decrypt").isDisabled(), true);
  await waitText(page, "#recovery-busy", /^MHFE encryption is running\./u);
  await clickStep(page.locator("#mhfe-encrypt-stop"), "Stop MHFE worker");
  await waitText(page, "#mhfe-encrypt-status", /worker and its memory were discarded/u);
}

const BACKUP_METHODS = [
  {
    panel: "seedqr-panel",
    source: "#seedqr-source",
    create: "#create-seedqr",
    createResult: "#seedqr-create-result",
    revealCreated: "#toggle-seedqr-created",
    restorePanel: "seedqr-restore-panel",
    shares: "#seedqr-payload",
    restore: "#restore-seedqr",
    restoreResult: "#seedqr-restore-result",
    needed: 1,
    // The card shows its QR image, and Save as PNG is in the panel's actions: no QR action.
    qrAction: false,
  },
  {
    panel: "mnemocode-panel",
    source: "#mnemocode-source",
    create: "#mnemocode-create-backup",
    createResult: "#mnemocode-encode-result",
    revealCreated: "#toggle-mnemocode-created",
    createPanel: "mnemocode-create-panel",
    restorePanel: "mnemocode-decode-panel",
    shares: "#mnemocode-input",
    restore: "#decode-mnemocode",
    restoreResult: "#mnemocode-decode-result",
    needed: 1,
    // The QR code is Encode's own choice, shown in a block of its own: no QR action on the codes.
    qrAction: false,
  },
  {
    panel: "slip39-panel",
    source: "#slip39-source-mnemonic",
    create: "#create-slip39-shares",
    createResult: "#slip39-create-result",
    revealCreated: "#toggle-slip39-created",
    restorePanel: "slip39-restore-panel",
    shares: "#slip39-shares",
    restore: "#restore-slip39-shares",
    restoreResult: "#slip39-restore-result",
    needed: 2,
  },
  {
    panel: "codex32-panel",
    source: "#codex32-source",
    create: "#create-codex32",
    createResult: "#codex32-create-result",
    revealCreated: "#toggle-codex32-created",
    restorePanel: "codex32-restore-panel",
    shares: "#codex32-shares",
    restore: "#restore-codex32",
    restoreResult: "#codex32-restore-result",
    needed: 2,
  },
];
