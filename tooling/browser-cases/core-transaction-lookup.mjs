import assert from "node:assert/strict";
import { DashScanTransactionFixture as Fixture } from "../../test/support/dashscan-transaction-fixture.ts";
import { viewerField } from "./viewer-fields.mjs";

const DASHSCAN = "https://dashscan.pshenmic.dev";

/**
 * Runs the Viewer's transaction and masternode lookups against recorded public DashScan answers; no
 * live provider is contacted. Auto detection, both advanced types, a batch, a hash the index does
 * not hold, and the refusal of a bare 64-hex value before any request.
 */
export class CoreTransactionLookupCase {
  #fixture = new Fixture();
  #page;
  #requests = [];

  constructor(page) {
    this.#page = page;
  }

  async run() {
    const page = this.#page;
    const handle = async (route) => {
      const request = route.request();
      assert.equal(request.method(), "GET");
      assert.equal(new URL(request.url()).origin, DASHSCAN);
      this.#requests.push(request.url());
      const response = await this.#fixture.fetch(request.url());
      await route.fulfill({
        status: response.status,
        body: await response.text(),
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
      });
    };
    await page.route(/^https?:\/\//u, handle);
    try {
      if (await page.locator('#viewer-coin option[value="dash"]').count())
        await page.locator("#viewer-coin").selectOption("dash");
      await page.locator("#viewer-network").selectOption("mainnet");
      // The recorded page holds the newest 3 of the masternode's transactions; a larger limit
      // asks for rows the recording lacks, which the lookup refuses as a short page.
      await page.locator("#viewer-history-limit").fill("3");
      const checks = {
        autoRegistration: await this.#autoRegistration(),
        notFound: await this.#notFound(),
        masternodeTypeRefusesOtherTransactions: await this.#masternodeType(),
        bareHashRefusedWithoutRequest: await this.#bareHash(),
        mixedBatch: await this.#batch(),
      };
      assert.ok(this.#requests.every((url) => url.startsWith(DASHSCAN)));
      return { ...checks, syntheticGetRequests: this.#requests.length };
    } finally {
      await page.unroute(/^https?:\/\//u, handle);
    }
  }

  /**
   * Clears the page, so that a result or refusal seen afterwards is this lookup's own. Clear all
   * reaches the boundary's field as a message, queued behind a type change's own: the case waits
   * until the field is empty, then types the value again until it stays, since one of those
   * messages may still be on its way.
   */
  async #lookup(value) {
    const page = this.#page;
    await page.locator("#clear-viewer").click();
    assert.equal(await page.locator("#clear-status").textContent(), "Cleared the page.");
    const field = await viewerField(page);
    for (let attempt = 1; (await field.evaluate((field) => field.value)) !== ""; attempt += 1) {
      assert.ok(attempt < 100, "Clear all did not empty the lookup field");
      await page.waitForTimeout(20);
    }
    for (let attempt = 1; ; attempt += 1) {
      await field.fill(value);
      await page.waitForTimeout(100);
      if ((await field.evaluate((field) => field.value)) === value) break;
      assert.ok(attempt < 20, "the lookup field kept being emptied after Clear all");
    }
    await page.locator("#scan-button").click();
    await page.waitForFunction(() => {
      const visible = (id) => !document.getElementById(id).hidden;
      return visible("viewer-results") || visible("viewer-error");
    });
  }

  /** Auto detection reads txid: of a ProRegTx and shows the masternode with it. */
  async #autoRegistration() {
    const page = this.#page;
    await this.#lookup(`txid:${Fixture.proTxHash}`);
    assert.equal(await page.locator("#viewer-results-heading").innerText(), "Dash masternode");
    const activity = await page.locator("#viewer-activity").innerText();
    for (const text of [
      "Masternode registration (ProRegTx)",
      "ENABLED",
      Fixture.payoutAddress,
      "198.13.46.221:9999",
      "Xx2CWSLeeUAYoR2JV2ykKAVcJtsYM7Vy9d",
    ])
      assert.ok(activity.includes(text), `the masternode result names ${text}`);
    assert.match(await page.locator("#viewer-completeness").innerText(), /newest 3 of 89,092/u);
    for (const format of ["csv", "json", "xlsx"])
      assert.equal(await page.locator(`#viewer-export-${format}`).isEnabled(), true);
    return true;
  }

  /** A hash the index does not hold is reported as not found, not as an error. */
  async #notFound() {
    const page = this.#page;
    await this.#lookup(`txid:${"cd".repeat(32)}`);
    assert.match(await page.locator("#viewer-summary").innerText(), /Not found/u);
    assert.equal(await page.locator("#viewer-error").isVisible(), false);
    return true;
  }

  /** The masternode type takes protx: and refuses a transaction that registers no masternode. */
  async #masternodeType() {
    const page = this.#page;
    await page.locator('[data-detection-mode="advanced"]').click();
    await page.locator('[data-viewer-mode="masternode"]').click();
    await this.#lookup(`protx:${Fixture.coinbase}`);
    assert.match(await page.locator("#viewer-error").innerText(), /no masternode registration/u);
    await this.#lookup(`protx:${Fixture.proTxHash}`);
    assert.equal(await page.locator("#viewer-results-heading").innerText(), "Dash masternode");
    return true;
  }

  /**
   * A bare 64-hex value is refused and erased in the boundary before any request, under the
   * transaction type and under Auto, with the reason and how to paste a hash again.
   */
  async #bareHash() {
    const page = this.#page;
    for (const choose of [
      () => page.locator('[data-viewer-mode="transaction"]').click(),
      () => page.locator('[data-detection-mode="auto"]').click(),
    ]) {
      await choose();
      const before = this.#requests.length;
      await this.#lookup(Fixture.coinbase);
      const error = await page.locator("#viewer-error").innerText();
      assert.match(error, /looks like a private key/u);
      assert.match(error, /paste it again with its prefix: txid: for a transaction/u);
      assert.equal(this.#requests.length, before);
      assert.equal(await (await viewerField(page)).evaluate((field) => field.value), "");
    }
    return true;
  }

  /** A mixed batch of Auto detection reads a transaction and a masternode. */
  async #batch() {
    const page = this.#page;
    await page.locator('[data-detection-mode="auto"]').click();
    await page.locator('[data-query-mode="batch"]').click();
    await (
      await viewerField(page, "viewer-batch-input")
    ).fill(`txid:${Fixture.assetLock}\nprotx:${Fixture.proTxHash}`);
    await page.locator("#scan-button").click();
    await page.waitForFunction(() =>
      document.getElementById("viewer-status").textContent.includes("Mixed batch complete"),
    );
    assert.match(await page.locator("#viewer-status").innerText(), /2 succeeded, 0 failed/u);
    await page.locator('[data-query-mode="single"]').click();
    return true;
  }
}
