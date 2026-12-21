import assert from "node:assert/strict";
import { desktopVersionNote } from "../key-derivation-launchers.mjs";

// The MHFE panel on a phone held upright (AUD-043-UI004). At each width, every operation tab keeps
// the page no wider than the window and every visible control inside it. The Slow mode notice
// names the executable file, a long word that once widened every panel of Recover & Back Up past
// the window: it wraps inside the notice now, its letters unchanged. A line that cannot wrap at all
// runs past the notice alone; no grid of Recover & Back Up grows for it.

/**
 * Phone widths in CSS pixels: the narrowest screen in use, a common Android width and that of a
 * recent iPhone.
 */
const PHONE_WIDTHS = [320, 360, 390];
/** Encrypt, Decrypt, Check, Change password, Hidden wallets, Repair, Password and Self-test. */
const OPERATION_COUNT = 8;
/** Subpixel layout may end a box a fraction of a pixel past the window; an overflow is wider. */
const SUBPIXEL_TOLERANCE = 1;

/**
 * Runs in the page, once the fonts are ready and the resized layout is drawn: the width of the
 * window and of the page, the visible controls and panels that reach past either side of the page,
 * and the notice's text with the width it needs and the width it has.
 */
async function measure(tolerance) {
  await document.fonts.ready;
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const windowWidth = document.documentElement.clientWidth;
  const past = (selector) =>
    [...document.querySelectorAll(selector)]
      .filter((item) => item.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .filter((item) => {
        const box = item.getBoundingClientRect();
        const [left, right] = [box.left + scrollX, box.right + scrollX];
        return box.width > 0 && (left < -tolerance || right > windowWidth + tolerance);
      })
      .map((item) => item.id || `${item.tagName.toLowerCase()}.${item.className}`);
  const notice = document.getElementById("mhfe-mode");
  return {
    windowWidth,
    pageWidth: document.documentElement.scrollWidth,
    controls: past("a[href], button, input, select, textarea, summary, label.file-choice"),
    panels: past("#recovery-workspace > .panel"),
    notice: { text: notice.textContent, needs: notice.scrollWidth, has: notice.clientWidth },
  };
}

export class MhfeNarrowLayoutCase {
  /**
   * Opens the MHFE panel of the Deriver of `profile` with the harness's `openBackupPanel`, then at
   * each phone width opens every operation tab, as a person on a phone does, and measures the page.
   * Nothing is typed.
   */
  static async run(context, profile, run, { openBackupPanel }) {
    const { page } = await openBackupPanel(context, profile, run, "mhfe-panel");
    const operations = await page
      .locator("#mhfe-panel [data-operation-tab]")
      .evaluateAll((tabs) => tabs.map((tab) => tab.getAttribute("aria-controls")));
    assert.equal(operations.length, OPERATION_COUNT);
    const note = desktopVersionNote(profile).text;
    const { height } = page.viewportSize();
    for (const width of PHONE_WIDTHS) {
      await page.setViewportSize({ width, height });
      for (const operation of operations) {
        await page.locator(`[data-operation-tab][aria-controls="${operation}"]`).click();
        await page.locator(`#${operation}`).waitFor();
        const state = `${operation} at ${width} pixels`;
        const fit = await page.evaluate(measure, SUBPIXEL_TOLERANCE);
        assert.ok(
          fit.pageWidth <= fit.windowWidth,
          `${state}: the page is ${fit.pageWidth} pixels wide in a window of ${fit.windowWidth}`,
        );
        assert.deepEqual(fit.controls, [], `${state}: controls past the edge of the page`);
        assert.ok(
          fit.notice.needs <= fit.notice.has,
          `${state}: the notice's text needs ${fit.notice.needs} pixels and has ${fit.notice.has}`,
        );
        assert.ok(fit.notice.text.includes(note), `${state}: the notice lacks "${note}"`);
      }
    }
    await MhfeNarrowLayoutCase.#unbreakableLine(page, height);
    return `MHFE at ${PHONE_WIDTHS.join(", ")} pixels: all ${OPERATION_COUNT} operation tabs keep the page and every visible control within the window; the notice wraps the file name unchanged; a line that cannot wrap leaves the panels at the window's width`;
  }

  /**
   * Holds the notice's text on one line, a word far wider than a phone, at the narrowest width:
   * the line runs past the notice, while the panels and every control keep within the page.
   */
  static async #unbreakableLine(page, height) {
    const notice = page.locator("#mhfe-mode");
    await page.setViewportSize({ width: PHONE_WIDTHS[0], height });
    await notice.evaluate((element) => element.style.setProperty("white-space", "nowrap"));
    const held = await page.evaluate(measure, SUBPIXEL_TOLERANCE);
    await notice.evaluate((element) => element.style.removeProperty("white-space"));
    assert.deepEqual(held.panels, [], "a line that cannot wrap widens the panels");
    assert.deepEqual(held.controls, [], "a line that cannot wrap pushes controls past the page");
    assert.ok(
      held.notice.needs > held.notice.has,
      "the line held whole fits the notice, so nothing is tested",
    );
  }
}
