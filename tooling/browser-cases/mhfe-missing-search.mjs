import assert from "node:assert/strict";
import { MHFE_ZERO_12 } from "../../test/support/mhfe-zero-12.ts";

// MHFE's search for the words of a container phrase marked ? without its repair words, in the
// built Deriver: while it is open each tab shows only what the chosen search needs and none of its
// own restore, check or change; a refusal or a search that finds nothing keeps the person in it;
// an address of a coin MHFE does not compare is refused in plain words; a running search shows its
// time elapsed and left; and the Repair tab searches by itself, its result the container phrase
// found. Public data only: MHFE's zero-12 container, its own wallet's fingerprint and address, and
// the first Hedera Ed25519 alias of "abandon … about".

const { container: CONTAINER, containerFingerprint: CONTAINER_FINGERPRINT } = MHFE_ZERO_12;
const WORDS = CONTAINER.split(" ");
const MARKED = [...WORDS.slice(0, 23), "?"].join(" ");
const TWO_MARKED = [...WORDS.slice(0, 2), "?", ...WORDS.slice(3, 23), "?"].join(" ");
/**
 * An address of the zero-12 container's own wallet in each edition, at m/123'/4/9'/8
 * (tooling/browser-regressions/mhfe.mjs): the Dash edition compares Dash addresses only.
 */
const CONTAINER_ADDRESS = "bc1qpph2gpw6eyuhl0gm6w5hcml80rvy3th3l0l9qu";
const CONTAINER_DASH_ADDRESS = "XbTRnErdGtvGpfkNXN9SWDfPE2Cw8XLNVz";
const HEDERA_ALIAS =
  "0.0.302a300506032b657003210010fcec8c5db29aeab62272a08be39b1ec75eba50624351fba9948ff5d3d78ecf";

/**
 * The tabs that read a container: the field, what opens the block, the tab's own work that no
 * search shows, and the password a search that recovers candidates takes. Check refuses before
 * the read without a reference, so it is given a fingerprint first.
 */
const TABS = [
  {
    prefix: "decrypt",
    panel: "mhfe-restore-panel",
    field: "#mhfe-container",
    start: "#mhfe-decrypt",
    own: ["#mhfe-decrypt", "#mhfe-decrypt-add-password", "#mhfe-decrypt-source-words"],
    password: "#mhfe-decrypt-password",
  },
  {
    prefix: "check",
    panel: "mhfe-check-panel",
    field: "#mhfe-check-container",
    start: "#mhfe-check",
    own: ["#mhfe-check", "#mhfe-check-reference-kind"],
    password: "#mhfe-check-password",
    before: async (page) => {
      await page.locator("#mhfe-check-reference-kind").selectOption("fingerprint");
      await page.locator("#mhfe-check-fingerprint").fill("73c5da0a");
    },
  },
  {
    prefix: "rekey",
    panel: "mhfe-rekey-panel",
    field: "#mhfe-rekey-container",
    start: "#mhfe-rekey",
    own: ["#mhfe-rekey", "#mhfe-rekey-words"],
    password: "#mhfe-rekey-password",
  },
  {
    prefix: "wallets",
    panel: "mhfe-wallets-panel",
    field: "#mhfe-wallets-container",
    start: "#mhfe-wallets-start",
    own: ["#mhfe-wallets-start"],
    password: "#mhfe-wallets-missing-password",
  },
];

export class MhfeMissingSearchCase {
  /** The search on one Deriver page of `profile`; nothing is stored and nothing is requested. */
  static async run(context, profile, run, harness) {
    const { page, before } = await harness.openBackupPanel(context, profile, run, "mhfe-panel");
    const search = new MhfeMissingSearchCase(page, harness);
    for (const tab of TABS) run.checks.push(await search.showsOnlyTheSearch(tab));
    run.checks.push(await search.staysInTheSearch(profile));
    run.checks.push(await search.showsItsTime(profile));
    run.checks.push(await search.repairsBySearching());
    assert.deepEqual(await harness.storageSnapshot(page), before);
    assert.equal(run.requests.length, 0);
  }

  constructor(page, harness) {
    this.page = page;
    this.waitText = harness.waitText;
  }

