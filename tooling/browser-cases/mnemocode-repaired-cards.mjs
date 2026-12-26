import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { unzipSync } from "fflate";
import { BrowserFixtures } from "../browser-regressions/fixtures.mjs";
import { MnemoCodePipeline } from "../browser-regressions/mnemocode-pipeline.mjs";
import { shownField, shownSecret } from "./shown-secret.mjs";

// The public BIP39 test phrase of the fixtures only; the cards read back are the page's own.
const FOLDER = resolve("test-results/mnemocode-repaired-cards");

const tab = (page, name) =>
  page.locator(`[data-operation-tab][aria-controls="mnemocode-${name}-panel"]`).click();

/** The shares shown in `result`, revealed by `toggle`. */
const shownShares = (page, toggle, result) =>
  shownSecret(page.locator(toggle), () =>
    page.locator(`${result} .share-secret`).allTextContents(),
  );

/** Restores `answer` with no Seedshift and gives the phrase. */
async function restored(page, waitText, answer) {
  await tab(page, "restore");
  await page.locator("#mnemocode-restore-mode").selectOption("direct");
  if (answer !== undefined) await page.locator("#mnemocode-restore-shares").fill(answer);
  await page.locator("#mnemocode-restore").click();
  await waitText(page, "#mnemocode-restore-status", /The phrase is restored\./u);
  return shownField(page.locator("#mnemocode-restore-result textarea").last());
}

/** Cards of repaired shares are those shares, never a new split (AUD-045-FUN003). */
export class MnemoCodeRepairedCardsCase {
  static async run(context, profile, run, openWithLinkedPhrase, waitText) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
    await page.locator("#mnemocode-split-set").selectOption("2 of 3");
    await page.locator("#mnemocode-split-form").selectOption("unicode");
    await MnemoCodePipeline.createBackup(page);
    const originals = await shownShares(
      page,
      "#toggle-mnemocode-split-result",
      "#mnemocode-split-result",
    );
    assert.equal(originals.length, 3);

    // Share 1 with its fourth code unreadable, and share 3 whole, are written again.
    const damaged = originals[0].split(" ").with(3, "?").join(" ");
    await tab(page, "forgotten");
    await page.locator("#mnemocode-forgotten-kind-share").check();
    const cards = page.locator("#mnemocode-repair-cards");
    assert.equal(await cards.isVisible(), false);
    await page.locator("#mnemocode-forgotten-shares").fill(`${damaged}\n${originals[2]}`);
    await page.locator("#mnemocode-forgotten-shares-wallet-none").check();
    const form = page.locator("#mnemocode-forgotten-shares-form");
    const repair = async () => {
      await page.locator("#mnemocode-forgotten-shares-repair").click();
      await waitText(page, "#mnemocode-forgotten-shares-status", /The shares are written again\./u);
    };
    // Bytewords print no cards.
    await form.selectOption("words");
    await repair();
    assert.equal(await cards.isVisible(), false);
    await form.selectOption("unicode");
    await repair();
    assert.equal(await cards.isVisible(), true);
    const repairedShares = await shownShares(
      page,
      "#toggle-mnemocode-forgotten-shares-result",
      "#mnemocode-forgotten-shares-result",
    );
    assert.deepEqual(repairedShares, [originals[0], originals[2]]);

    // The card settings are no edit of the repair: its shares stay while they are chosen.
    await page.locator("#mnemocode-repair-card-file-format").selectOption("pdf");
    await page.locator("#mnemocode-repair-card-page-size").selectOption("a6");
    assert.equal(await page.locator("#mnemocode-forgotten-shares-result .share-secret").count(), 2);
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 120_000 }),
      page.locator("#mnemocode-repair-card-save").click(),
    ]);
    assert.equal(download.suggestedFilename(), "share-cards-a6.zip");
    await waitText(page, "#mnemocode-repair-card-status", /^Saved share-cards-a6\.zip/u);

    // A file for each share, since shares are kept apart; Restore reads the two together.
    const cardFiles = Object.entries(unzipSync(readFileSync(await download.path())));
    // The folder has the number shown over the share, its place among those typed; the file has the
    // share's own number in the set.
    assert.deepEqual(
      cardFiles.map(([name]) => name.replace(/collection-[0-9A-F]+/u, "sheet")),
      ["share-1/sheet-1-1.pdf", "share-2/sheet-1-3.pdf"],
    );
    mkdirSync(FOLDER, { recursive: true });
    const paths = cardFiles.map(([name, bytes]) => {
      const path = resolve(FOLDER, name.replace("/", "-"));
      writeFileSync(path, bytes);
      return path;
    });
    await tab(page, "restore");
    await page.locator("#mnemocode-restore-files-pick").setInputFiles(paths);
    await waitText(page, "#mnemocode-restore-files-status", /found\./u);
    const set = page.locator("#mnemocode-restore-files-list article");
    assert.match(await set.innerText(), /Shares found: 1, 3; 2 needed\./u);
    await set.getByRole("button", { name: "Restore from these shares" }).click();
    assert.equal(await restored(page, waitText), BrowserFixtures.mnemonic);
    const printed = await page
      .locator("#mnemocode-restore-shares")
      .evaluate((field) => field.value.trim().split("\n"));
    assert.equal(printed.length, 2);
    // Each printed share joins the original that was never repaired.
    for (const share of printed)
      assert.equal(
        await restored(page, waitText, `${share}\n${originals[1]}`),
        BrowserFixtures.mnemonic,
      );
    assert.deepEqual(run.requests, []);
    run.checks.push(
      "Forgotten writes a damaged share and a whole one again and prints them as cards, offered for Unicode codes and not for Bytewords; Restore reads the two shares from their PDF files, and each restores the phrase with the original that was never repaired.",
    );
  }
}
