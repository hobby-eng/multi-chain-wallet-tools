import assert from "node:assert/strict";
import { MHFE_README } from "../help-links.mjs";

const MHFE_README_URL = MHFE_README.url;
const MHFE_README_SECTIONS = MHFE_README.sections;
import { byCodeUnits } from "../code-unit-order.mjs";

// What MHFE's browser package asks of a page, as the built Deriver does it without an Argon2 run:
// the weak-passphrase warning of the wallet-check draw and the help's links to MHFE's README. The
// search for missing container words, the Repair tab's included, is mhfe-missing-search.mjs.
/** A synthetic passphrase that MHFE's estimate calls weak, and one of mixed characters it does not. */
const WEAK = "abc";
const STRONG = "Synthetic-7q#Vw2!Lm9$Rt4&Zx8@Kp3%Hd6";

export class MhfePageDutiesCase {
  /**
   * The two duties on one Deriver page of `profile`, with the harness's `open`,
   * `storageSnapshot` and `waitPanelReady`; nothing is stored and nothing is requested.
   */
  static async run(context, profile, run, { open, storageSnapshot, waitPanelReady }) {
    const page = await open(context, profile, "key-derivation", run);
    const before = await storageSnapshot(page);
    const duties = new MhfePageDutiesCase(page);
    run.checks.push(await duties.walletCheckPassphrase());
    await page.locator("#recovery-backup-mode").click();
    await page.locator('[data-recovery-tab][aria-controls="mhfe-panel"]').click();
    await waitPanelReady(page, "mhfe-panel");
    run.checks.push(await duties.readmeLinks());
    assert.deepEqual(await storageSnapshot(page), before);
    assert.equal(run.requests.length, 0);
  }

  /** `page` is a Deriver opened on Generate & Derive. */
  constructor(page) {
    this.page = page;
  }

  /**
   * The wallet-check draw judges its BIP39 passphrase with MHFE's password module while it is
   * chosen, and says that a passing phrase is evidence of the draw.
   */
  async walletCheckPassphrase() {
    const { page } = this;
    const note = page.locator("#wallet-check-passphrase-strength");
    await page.locator("#passphrase").fill(WEAK);
    await page.waitForTimeout(800);
    assert.equal(await note.isVisible(), false, "no warning without the wallet check");
    await page.locator("#wallet-check-enabled").check();
    await note.waitFor({ state: "visible" });
    assert.match(
      await note.innerText(),
      /^This BIP39 passphrase is weak: about \d+ bits, by a rough estimate\. .*only as strong as the passphrase\.$/u,
    );
    await page.locator("#passphrase").fill(STRONG);
    await note.waitFor({ state: "hidden" });
    await page.locator("#passphrase").fill(WEAK);
    await note.waitFor({ state: "visible" });
    await page.locator("#wallet-check-enabled").uncheck();
    await note.waitFor({ state: "hidden" });
    const help = await page.locator("#wallet-check-help .recovery-help-popover").textContent();
    assert.match(
      help.replace(/\s+/gu, " "),
      /A phrase that passes is also evidence that it was drawn this way, which the deniability results of the MHFE specification do not cover\./u,
    );
    await page.locator("#passphrase").fill("");
    return "MHFE wallet check: a weak BIP39 passphrase warned of only while the option is ticked, a strong one not; the help says a passing phrase is evidence of the draw";
  }

  /** Every README section of MHFE's help links is linked, opened apart, and nothing is loaded. */
  async readmeLinks() {
    const links = await this.page
      .locator(`#mhfe-panel a[href^="${MHFE_README_URL}#"]`)
      .evaluateAll((anchors) =>
        anchors.map((anchor) => ({
          href: anchor.getAttribute("href"),
          target: anchor.getAttribute("target"),
          rel: anchor.getAttribute("rel"),
          ping: anchor.hasAttribute("ping"),
        })),
      );
    const sections = new Set(links.map(({ href }) => href.slice(MHFE_README_URL.length + 1)));
    assert.deepEqual([...sections].sort(byCodeUnits), [...MHFE_README_SECTIONS].sort(byCodeUnits));
    for (const link of links) {
      assert.equal(link.target, "_blank", link.href);
      assert.equal(link.rel, "noopener noreferrer", link.href);
      assert.equal(link.ping, false, link.href);
    }
    return `MHFE help: ${links.length} links to the ${sections.size} README sections MHFE names, each opened apart without a referrer`;
  }
}
