import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BrowserHarness } from "./host.mjs";
const {
  openSeedShiftEncoding,
  waitText,
  open,
  openWithLinkedPhrase,
  storageSnapshot,
  openBackupPanel,
} = BrowserHarness;
import { MnemoCodePipeline } from "./mnemocode-pipeline.mjs";
import { BrowserFixtures } from "./fixtures.mjs";
import { shownField, shownSecret } from "../browser-cases/shown-secret.mjs";
const { mnemonic } = BrowserFixtures;
/** A field's value as the page's own code reads it, a concealed field's text included. */
const fieldValue = (locator) => locator.evaluate((field) => field.value);

async function mnemocodeLateCards(context, profile, run) {
  const { page } = await openSeedShiftEncoding(context, profile, run);
  await page.locator("#mnemocode-encode-format").selectOption("colors");
  await page.locator("#mnemocode-card-file-format").selectOption("pdf");
  await page.locator("#mnemocode-encode-qr").selectOption("ordinary");
  let downloads = 0;
  page.on("download", () => (downloads += 1));
  const images = page.locator("#mnemocode-qr-output");
  // The control: cards whose phrase stays print the QR code that the QR code block shows.
  await MnemoCodePipeline.createBackup(page);
  await waitText(page, "#mnemocode-cards-status", /^Cards drawn: /u);
  assert.equal(await images.isVisible(), true);
  assert.equal(downloads, 0);
  // The phrase of Generate & Derive changes after the next export has read it and before
  // MnemoCode draws the cards, in the frame the page leaves after the press. MnemoCode draws every
  // card in one call, which keeps the page busy until the file is made, so nothing can change
  // during the drawing itself.
  await page.locator("#mnemocode-card-file-format").selectOption("png");
  await page.locator("#mnemocode-card-page-size").selectOption("business");
  await page.locator("#mnemonic").evaluate((field) => {
    const status = document.querySelector("#mnemocode-cards-status");
    new MutationObserver((_, observer) => {
      if (!status.textContent.startsWith("Rendering cards")) return;
      observer.disconnect();
      field.value = "";
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }).observe(status, { childList: true, characterData: true, subtree: true });
  });
  await page.locator("#mnemocode-create-backup").click();
  await waitText(page, "#mnemocode-cards-status", /nothing was saved/u);
  assert.equal(await images.isHidden(), true);
  assert.equal(await images.locator(".qr-image").count(), 0);
  assert.equal(await page.locator("#mnemocode-backup-files button").count(), 0);
  assert.equal(downloads, 0);
  run.checks.push(
    "Cards of a phrase changed while they were drawn: no file and no QR image of the old phrase",
  );
}

