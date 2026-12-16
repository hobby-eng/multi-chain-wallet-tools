import assert from "node:assert/strict";
import { shownSecret } from "./shown-secret.mjs";

// The public BIP39 test phrase of the fixtures and MnemoCode's published date example only.
// Re-encode from Shamir shares, as MnemoCode 0.3.0's re-encode takes them: shares split from a
// Seedshift-masked phrase restore the original phrase with the old dates, applied once; one share
// of a 2-of-3 set is refused.
const DATES = "23-09-2026";

const tab = (page, name) =>
  page.locator(`[data-operation-tab][aria-controls="mnemocode-${name}-panel"]`).click();

export class MnemoCodeReEncodeSharesCase {
  static async fromShares(context, profile, run, openWithLinkedPhrase, waitText) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "mnemocode");
    await tab(page, "create");
    await page.locator("#mnemocode-encode-mode").selectOption("seedshift");
    await page.locator("#mnemocode-encode-dates").fill(DATES);
    await page.locator("#mnemocode-split-set").selectOption("2 of 3");
    await page.locator("#mnemocode-split-form").selectOption("words");
    await page.locator("#mnemocode-create-backup").click();
    const split = page.locator("#mnemocode-split-result .share-secret");
    await split.first().waitFor({ state: "attached" });
    const shares = await shownSecret(page.locator("#toggle-mnemocode-split-result"), () =>
      split.allTextContents(),
    );
    assert.equal(shares.length, 3);

    await tab(page, "reencode");
    await page.locator("#mnemocode-reencode-mode").selectOption("seedshift");
    await page.locator("#mnemocode-reencode-dates").fill(DATES);
    // Refused: one share of a set that needs two.
    await page.locator("#mnemocode-reencode-input").fill(shares[0]);
    await page.locator("#mnemocode-reencode-read").click();
    await waitText(
      page,
      "#mnemocode-reencode-status",
      /^One share is not enough: this set needs 2\.$/u,
    );
    assert.equal(await page.locator("#mnemocode-reencode-confirmation").isHidden(), true);
    // Working: two shares, restored with the old dates in the worker, then confirmed as any old
    // backup's phrase.
    await page.locator("#mnemocode-reencode-input").fill(`${shares[2]}\n${shares[0]}`);
    await page.locator("#mnemocode-reencode-read").click();
    await page.locator("#mnemocode-reencode-confirmation:not([hidden])").waitFor();
    const result = page.locator("#mnemocode-reencode-result");
    assert.match(await result.innerText(), /73c5da0a/u);
    assert.equal(await page.locator("#mnemocode-reencode-stop").isHidden(), true);
    assert.equal(run.requests.length, 0);
    run.checks.push(
      "MnemoCode Re-encode from Shamir shares: two Bytewords shares of a Seedshift split restored with the old dates in the worker give the original phrase (fingerprint 73c5da0a) to confirm; one share of a 2-of-3 set refused.",
    );
  }
}
