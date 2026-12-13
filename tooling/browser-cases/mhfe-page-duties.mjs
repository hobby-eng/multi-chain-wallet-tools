import assert from "node:assert/strict";
import { MHFE_README } from "../help-links.mjs";

const MHFE_README_URL = MHFE_README.url;
const MHFE_README_SECTIONS = MHFE_README.sections;
import { MHFE_ZERO_12 } from "../../test/support/mhfe-zero-12.ts";
import { byCodeUnits } from "../code-unit-order.mjs";

// What MHFE's browser package asks of a page, as the built Deriver does it without an Argon2 run:
// the weak-passphrase warning of the wallet-check draw, the help's links to MHFE's README, and
// the Repair tab's hand-over of a container phrase without repair words to Decode's search.
// Public data only: MHFE's zero-12 container, with word 24 marked ?.

const { container: CONTAINER, containerFingerprint: CONTAINER_FINGERPRINT } = MHFE_ZERO_12;
const MARKED = `${CONTAINER.split(" ").slice(0, 23).join(" ")} ?`;
/** A synthetic passphrase that MHFE's estimate calls weak, and one of mixed characters it does not. */
const WEAK = "abc";
const STRONG = "Synthetic-7q#Vw2!Lm9$Rt4&Zx8@Kp3%Hd6";

export class MhfePageDutiesCase {
  /**
   * The three duties on one Deriver page of `profile`, with the harness's `open`,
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
    run.checks.push(await duties.repairSearch());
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

  /**
   * The Repair tab with its repair words left empty offers the search for the words marked ?, and
   * hands the container phrase to Decode's search, which finds the word by the container's own
   * fingerprint without Argon2.
   */
  async repairSearch() {
    const { page } = this;
    await page
      .locator('#mhfe-panel [data-operation-tab][aria-controls="mhfe-repair-panel"]')
      .click();
    await page.locator("#mhfe-repair-container").fill(MARKED);
    await page.locator("#mhfe-repair-card").fill("");
    await page.locator("#mhfe-repair-container-run").click();
    const result = page.locator("#mhfe-repair-container-result");
    await result.getByRole("button", { name: "Search in Decode" }).waitFor();
    assert.match(
      await result.innerText(),
      /^Word 24 of the container phrase cannot be read\. No repair words are typed: without them, MHFE can search for it in Decode,/u,
    );
    await result.getByRole("button", { name: "Search in Decode" }).click();
    await page.locator("#mhfe-restore-panel").waitFor({ state: "visible" });
    assert.equal(await page.locator("#mhfe-container").inputValue(), MARKED);
    await page.locator("#mhfe-decrypt-missing").waitFor({ state: "visible" });
    assert.equal(await page.locator("#mhfe-decrypt-marked-card-field").isVisible(), false);
    assert.match(
      await page.locator("#mhfe-decrypt-missing-candidates").innerText(),
      /: 8 candidates\.$/u,
    );
    await page.locator("#mhfe-decrypt-missing-known").selectOption("container");
    await page.locator("#mhfe-decrypt-missing-reference").fill(CONTAINER_FINGERPRINT);
    await page.locator("#mhfe-decrypt-missing-passphrase-used").selectOption("no");
    await page.locator("#mhfe-decrypt-missing-run").click();
    const found = page.locator("#mhfe-decrypt-marked-result");
    await found.getByRole("button", { name: "Use it" }).waitFor();
    await found.getByRole("button", { name: "Show container" }).click();
    assert.match(
      await found.innerText(),
      /Found word 24: peace, with the container's own wallet\./u,
    );
    return "MHFE Repair without repair words: the search offered, handed to Decode with the container phrase, word 24 found by the container's own fingerprint";
  }
}