async function mnemocodeShareList(context, profile, run) {
  const vectorShares = BrowserFixtures.sskrShares;
  const scanner = await open(context, profile, "discovery-scanner", run);
  const vault = scanner.frameLocator("#recovery-secret-vault");
  await vault.locator('[data-input-mode="batch"]').click();
  await vault.locator("#candidate-list-import > summary").click();
  await vault.locator("#candidate-list-show-key").click();
  const key = vault.locator("#candidate-list-key");
  await key.waitFor({ state: "visible" });
  const recipient = await key.evaluate((field) => field.value);
  assert.match(recipient, /^age1[0-9a-z]+$/u);

  const deriver = await open(context, profile, "key-derivation", run);
  await deriver.locator("#recovery-backup-mode").click();
  await deriver.locator('[data-recovery-tab][aria-controls="mnemocode-panel"]').click();
  await deriver.locator('[data-operation-tab][aria-controls="mnemocode-restore-panel"]').click();
  await deriver.locator("#mnemocode-restore-shares").fill(vectorShares.join("\n"));
  await deriver.locator("#mnemocode-restore-list").check();
  await deriver.locator("#mnemocode-restore-list-protect-key").check();
  await deriver.locator("#mnemocode-restore-list-key").fill(recipient);
  await deriver.locator("#mnemocode-restore-wallet-passphrase").fill("TREZOR");
  await deriver.locator("#mnemocode-restore").click();
  await waitText(deriver, "#mnemocode-restore-status", /The phrase is restored\./u);
  const result = deriver.locator("#mnemocode-restore-result");
  const [download] = await Promise.all([
    deriver.waitForEvent("download"),
    result.locator("button", { hasText: "Save candidate list" }).click(),
  ]);
  const bytes = readFileSync(await download.path());
  await download.delete();
  // Its final consumer has the encrypted file; keep only the Scanner's one-time key alive.
  await deriver.close();
  assert.equal(context.pages().length, 1);

  // The list file is chosen with a button in the shared style, the file's name beside it.
  const chooser = vault.locator("label.file-choice", {
    has: vault.locator("#candidate-list-file"),
  });
  assert.equal(await chooser.innerText(), "Choose the list file");
  const fileName = vault.locator(".file-choice-name");
  assert.equal(await fileName.innerText(), "No file chosen");
  await vault.locator("#candidate-list-file").setInputFiles({
    name: "candidates.age",
    mimeType: "application/octet-stream",
    buffer: bytes,
  });
  assert.equal(await fileName.innerText(), "candidates.age");
  const reveal = vault.locator("#reveal-recovery-input");
  assert.equal(await reveal.isVisible(), true);
  await vault.locator("#candidate-list-open").click();
  const status = vault.locator("#candidate-list-status");
  await status.filter({ hasText: /candidate from the list/u }).waitFor();
  assert.equal(
    await status.innerText(),
    "1 candidate from the list, with the BIP39 passphrase stored in the list. They are checked in place of the phrases typed above.",
  );
  // The list's candidates are never shown, so Show input, which would show nothing, is gone.
  assert.equal(await reveal.isVisible(), false);
  await vault.locator("#candidate-list-remove").click();
  assert.equal(await status.innerText(), "");
  assert.equal(await reveal.isVisible(), true);
  assert.equal(await fileName.innerText(), "No file chosen");
  run.checks.push(
    "Restore writes the shares' candidate list to the Scanner key; the Scanner chooses it with a shared-style file button, opens it, hides Show input while it stands in, and removes it",
  );
}

