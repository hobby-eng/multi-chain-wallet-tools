import assert from "node:assert/strict";

/**
 * A tab of Recover & Back Up opens at the workspace's start when the page has scrolled below it,
 * whether a person clicks the tab or a page action clicks it, as "Use in Recover & Back Up" does;
 * with the workspace in view, opening a tab leaves the page where it is.
 */
export class RecoveryTabStartCase {
  static async run(page) {
    await page.locator("#crypto-self-test-status.passed").waitFor();
    await page.locator("#recovery-backup-mode").click();
    const workspace = page.locator("#recovery-workspace");
    const tabs = workspace.locator("[data-recovery-tab]");
    const top = () => workspace.evaluate((section) => section.getBoundingClientRect().top);
    // MHFE's panel is long enough to scroll the workspace's top out of the window.
    await workspace.locator('[data-recovery-tab][aria-controls="mhfe-panel"]').click();
    for (const at of [(await tabs.count()) - 1, 0]) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      assert.ok((await top()) < 0, "the page has scrolled below the workspace's top");
      await tabs.nth(at).evaluate((tab) => tab.click());
      assert.ok(Math.abs(await top()) <= 1, `tab ${at + 1} opens at the workspace's start`);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    const before = await top();
    await tabs.nth(1).click();
    assert.equal(await top(), before, "a tab of a workspace in view leaves the page where it is");
    return "A tab of Recover & Back Up opens at the workspace's start after a scroll down, by a click or a page action, and leaves a workspace in view where it is";
  }
}
