import assert from "node:assert/strict";
import { resolve } from "node:path";
import { MHFE_ZERO_12 } from "../../test/support/mhfe-zero-12.ts";
import { shownField, shownSecret } from "./shown-secret.mjs";

// The MHFE panel's links with the other backups of a built Deriver, in public data only: MHFE's
// zero-12 vector, the public BIP39 test phrase under a public test password.
// - linkedPhrase, without a whole Argon2 run: the panel reads no QR image; Encrypt imports the
//   phrase of Generate & Derive and Encrypt starts from it; the menu of Generate & Derive lands in
//   the same link.
// - containerToMnemoCode, a whole encryption at memory level 0 and PIM 0 (24 Argon2id rounds of
//   2 GiB): the new container offers no QR code, its "Use in Recover & Back Up" stays closed until
//   it is verified, then sends it to MnemoCode, whose Encode and Decode work from it, and an edit
//   of Encrypt's fields ends the link.

const { phrase: PHRASE, password: PASSWORD, container: CONTAINER } = MHFE_ZERO_12;
const CONTAINER_MENU = [
  "MnemoCode",
  "SeedQR",
  "SLIP-39 shares",
  "Shamir shares (SSKR)",
  "Seed Envelope",
  "Codex32",
];
/** The backup panels whose Decode reads QR images, which the MHFE panel's change leaves alone. */
const QR_IMPORT_PANELS = [
  "seedqr-panel",
  "slip39-panel",
  "sskr-panel",
  "gordian-envelope-panel",
  "codex32-panel",
  "mnemocode-panel",
];
/** A whole encryption runs 24 rounds of 2 GiB on one thread in a page opened as a file. */
const ENCRYPTION_TIMEOUT_MS = 30 * 60 * 1000;

export class MhfeContainerSourceCase {
  /** The fast part on a Deriver of `profile`, with the harness's helpers; nothing is stored or sent. */
  static async linkedPhrase(
    context,
    profile,
    run,
    { open, storageSnapshot, waitPanelReady, waitText },
  ) {
    const page = await open(context, profile, "key-derivation", run);
    const before = await storageSnapshot(page);
    await page.locator("#mnemonic").fill(PHRASE);
    await openMhfe(page, waitPanelReady);
    const panel = page.locator("#mhfe-panel");
    // No tab of the panel reads a QR image, as none shows a container as a plain-text QR code.
    assert.equal(await panel.locator('[data-field-import], input[type="file"]').count(), 0);
    assert.equal(await panel.getByText(/Import QR/u).count(), 0);
    // The other backups keep theirs: the change is the MHFE panel's alone.
    for (const other of QR_IMPORT_PANELS) {
      const imports = page.locator(`#${other} label.file-choice`).filter({
        hasText: /^Import QR images?$/u,
      });
      assert.ok((await imports.count()) > 0, `${other} keeps its QR image import`);
    }
    run.checks.push(
      "MHFE panel: no QR image import on any tab; SeedQR, SLIP-39, SSKR, Seed Envelope, Codex32 and MnemoCode keep theirs",
    );

    const offer = page.locator("#mhfe-create-panel .recovery-source-offer");
    await offer.getByRole("button", { name: "Import from Generate & Derive" }).click();
    const linked = panel.locator('[data-linked-source-for="mhfe"]');
    assert.match(await linked.innerText(), /^Using original recovery phrase\b/u);
    assert.equal(await page.locator("#mhfe-source").isVisible(), false);
    assert.equal(await page.locator("#mhfe-source").evaluate((field) => field.value), "");
    assert.equal(await offer.isVisible(), false);
    await page.locator("#mhfe-encrypt-password").fill(PASSWORD);
    await page.locator("#mhfe-encrypt-password-confirm").fill(PASSWORD);
    await page.locator("#mhfe-encrypt").click();
    // The phrase field is empty: the 12 words accepted are the linked phrase's.
    await waitText(page, "#mhfe-encrypt-status", /Encrypting · round 1 of 12/u);
    await page.locator("#mhfe-encrypt-stop").click();
    await waitText(page, "#mhfe-encrypt-status", /worker and its memory were discarded/u);
    run.checks.push(
      "MHFE Encrypt: Import from Generate & Derive links the phrase and Encrypt starts from it",
    );

    // Generate & Derive's menu replaces the link in the same place: one card, never two.
    await page.locator("#derive-generate-mode").click();
    await page.locator("#main-recovery-source-menu summary").click();
    await page.locator('#main-recovery-source-menu [data-recovery-target="mhfe"]').click();
    await panel.locator('[data-linked-source-for="mhfe"]').waitFor();
    assert.equal(await panel.locator("[data-linked-source-for]").count(), 1);
    assert.match(await linked.innerText(), /^Using original recovery phrase\b/u);
    run.checks.push("Generate & Derive's menu and MHFE's import land in the same linked source");
    assert.deepEqual(await storageSnapshot(page), before);
    assert.equal(run.requests.length, 0);
  }