async function mnemocodeRoundTrip(context, profile, run) {
  const { page, before } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
  assert.equal(await page.locator("#recovery-workspace").isVisible(), true);
  assert.equal(await page.locator("#mnemocode-panel").isVisible(), true);
  assert.match(
    await page.locator("#mnemocode-panel .linked-recovery-source").innerText(),
    /Generate & Derive/u,
  );

  // MnemoCode writes English words and word numbers only masked: Direct does not offer them.
  for (const format of ["english", "indexes", "unicode", "colors", "colors-unicode"]) {
    const mode = format === "english" || format === "indexes" ? "seedshift" : "direct";
    await decodeRecord(page, await encodeRecord(page, mode, format), mode);
  }
  // A record read from a file with the shared-style file button fills the field as if typed.
  const record = await encodeRecord(page, "seedshift", "indexes");
  await page.locator('[data-operation-tab][aria-controls="mnemocode-decode-panel"]').click();
  await page.locator("#mnemocode-input").fill("");
  const recordFile = page
    .locator("#mnemocode-decode-panel label.file-choice")
    .filter({ hasText: "Open a record file" });
  assert.equal(await recordFile.count(), 1);
  await recordFile.locator('input[type="file"]').setInputFiles({
    name: "record.mnc",
    mimeType: "text/plain",
    buffer: Buffer.from(`${record}\n`),
  });
  await page.waitForFunction(
    (expected) => document.querySelector("#mnemocode-input")?.value === expected,
    record.trim(),
  );
  // MnemoCode's word hints below a field shown as typed: English codes get them and Tab completes
  // the word, Unicode codes get none, and a press below the field while a hint shows still lands,
  // as the hint goes only after the click.
  const codes = page.locator("#mnemocode-input");
  const codesHint = "#mnemocode-input + .word-hint";
  await page.locator("#toggle-mnemocode-input").click();
  await codes.fill("abandon zo");
  await waitText(page, codesHint, /^zone zoo$/u);
  await codes.fill("abandon artw");
  await waitText(page, codesHint, /^artwork$/u);
  await codes.press("Tab");
  assert.equal(await codes.evaluate((field) => field.value), "abandon artwork ");
  await codes.fill("7684 5728 CA");
  await page.waitForTimeout(400);
  assert.equal(await page.locator(codesHint).isVisible(), false);
  await codes.fill("abandon z");
  await waitText(page, codesHint, /^4 BIP39 words begin with this letter$/u);
  await page.locator("#decode-mnemocode").click();
  await page.waitForFunction(
    () => (document.querySelector("#mnemocode-decode-result")?.textContent ?? "").trim() !== "",
  );
  await page.locator(codesHint).waitFor({ state: "hidden" });
  await page.locator("#toggle-mnemocode-input").click();
  await decodeRecord(page, await encodeRecord(page, "seedshift", "english"), "seedshift");
  // The Original Seedshift: without the word Encode named, one or two phrases, the wallet's among
  // them; with it, exactly the phrase. MnemoCode TS 0.1.0's vectors end these codes with "addict".
  const original = await encodeRecord(page, "seedshift-legacy", "english");
  await decodeRecord(page, original, "seedshift-legacy", "");
  await decodeRecord(page, original, "seedshift-legacy", "addict");

  await page.locator('[data-operation-tab][aria-controls="mnemocode-create-panel"]').click();
  await page.locator("#mnemocode-encode-mode").selectOption("seedshift");
  await page.locator("#mnemocode-encode-format").selectOption("english");
  await page.locator("#mnemocode-encode-dates").fill("23-13-1999");
  // A refused date is said on the pipeline's line, and the next edit takes it back.
  assert.match(
    await MnemoCodePipeline.createBackup(page),
    /month must be an integer from 1 through 12/u,
  );
  await page.locator("#mnemocode-encode-dates").fill("23-12-1999");
  assert.equal(await page.locator(MnemoCodePipeline.STATUS).innerText(), "");
  await page.locator("#mnemocode-create-backup").click();
  await page.locator("#mnemocode-encode-result > .share-secret").first().waitFor();

  // Forgotten: one word, every candidate listed; the words found stay concealed until shown, and no
  // button copies the candidates in bulk.
  await page.locator('[data-operation-tab][aria-controls="mnemocode-forgotten-panel"]').click();
  const forgottenResult = page.locator("#mnemocode-forgotten-result");
  const forgottenStatus = page.locator("#mnemocode-forgotten-status");
  await page.locator("#mnemocode-forgotten-phrase").fill(mnemonic.replace(/about$/u, "?"));
  await page.locator("#mnemocode-forgotten-wallet-none").check();
  await page.locator("#mnemocode-forgotten-search").click();
  await waitText(page, "#mnemocode-forgotten-status", /Search complete/u);
  assert.match(
    await forgottenResult.innerText(),
    /128 candidates\. A valid checksum does not prove/u,
  );
  assert.equal(
    await forgottenResult
      .locator(".candidate-found")
      .first()
      .evaluate((found) => found.classList.contains("concealed")),
    true,
  );
  assert.equal(await forgottenResult.locator("button").filter({ hasText: "Copy all" }).count(), 0);

  const impossibleWords = Array(24).fill("abandon");
  impossibleWords[4] = "?";
  impossibleWords[23] = "sure";
  await page.locator("#mnemocode-forgotten-where-places").check();
  await page.locator("#mnemocode-forgotten-phrase").fill(impossibleWords.join(" "));
  await page.locator("#mnemocode-forgotten-wallet-none").check();
  await page.locator("#mnemocode-forgotten-search").click();
  await waitText(page, "#mnemocode-forgotten-status", /Search complete/u);
  assert.match(await forgottenResult.innerText(), /No valid phrase fits/u);
  assert.equal(await forgottenResult.locator("textarea").count(), 0);
  assert.equal(await forgottenStatus.isVisible(), true);

  assert.deepEqual(await storageSnapshot(page), before);
  assert.equal(run.requests.length, 0);
  run.checks.push(
    "MnemoCode Encode/Decode UI: all five representations; a record opened from a file; word hints with Tab completion, none for Unicode codes, a press below a hint still landing; Direct, MnemoCode Seedshift, and the Original Seedshift with and without its word to remember; Forgotten word search in its worker; MNC1/QR; storage/no HTTP",
  );
}