  /** Opens `tab` with `container` and the search for its words marked ?. */
  async #open(tab, container) {
    const { page } = this;
    await page.locator(`#mhfe-panel [data-operation-tab][aria-controls="${tab.panel}"]`).click();
    await tab.before?.(page);
    await page.locator(tab.field).fill(container);
    await page.locator(tab.start).click();
    await page.locator(`#mhfe-${tab.prefix}-marked-no-card`).click();
    await page.locator(`#mhfe-${tab.prefix}-missing`).waitFor();
  }

  /** Whether `tab`'s password stands in the search's work slot. */
  async #inWorkSlot(tab) {
    return this.page
      .locator(tab.password)
      .evaluate((field, slot) => field.closest(slot) !== null, `#mhfe-${tab.prefix}-missing-work`);
  }

  async #visible(selectors) {
    return Promise.all(selectors.map((selector) => this.page.locator(selector).isVisible()));
  }

  /**
   * In `tab` the open search hides the tab's own work: all of it for the container's own wallet,
   * all but the password for a search that recovers candidates; an edit of the container field
   * closes the search and brings the form back.
   */
  async showsOnlyTheSearch(tab) {
    const { page } = this;
    const id = `#mhfe-${tab.prefix}-missing`;
    await this.#open(tab, MARKED);
    const hidden = tab.own.map(() => false);
    assert.deepEqual(await this.#visible(tab.own), hidden, `${tab.prefix}: before an answer`);
    assert.equal(
      await page.locator(`#mhfe-${tab.prefix}-marked-reading`).innerText(),
      "Word 24 of the container phrase cannot be read.",
    );
    await page.locator(`${id}-known`).selectOption("container-fingerprint");
    assert.deepEqual(await this.#visible([...tab.own, tab.password]), [...hidden, false]);
    await page.locator(`${id}-known`).selectOption("original-fingerprint");
    assert.deepEqual(await this.#visible([...tab.own, tab.password]), [...hidden, true]);
    // The password stands in the search's block, above Search, in the page's order too.
    assert.equal(await this.#inWorkSlot(tab), true);
    const password = await page.locator(tab.password).boundingBox();
    const search = await page.locator(`${id}-run`).boundingBox();
    assert.ok(password.y < search.y, `${tab.prefix}: the password above Search`);
    await page.locator(tab.field).fill(`${MARKED} `);
    assert.equal(await page.locator(id).isVisible(), false);
    assert.equal(await page.locator(tab.start).isVisible(), true);
    assert.equal(await this.#inWorkSlot(tab), tab.prefix === "wallets");
    return `MHFE ${tab.prefix}: the open search hides the tab's own work, shows the password only for a search that recovers candidates, and closes on an edit of the container`;
  }

  /** Refusals and a search that finds nothing keep the answers; Hedera is refused in plain words. */
  async staysInTheSearch(profile) {
    const { page } = this;
    const id = "#mhfe-decrypt-missing";
    await this.#open(TABS[0], MARKED);
    await page.locator(`${id}-known`).selectOption("container-fingerprint");
    await page.locator(`${id}-reference`).fill(CONTAINER_ADDRESS);
    await page.locator(`${id}-passphrase-used`).selectOption("yes");
    await page.locator(`${id}-passphrase`).fill("TREZOR");
    await page.locator(`${id}-run`).click();
    await this.waitText(
      page,
      "#mhfe-decrypt-marked-status",
      /eight hex digits, 0 to 9 and a to f\.$/u,
    );
    await page.locator(`${id}-reference`).fill(CONTAINER_FINGERPRINT);
    await page.locator(`${id}-run`).click();
    await this.waitText(
      page,
      "#mhfe-decrypt-marked-status",
      /^No candidate's own wallet has this address or fingerprint\./u,
    );
    assert.equal(await page.locator(id).isVisible(), true);
    assert.equal(await page.locator("#mhfe-decrypt-marked-card-field").isVisible(), false);
    assert.equal(
      await page.locator(`${id}-reference`).evaluate((field) => field.value),
      CONTAINER_FINGERPRINT,
    );
    if (profile.id === "dash-community")
      return "MHFE search: a wrong form and a search that finds nothing keep the answers";
    await page.locator(`${id}-known`).selectOption("container-address");
    await page.locator(`${id}-reference`).fill(HEDERA_ALIAS);
    await this.waitText(
      page,
      `${id}-search`,
      /^Hedera addresses are not searched here: MHFE's search compares addresses of .* only\. The master key fingerprint of the container's own wallet works for any coin/u,
    );
    await page.locator(`${id}-run`).click();
    await this.waitText(
      page,
      "#mhfe-decrypt-marked-status",
      /^Hedera addresses are not searched here/u,
    );
    assert.equal(await page.locator(id).isVisible(), true);
    return "MHFE search: a wrong form, a search that finds nothing and a Hedera alias keep the answers; Hedera is named with MHFE's coins and the fingerprint";
  }

  /**
   * A search of two missing words by an address outside the usual range, which runs through every
   * candidate, shows its time elapsed and left, and Cancel keeps it.
   */
  async showsItsTime(profile) {
    const { page } = this;
    const id = "#mhfe-decrypt-missing";
    await this.#open(TABS[0], TWO_MARKED);
    await page.locator(`${id}-known`).selectOption("container-address");
    await page
      .locator(`${id}-reference`)
      .fill(profile.id === "dash-community" ? CONTAINER_DASH_ADDRESS : CONTAINER_ADDRESS);
    await page.locator(`${id}-passphrase-used`).selectOption("no");
    await page.locator(`${id}-run`).click();
    const line = /^Compared [\d,]+ of 16,384 · (\d+) s elapsed · (?:estimating…|about .+ left)$/u;
    await this.waitText(page, "#mhfe-decrypt-marked-status", line);
    const first = await page.locator("#mhfe-decrypt-marked-status").innerText();
    await page.waitForTimeout(2200);
    const later = await page.locator("#mhfe-decrypt-marked-status").innerText();
    assert.match(later, line);
    assert.notEqual(later, first);
    await page.locator(`${id}-stop`).click();
    await page.locator(`${id}-run`).waitFor({ state: "visible" });
    assert.equal(await page.locator(id).isVisible(), true);
    return `MHFE search: its line runs ("${first}" then "${later}"), and Cancel keeps the search`;
  }

  /** Repair without repair words searches itself; its result is the container phrase found. */
  async repairsBySearching() {
    const { page } = this;
    const id = "#mhfe-repair-missing";
    await page
      .locator('#mhfe-panel [data-operation-tab][aria-controls="mhfe-repair-panel"]')
      .click();
    await page.locator("#mhfe-repair-container").fill(MARKED);
    await page.locator("#mhfe-repair-card").fill("");
    await page.locator("#mhfe-repair-container-run").click();
    await page.locator(id).waitFor();
    assert.equal(
      await page.locator("#mhfe-repair-reading").innerText(),
      "Word 24 of the container phrase cannot be read.",
    );
    assert.equal(await page.locator("#mhfe-repair-words-run").isVisible(), false);
    await page.locator(`${id}-known`).selectOption("container-fingerprint");
    assert.equal(await page.locator(`${id}-work`).isVisible(), false);
    await page.locator(`${id}-reference`).fill(CONTAINER_FINGERPRINT);
    await page.locator(`${id}-passphrase-used`).selectOption("no");
    await page.locator(`${id}-run`).click();
    const result = page.locator("#mhfe-repair-container-result");
    await this.waitText(page, "#mhfe-repair-container-result", /Found container phrase, 24 words/u);
    await result.getByRole("button", { name: "Show container" }).click();
    const shown = await result.innerText();
    assert.match(shown, /Found word 24: peace, with the container's own wallet\./u);
    assert.doesNotMatch(shown, /abandon/u);
    await result.getByRole("button", { name: "Use in Decrypt" }).click();
    await page.locator("#mhfe-restore-panel").waitFor({ state: "visible" });
    assert.equal(await page.locator("#mhfe-container").evaluate((field) => field.value), CONTAINER);
    return "MHFE Repair without repair words: its own search found word 24 by the container's fingerprint, showed the container phrase and no seed phrase, and handed it to Decrypt";
  }
}