  /**
   * The whole encryption on a Deriver of `profile`; screenshots of the card go to `output`, named
   * after the profile. Nothing is stored or sent.
   */
  static async containerToMnemoCode(
    context,
    profile,
    run,
    { open, storageSnapshot, waitPanelReady },
    output,
  ) {
    const page = await open(context, profile, "key-derivation", run);
    const before = await storageSnapshot(page);
    await openMhfe(page, waitPanelReady);
    await page.locator("#mhfe-source").fill(PHRASE);
    await page.locator("#mhfe-container-length").selectOption("24");
    await page.locator("#mhfe-encrypt-password").fill(PASSWORD);
    await page.locator("#mhfe-encrypt-password-confirm").fill(PASSWORD);
    await page.locator("#mhfe-encrypt").click();

    const result = page.locator("#mhfe-encrypt-result");
    const menu = result.locator("details.recovery-source-menu");
    const summary = menu.locator("summary");
    await menu.waitFor({ timeout: ENCRYPTION_TIMEOUT_MS });
    // Shown before its check: written down by hand, but neither copied nor sent.
    assert.equal(await result.locator(".qr-trigger, .payment-qr-action").count(), 0);
    assert.equal(await summary.getAttribute("aria-disabled"), "true");
    assert.deepEqual(
      await menuState(menu),
      CONTAINER_MENU.map((label) => [label, true]),
    );
    await summary.click();
    assert.equal(await menu.evaluate((details) => details.open), false);
    await shot(result, output, profile, "unverified");

    await page.waitForFunction(
      () =>
        (document.querySelector("#mhfe-encrypt-status")?.textContent ?? "").startsWith(
          "Encryption complete in",
        ),
      null,
      { timeout: ENCRYPTION_TIMEOUT_MS },
    );
    assert.equal(await summary.getAttribute("aria-disabled"), null);
    assert.deepEqual(
      await menuState(menu),
      CONTAINER_MENU.map((label) => [label, false]),
    );
    await summary.click();
    await shot(result, output, profile, "verified-menu");
    await menu.locator('[data-recovery-target="mnemocode"]').click();
    run.checks.push(
      "MHFE container: no QR code; Use in Recover & Back Up closed until verified, then MnemoCode first, no Wallet Matcher or MHFE",
    );

    // MnemoCode takes the container as its linked phrase, without the clipboard.
    const mnemocode = page.locator("#mnemocode-panel");
    await mnemocode.waitFor({ state: "visible" });
    const linked = mnemocode.locator('[data-linked-source-for="mnemocode"]');
    assert.match(
      await linked.innerText(),
      /^Using MHFE container phrase[\s\S]*Sent from MHFE: the encrypted container's words, not your wallet's phrase\./u,
    );
    await linked.getByRole("button", { name: "Show phrase" }).click();
    // The published vector's container: the page encrypted exactly what mhfe does.
    assert.equal(await linked.locator("textarea").evaluate((field) => field.value), CONTAINER);
    await shot(linked, output, profile, "mnemocode-linked");
    await linked.getByRole("button", { name: "Hide phrase" }).click();
    const record = await encodeSeedShift(page);
    await decodeSeedShift(page, record);
    run.checks.push(
      "MnemoCode: the linked container phrase is the published vector's, and Encode and Decode work from it",
    );

    // An edit of Encrypt's fields retires the card, and with it the link.
    await page.locator('[data-recovery-tab][aria-controls="mhfe-panel"]').click();
    await page.locator("#mhfe-encrypt-password").fill(`${PASSWORD} edited`);
    assert.equal(await menu.count(), 0);
    await page.locator('[data-recovery-tab][aria-controls="mnemocode-panel"]').click();
    await page.locator('[data-operation-tab][aria-controls="mnemocode-create-panel"]').click();
    await page.locator("#mnemocode-create-backup").click();
    await page
      .getByText("The linked source changed or was cleared. Choose the source again.")
      .first()
      .waitFor();
    run.checks.push("An edit of MHFE Encrypt's fields ends MnemoCode's link to the container");
    assert.deepEqual(await storageSnapshot(page), before);
    assert.equal(run.requests.length, 0);
  }
}

/** Opens the MHFE panel of Recover & Back Up, once MHFE's own checks let its fields open. */
async function openMhfe(page, waitPanelReady) {
  await page.locator("#recovery-backup-mode").click();
  await page.locator('[data-recovery-tab][aria-controls="mhfe-panel"]').click();
  await waitPanelReady(page, "mhfe-panel");
}

/** Each destination of the container's menu with whether it is off. */
function menuState(menu) {
  return menu
    .locator("button[data-recovery-target]")
    .evaluateAll((buttons) =>
      buttons.map((button) => [button.textContent.trim(), button.disabled]),
    );
}

async function shot(locator, output, profile, name) {
  await locator.screenshot({ path: resolve(output, `${profile.id}-mhfe-container-${name}.png`) });
}

/** A Seedshift record of the linked phrase from MnemoCode's Encode. */
async function encodeSeedShift(page) {
  await page.locator('[data-operation-tab][aria-controls="mnemocode-create-panel"]').click();
  await page.locator("#mnemocode-encode-mode").selectOption("seedshift");
  await page.locator("#mnemocode-encode-format").selectOption("english");
  await page.locator("#mnemocode-encode-dates").fill("23-09-2026");
  await page.locator("#mnemocode-create-backup").click();
  const payload = page.locator("#mnemocode-encode-result > .share-secret").first();
  await payload.waitFor({ state: "attached" });
  return (
    (await shownSecret(page.locator("#toggle-mnemocode-created"), () => payload.textContent())) ??
    ""
  );
}

/** MnemoCode's Decode gives the container back from `record`. */
async function decodeSeedShift(page, record) {
  await page.locator('[data-operation-tab][aria-controls="mnemocode-decode-panel"]').click();
  await page.locator("#mnemocode-decode-mode").selectOption("seedshift");
  await page.locator("#mnemocode-decode-dates").fill("23-09-2026");
  await page.locator("#mnemocode-input").fill(record);
  await page.locator("#decode-mnemocode").click();
  const output = page.locator("#mnemocode-decode-result textarea").first();
  await output.waitFor();
  assert.equal(await shownField(output), CONTAINER);
}