async function mnemocodeShares(context, profile, run) {
  const { page, before } = await openBackupPanel(context, profile, run, "mnemocode-panel");
  const tab = (name) =>
    page.locator(`[data-operation-tab][aria-controls="mnemocode-${name}-panel"]`).click();
  await page.locator("#mnemocode-source").fill(mnemonic);
  await page.locator("#mnemocode-split-set").selectOption("2 of 3");
  await page.locator("#mnemocode-split-form").selectOption("words");
  await page.locator("#mnemocode-create-backup").click();
  const split = page.locator("#mnemocode-split-result");
  // AUD-035-SEC001: a concealed share holds no text until the section's Show.
  // What `selector` holds while shown, once an element of `ready`, when given, is there.
  const shown = (selector, ready) =>
    shownSecret(page.locator("#toggle-mnemocode-split-result"), async () => {
      await ready?.first().waitFor();
      return split.locator(selector).allTextContents();
    });
  await split.locator(".share-secret").first().waitFor();
  assert.ok((await split.locator(".share-secret").allTextContents()).every((t) => t === "Hidden"));
  const shares = await shown(".share-secret");
  assert.equal(shares.length, 3);
  assert.match(await split.innerText(), /3 shares, any 2 restore it/u);
  assert.match(await split.innerText(), /Original fingerprint 73c5da0a\./u);
  // Concealed until shown, and the section's Show button leaves Encode's records alone.
  assert.equal(await split.locator(".secret-copy-action").first().isDisabled(), true);
  await page.locator("#toggle-mnemocode-split-result").click();
  assert.equal(await split.locator(".secret-copy-action").first().isDisabled(), false);
  assert.equal(await page.locator("#toggle-mnemocode-created").innerText(), "Show");

  const marked = shares[1].split(" ");
  marked[7] = "?";
  await tab("restore");
  // Restore waits for this answer (AUD-045-FUN001).
  await page.locator("#mnemocode-restore-mode").selectOption("direct");
  await page.locator("#mnemocode-restore-shares").fill(`${shares[0]}\n${marked.join(" ")}`);
  await page.locator("#mnemocode-restore").click();
  await waitText(page, "#mnemocode-restore-status", /The phrase is restored\./u);
  const restored = page.locator("#mnemocode-restore-result");
  // What the repair filled in is MnemoCode's line for each share: share 2, element 8, its own word.
  assert.match(await restored.innerText(), /Filled in where \? stood:/u);
  const repairLines = restored.locator(".mnemocode-repairs li");
  assert.equal(await repairLines.count(), 1);
  const repairLine = await repairLines.innerText();
  assert.match(repairLine, /^Share 2: element 8\b/u);
  assert.ok(repairLine.includes(shares[1].split(" ")[7]), repairLine);
  assert.match(await restored.innerText(), /Original fingerprint 73c5da0a\./u);
  await page.locator("#mnemocode-restore-shares").fill(mnemonic);
  await page.locator("#mnemocode-restore").click();
  await waitText(page, "#mnemocode-restore-status", /not a Shamir share/u);

  // A share typed into Decode goes to Restore as its first share, as MnemoCode's decode sends it;
  // a share typed in Restore before stays below it (AUD-023-UI001), and the two restore.
  await page.locator("#mnemocode-restore-shares").fill(shares[1]);
  await tab("decode");
  // A complete share needs no press: Decode sends it to Restore by itself.
  await page.locator("#mnemocode-input").fill(shares[0]);
  await waitText(page, "#mnemocode-restore-status", /share text was added/u);
  assert.match(await page.locator("#mnemocode-restore-status").innerText(), /stay below it/u);
  assert.equal(
    await page.locator("#mnemocode-restore-shares").evaluate((field) => field.value),
    `${shares[0]}\n${shares[1]}`,
  );
  assert.equal(await page.locator("#mnemocode-restore-panel").isVisible(), true);
  await page.locator("#mnemocode-restore").click();
  await waitText(page, "#mnemocode-restore-status", /The phrase is restored\./u);

  // A ? inside a color stands for one hex digit: two unreadable digits of one color are settled.
  await tab("create");
  await page.locator("#mnemocode-split-form").selectOption("colors");
  await page.locator("#mnemocode-create-backup").click();
  // The shares in colours replace the earlier ones: they are read once their codes are colours.
  const inColours = split.locator(".share-secret", { hasText: /#[0-9A-F]{6}/u });
  const colored = await shown(".share-secret", inColours);
  const colors = colored[1].trim().split(/\s+/u);
  const place = colors.length - 2;
  const color = colors[place];
  colors[place] = `${color.slice(0, 3)}?${color[4]}?${color[6]}`;
  await tab("restore");
  await page.locator("#mnemocode-restore-shares").fill(`${colored[0]}\n${colors.join(" ")}`);
  await page.locator("#mnemocode-restore").click();
  await waitText(page, "#mnemocode-restore-status", /The phrase is restored\./u);
  assert.match(await restored.innerText(), /Original fingerprint 73c5da0a\./u);
  // A color with a ? but not six symbols is refused by its place, without the share's text.
  colors[place] = `${color.slice(0, 5)}?`;
  await page.locator("#mnemocode-restore-shares").fill(`${colored[0]}\n${colors.join(" ")}`);
  await page.locator("#mnemocode-restore").click();
  await waitText(
    page,
    "#mnemocode-restore-status",
    new RegExp(`^Share 2: color ${place + 1} has 5 of 6 symbols`, "u"),
  );
  assert.doesNotMatch(await page.locator("#mnemocode-restore-status").innerText(), /#/u);

  // Shares in Unicode codes show their codes apart above the joined text, behind the section's Show
  // button, and the restore shows the backup so too, as MnemoCode does.
  await tab("create");
  await page.locator("#mnemocode-split-form").selectOption("unicode");
  await page.locator("#mnemocode-create-backup").click();
  await split.locator(".apart-codes").first().waitFor();
  const unicode = await shown(".share-secret");
  const apartShares = await shown(".apart-codes");
  assert.equal(apartShares.length, 3);
  apartShares.forEach((codes, index) =>
    assert.equal(codes.replaceAll(" ", ""), unicode[index].replace(/\s/gu, "")),
  );
  assert.match(await split.innerText(), /Joined, for copying:/u);
  assert.match(
    (await split.locator(".apart-codes").first().getAttribute("class")) ?? "",
    /\bconcealed\b/u,
  );
  await page.locator("#toggle-mnemocode-split-result").click();
  assert.doesNotMatch(
    (await split.locator(".apart-codes").first().getAttribute("class")) ?? "",
    /\bconcealed\b/u,
  );
  await tab("restore");
  await page.locator("#mnemocode-restore-shares").fill(unicode.slice(0, 2).join("\n"));
  await page.locator("#mnemocode-restore").click();
  await waitText(page, "#mnemocode-restore-status", /The phrase is restored\./u);
  assert.match(await restored.innerText(), /mapped Unicode code points of/u);
  const backup = restored.locator(".apart-codes");
  assert.match((await backup.getAttribute("class")) ?? "", /\bconcealed\b/u);
  await restored.getByRole("button", { name: "Show backup" }).click();
  assert.doesNotMatch((await backup.getAttribute("class")) ?? "", /\bconcealed\b/u);
  // "Show backup" has shown the field too.
  assert.equal(
    ((await backup.textContent()) ?? "").replaceAll(" ", ""),
    await fieldValue(restored.locator("textarea").first()),
  );

  await originalSeedshiftShares(page, tab, split, restored);

  await tab("forgotten");
  await page.locator("#mnemocode-forgotten-kind-share").check();
  await page.locator("#mnemocode-forgotten-shares").fill(`${shares[0]}\n${marked.join(" ")}`);
  await page.locator("#mnemocode-forgotten-shares-wallet-none").check();
  await page.locator("#mnemocode-forgotten-shares-repair").click();
  await waitText(page, "#mnemocode-forgotten-shares-status", /The shares are written again\./u);
  const repaired = page.locator("#mnemocode-forgotten-shares-result");
  assert.deepEqual(
    await shownSecret(page.locator("#toggle-mnemocode-forgotten-shares-result"), () =>
      repaired.locator(".share-secret").allTextContents(),
    ),
    [shares[0], shares[1]],
  );
  assert.doesNotMatch(await repaired.innerText(), /abandon/u, "a repair never shows the phrase");

  assert.deepEqual(await storageSnapshot(page), before);
  assert.equal(run.requests.length, 0);
  run.checks.push(
    "MnemoCode shares: 2-of-3 split with fingerprints and its own reveal gate; restore with a ? element repaired jointly; ? digits inside a color repaired, a short color refused by its place; Unicode shares and their restored backup shown apart and joined; a share typed into Decode handed to Restore; a phrase refused as a share; share repair without the phrase; an Original Seedshift split names its word to remember and Restore gives the phrase back with it; storage/no HTTP",
  );
}

/**
 * The Original Seedshift: the split names the word to remember, and Restore asks for it. MnemoCode
 * TS 0.1.0's vectors end this phrase's Original Seedshift codes for the date with "addict".
 */
async function originalSeedshiftShares(page, tab, split, restored) {
  await tab("create");
  await page.locator("#mnemocode-encode-mode").selectOption("seedshift-legacy");
  await page.locator("#mnemocode-encode-dates").fill("23-09-2026");
  await page.locator("#mnemocode-split-form").selectOption("words");
  await page.locator("#mnemocode-create-backup").click();
  const remembered = split.locator("article", {
    has: page.locator("strong", { hasText: "Word to remember" }),
  });
  await remembered.waitFor();
  const [word, written] = await shownSecret(page.locator("#toggle-mnemocode-split-result"), () =>
    Promise.all([
      remembered.locator(".share-secret").textContent(),
      split.locator(".share-secret").allTextContents(),
    ]),
  );
  assert.equal(word, "addict");
  const original = written.slice(0, 2);
  await tab("restore");
  await page.locator("#mnemocode-restore-mode").selectOption("seedshift-legacy");
  assert.equal(await page.locator("#mnemocode-restore-last-word-field").isVisible(), true);
  await page.locator("#mnemocode-restore-dates").fill("23-09-2026");
  await page.locator("#mnemocode-restore-shares").fill(original.join("\n"));
  await page.locator("#mnemocode-restore-last-word").fill("addict");
  await page.locator("#mnemocode-restore").click();
  await waitText(page, "#mnemocode-restore-status", /The phrase is restored\./u);
  assert.equal(await shownField(restored.locator("textarea").last()), mnemonic);
  await page.locator("#mnemocode-restore-mode").selectOption("direct");
  assert.equal(await page.locator("#mnemocode-restore-last-word-field").isVisible(), false);
}

async function mnemocodeCoinEvidence(context, profile, run) {
  const { page, before } = await openBackupPanel(context, profile, run, "mnemocode-panel");
  await page.locator('[data-operation-tab][aria-controls="mnemocode-forgotten-panel"]').click();
  await page.locator("#mnemocode-forgotten-phrase").fill(mnemonic.replace(/about$/u, "?"));
  await page.locator("#mnemocode-forgotten-wallet-address-choice").check();
  const label = await page.locator("#mnemocode-forgotten-wallet-address-label").innerText();
  assert.equal(label, profile.id === "dash-community" ? "Dash address" : "Address");
  // The coin is read from the address: no coin is asked, and the page names the coins it is read
  // as. The first Dash Core receiving address of the public test phrase, among the first 20.
  await page
    .locator("#mnemocode-forgotten-wallet-address")
    .fill("XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5");
  await waitText(
    page,
    "#mnemocode-forgotten-wallet-address-coins",
    /^Read as an address of Dash\.$/u,
  );
  if (profile.id !== "dash-community") {
    // BIP44's first receiving address is of Bitcoin's form and of Bitcoin Cash's.
    await page
      .locator("#mnemocode-forgotten-wallet-address")
      .fill("1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA");
    await waitText(
      page,
      "#mnemocode-forgotten-wallet-address-coins",
      /^Read as an address of Bitcoin or Bitcoin Cash: each is looked for on its own paths\.$/u,
    );
    await page
      .locator("#mnemocode-forgotten-wallet-address")
      .fill("XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5");
  }
  assert.equal(
    await page.locator("#mnemocode-forgotten-wallet-addresses").evaluate((field) => field.value),
    "20",
  );
  await page.locator("#mnemocode-forgotten-search").click();
  await waitText(page, "#mnemocode-forgotten-status", /^Search complete/u);
  assert.match(
    await page.locator("#mnemocode-forgotten-result").innerText(),
    /Matched 1 of \d+ candidates against the address locally\./u,
  );
  assert.deepEqual(await storageSnapshot(page), before);
  assert.equal(run.requests.length, 0);
  run.checks.push(
    "MnemoCode wallet by an address, its coin read from it: a forgotten word found by a Dash address among the first 20; the coins named while typed; Dash-only label in the Dash edition; storage/no HTTP",
  );
}

/** Cohesive mnemocode cases; helpers stay private to this module. */
export class MnemoCodeBrowserCases {
  /** Shared mnemocodeRoundTrip boundary for the native browser cases. */
  static mnemocodeRoundTrip = mnemocodeRoundTrip;
  /** Shared mnemocodeShares boundary for the native browser cases. */
  static mnemocodeShares = mnemocodeShares;
  /** Shared mnemocodeLateCards boundary for the native browser cases. */
  static mnemocodeLateCards = mnemocodeLateCards;
  /** Shared mnemocodeShareList boundary for the native browser cases. */
  static mnemocodeShareList = mnemocodeShareList;
  /** Shared mnemocodeCoinEvidence boundary for the native browser cases. */
  static mnemocodeCoinEvidence = mnemocodeCoinEvidence;
}

async function encodeRecord(page, mode, format) {
  await page.locator('[data-operation-tab][aria-controls="mnemocode-create-panel"]').click();
  await page.locator("#mnemocode-encode-mode").selectOption(mode);
  await page.locator("#mnemocode-encode-format").selectOption(format);
  if (mode === "direct") {
    await page.locator("#mnemocode-encode-dates").evaluate((input) => {
      input.value = "";
    });
  } else {
    await page.locator("#mnemocode-encode-dates").fill("23-09-2026");
  }
  await page.locator("#mnemocode-create-backup").click();
  const payload = page.locator("#mnemocode-encode-result > .share-secret").first();
  await payload.waitFor();
  const value =
    (await shownSecret(page.locator("#toggle-mnemocode-created"), () => payload.textContent())) ??
    "";
  assert.doesNotMatch(value, /^MNC1:/u);
  assert.match((await payload.getAttribute("class")) ?? "", /\bconcealed\b/u);
  // Codes written joined are shown apart, so that a person sees which code to mark with ?; Copy
  // copies them as one line, and no second, joined line is shown.
  const joined = format === "unicode" || format === "colors-unicode";
  if (joined) {
    const codes = value.split(" ");
    if (format === "unicode") assert.equal(codes.length, mnemonic.split(" ").length);
    for (const code of codes) assert.match(code, /^[0-9A-F]{4}$/u);
  }
  assert.doesNotMatch(await page.locator("#mnemocode-codes-output").innerText(), /Joined/u);
  // The Original Seedshift adds the word to remember, concealed like the codes.
  const words = mode === "seedshift-legacy" ? 1 : 0;
  if (mode === "seedshift-legacy")
    assert.equal(
      await shownSecret(page.locator("#toggle-mnemocode-created"), () =>
        page.locator("#mnemocode-encode-result article .share-secret").textContent(),
      ),
      "addict",
    );
  assert.equal(await page.locator("#mnemocode-encode-result article").count(), words);
  // A QR code is the QR code block's, made only as stage 5 chooses: no QR buttons on the codes.
  assert.equal(await page.locator("#mnemocode-codes-output .share-qr-action").count(), 0);
  assert.match(
    await page.locator("#mnemocode-encode-fingerprints").innerText(),
    /^Original [0-9a-f]{8}/u,
  );
  assert.equal(
    await page.locator("#mnemocode-encode-result .mnemocode-palette").count(),
    format === "colors" || format === "colors-unicode" ? 1 : 0,
  );
  // Each swatch is labelled as the codes are written: #RRGGBB in colours, a pair of code points in
  // colour Unicode, so that the labels read in order are the codes themselves.
  if (format === "colors" || format === "colors-unicode") {
    const labels = await shownSecret(page.locator("#toggle-mnemocode-created"), () =>
      page.locator("#mnemocode-encode-result .mnemocode-swatch code").allTextContents(),
    );
    const label = format === "colors" ? /^#[0-9A-F]{6}$/u : /^[0-9A-F]{4} [0-9A-F]{4}$/u;
    assert.ok(labels.length > 0, `${format} swatches`);
    for (const text of labels) assert.match(text, label, `${format} swatch label`);
    assert.equal(labels.join("").replace(/\s/gu, ""), value.replace(/\s/gu, ""));
  }
  assert.equal(await page.locator("#mnemocode-encode-save-record").isDisabled(), true);
  assert.equal(await page.locator("#mnemocode-encode-copy").isDisabled(), true);
  return value;
}

/** Decodes `record` in `mode`; for the Original Seedshift with `lastWord`, "" for none. */
async function decodeRecord(page, record, mode, lastWord) {
  await page.locator('[data-operation-tab][aria-controls="mnemocode-decode-panel"]').click();
  await page.locator("#mnemocode-decode-mode").selectOption(mode);
  if (mode === "direct") {
    await page.locator("#mnemocode-decode-dates").evaluate((input) => {
      input.value = "";
    });
  } else {
    await page.locator("#mnemocode-decode-dates").fill("23-09-2026");
  }
  await page.locator("#mnemocode-input").fill(record);
  if (lastWord !== undefined) await page.locator("#mnemocode-decode-last-word").fill(lastWord);
  await page.locator("#decode-mnemocode").click();
  const output = page.locator("#mnemocode-decode-result textarea").first();
  await output.waitFor();
  const shown = await shownField(output);
  if (lastWord === "") assert.match(shown, new RegExp(mnemonic, "u"));
  else assert.equal(shown, mnemonic);
}
