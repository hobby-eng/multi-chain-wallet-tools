// What the built Viewer says of a batch whose lookups all failed, and for which coins it shows the
// history limit (AUD-048-UI003, UI006). The addresses are published ones; every provider refuses.
import assert from "node:assert/strict";
import { viewerField } from "./viewer-fields.mjs";

const HTTP = /^https?:\/\//u;
const ADDRESSES = [
  "1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH",
  "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
];

export class ViewerBatchOutcomesCase {
  static async run(context, page) {
    await ViewerBatchOutcomesCase.#historyLimit(page);
    const route = (route) =>
      route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, json: {} });
    await context.route(HTTP, route);
    try {
      await page.locator("#viewer-coin").selectOption("bitcoin");
      await page.locator('[data-query-mode="batch"]').click();
      await (await viewerField(page, "viewer-batch-input")).fill(ADDRESSES.join("\n"));
      await page.locator("#scan-button").click();
      await page
        .locator("#diagnostic-proof")
        .filter({ hasText: "No confirmed history was read" })
        .waitFor();
      assert.match(await page.locator("#viewer-summary").textContent(), /Unavailable/u);
    } finally {
      await context.unroute(HTTP, route);
    }
    return "The Viewer shows the history limit for Dash and Cardano alone, keeps Dash's own value, and claims no confirmed history for a Bitcoin batch whose every lookup failed";
  }

  static async #historyLimit(page) {
    const block = page.locator("#viewer-history-field");
    const limit = page.locator("#viewer-history-limit");
    const select = (coin) => page.locator("#viewer-coin").selectOption(coin);
    await select("dash");
    await block.waitFor({ state: "visible" });
    const bounds = () => limit.evaluate((input) => [input.min, input.max, input.value]);
    await limit.fill("7");
    const own = await bounds();
    for (const coin of ["bitcoin", "gnosis", "usdc", "tron"]) {
      await select(coin);
      await block.waitFor({ state: "hidden" });
      assert.equal(await limit.isDisabled(), true, `${coin} leaves the hidden limit enabled`);
    }
    await select("cardano");
    await block.waitFor({ state: "visible" });
    assert.equal(await limit.isEnabled(), true);
    assert.deepEqual(await bounds(), ["1", "200", "20"]);
    // A value that Cardano would refuse stands in no other coin's way.
    await limit.fill("0");
    await select("dash");
    await block.waitFor({ state: "visible" });
    assert.equal(await limit.isEnabled(), true);
    assert.deepEqual(await bounds(), own);
  }
}
