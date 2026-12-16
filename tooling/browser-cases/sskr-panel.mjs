import assert from "node:assert/strict";
import { BrowserFixtures } from "../browser-regressions/fixtures.mjs";
import { shownField, shownSecret } from "./shown-secret.mjs";

// The public BIP39 test phrase of the fixtures and Blockchain Commons' published BCR-2020-011
// vector only. The Shamir shares (SSKR) panel on MnemoCode's WebAssembly: grouped shares in Compact
// UR and Bytewords, restored from a quorum in either form and mixed, the published vector restored,
// and the refusals: a member threshold of 1 for a group of several shares, and too few shares.
const { mnemonic } = BrowserFixtures;
const PUBLISHED_SHARES = [
  "ur:sskr/gogrrsbyadaefmnlbnctaaecvoqdfnjpbzecstfgaxtifpsskbfw",
  "ur:sskr/gogrrsbyadaohtrygabavahphnlrlpmkghwyiojkjtkpmdkncfjp",
  "ur:sskr/gogrrsbybgaefywsfefhiymofseyihfremkivwsogrespmclwepd",
  "ur:sskr/gogrrsbybgaootkoehgoztzcreloknrfvawyinssrksnmedtfmks",
  "ur:sskr/gogrrsbybgaaiaeenbuyksetonswsstduoprvwrphkbytlfzlyca",
];
/**
 * The BIP39 phrase of BCR-2020-011's secret 7daa851251002874e1a1995f0897e6b1, as the page's own
 * BIP39 code writes it (packages/recovery-backup/tests/sskr.test.ts compares the two).
 */
const PUBLISHED_PHRASE =
  "laundry feature duty pear action denial make creek gallery dwarf whale glove";

const tab = (page, name) =>
  page.locator(`[data-operation-tab][aria-controls="sskr-${name}-panel"]`).click();

/** Creates shares with the groups and form given; returns them as shown. */
async function created(page, { groupThreshold, groups, form }) {
  await tab(page, "create");
  const editor = page.locator("#sskr-groups");
  const rows = editor.locator("[data-threshold-group-row]");
  while ((await rows.count()) < groups.length)
    await editor.getByRole("button", { name: "Add group" }).click();
  while ((await rows.count()) > groups.length)
    await editor.getByRole("button", { name: `Remove group ${await rows.count()}` }).click();
  for (const [at, [threshold, count]] of groups.entries()) {
    await editor.getByLabel(`Group ${at + 1} shares created`).fill(String(count));
    await editor.getByLabel(`Group ${at + 1} shares required`).fill(String(threshold));
  }
  await page.locator("#sskr-group-threshold").fill(String(groupThreshold));
  await page.locator("#sskr-create-encoding").selectOption(form);
  await page.locator("#create-sskr").click();
  const result = page.locator("#sskr-create-result");
  await page.waitForFunction(
    () => (document.querySelector("#sskr-create-result")?.textContent ?? "") !== "",
  );
  return {
    shares: await shownSecret(page.locator("#toggle-sskr-created"), () =>
      result.locator(".share-secret").allTextContents(),
    ),
    text: await result.innerText(),
  };
}

/** Decode's phrase for `shares`, or its refusal. */
async function restored(page, shares) {
  await tab(page, "restore");
  await page.locator("#sskr-shares").fill(shares.join("\n"));
  await page.locator("#restore-sskr").click();
  const result = page.locator("#sskr-restore-result");
  await page.waitForFunction(
    () => (document.querySelector("#sskr-restore-result")?.textContent ?? "") !== "",
  );
  const phrase = result.locator("textarea").first();
  return {
    phrase: (await phrase.count()) === 0 ? undefined : await shownField(phrase),
    text: await result.innerText(),
  };
}

export class SskrPanelCase {
  static async run(context, profile, run, openWithLinkedPhrase) {
    const { page } = await openWithLinkedPhrase(context, profile, run, "sskr");
    // Two groups, both needed: 2 of 3 and 3 of 5, in Compact UR.
    const ur = await created(page, {
      groupThreshold: 2,
      groups: [
        [2, 3],
        [3, 5],
      ],
      form: "ur",
    });
    assert.equal(ur.shares.length, 8, ur.text);
    assert.ok(ur.shares.every((share) => /^ur:sskr\/[a-z]+$/u.test(share)));
    const quorum = [ur.shares[0], ur.shares[2], ur.shares[3], ur.shares[5], ur.shares[7]];
    assert.equal((await restored(page, quorum)).phrase, mnemonic);
    // Bytewords, one group of 2 of 3; Decode reads two of them with no form chosen.
    const words = await created(page, { groupThreshold: 1, groups: [[2, 3]], form: "words" });
    assert.equal(words.shares.length, 3);
    assert.ok(words.shares.every((share) => /^tuna next keep gyro( [a-z]{4})+$/u.test(share)));
    assert.equal((await restored(page, [words.shares[2], words.shares[0]])).phrase, mnemonic);
    // The published vector, in Compact UR.
    assert.equal((await restored(page, PUBLISHED_SHARES)).phrase, PUBLISHED_PHRASE);
    // Refused: one share of a set that needs two; a group of 2 shares with a threshold of 1.
    const few = await restored(page, [words.shares[1]]);
    assert.equal(few.phrase, undefined);
    assert.match(few.text, /Not enough SSKR shares to meet the recorded threshold\./u);
    const one = await created(page, { groupThreshold: 1, groups: [[1, 2]], form: "ur" });
    assert.equal(one.shares.length, 0);
    assert.match(one.text, /1 only for a group of one share/u);
    assert.equal(run.requests.length, 0);
    run.checks.push(
      "SSKR panel on MnemoCode: 2-of-2 groups (2 of 3, 3 of 5) in Compact UR and one 2-of-3 group in Bytewords restore the phrase from a quorum; BCR-2020-011's published vector restores its phrase; refused: one share of a 2-of-3 set, and a group of 2 shares with a threshold of 1.",
    );
  }
}
