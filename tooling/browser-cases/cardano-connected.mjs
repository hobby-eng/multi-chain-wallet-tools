// Cardano in the Viewer, read from Blockfrost with the person's own project ID: the provider's
// answers are the public fixtures of the provider tests, served for its host alone, and every
// request is recorded. The key is visibly fake. The Dash Community Edition shows none of it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BrowserHarness } from "../browser-regressions/host.mjs";
import { viewerField } from "./viewer-fields.mjs";

const { root } = BrowserHarness;
const FIXTURES = resolve(root, "packages/public-data-providers/tests/fixtures/blockfrost");
const HOST = "cardano-mainnet.blockfrost.io";
const KEY = "mainnetTESTONLYTESTONLYTESTONLYTESTONLY";
const ADDRESS =
  "addr1qy2vzmtlgvjrhkq50rngh8d482zj3l20kyrc6kx4ffl3zfqayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwqf7zhh2";
const STAKE = "stake1uywjy7h05jmhx9y3wzy94td6xz4txynuccgam0zfn800v8qq33z29";
/** The fixture of each path the reads ask for, after the endpoint's /api/v0. */
const ANSWERS = [
  [/^\/blocks\/latest$/u, "blocks-latest.json"],
  [new RegExp(`^/addresses/${ADDRESS}$`, "u"), "address.json"],
  [new RegExp(`^/addresses/${ADDRESS}/total$`, "u"), "address-total.json"],
  [new RegExp(`^/accounts/${STAKE}$`, "u"), "account-registered.json"],
  [new RegExp(`^/accounts/${STAKE}/addresses/total$`, "u"), "account-addresses-total.json"],
  [new RegExp(`^/accounts/${STAKE}/addresses$`, "u"), "account-addresses.json"],
  [new RegExp(`^/accounts/${STAKE}/addresses/assets$`, "u"), "account-addresses-assets.json"],
];

const fixture = (name) => readFileSync(resolve(FIXTURES, name), "utf8");

export class CardanoConnectedCase {
  /**
   * Looks up an address and a stake address with the fake key, and checks where the key went, the
   * refusals before any request, a 403, Clear, and that neither the page nor storage keeps the key.
   */
  static async run(page) {
    const requests = [];
    // Every request the page makes, to any host: the route below answers Blockfrost's alone.
    const sent = [];
    page.on("request", (request) => {
      if (/^https?:/u.test(request.url())) sent.push(request.url());
    });
    let refuse = false;
    await page.route(`https://${HOST}/**`, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      requests.push({ url: request.url(), key: (await request.allHeaders()).project_id });
      const cors = { "access-control-allow-origin": "*" };
      if (refuse)
        return route.fulfill({ status: 403, headers: cors, body: fixture("error-403.json") });
      const path = url.pathname.replace(/^\/api\/v0/u, "");
      const page = Number(url.searchParams.get("page") ?? "1");
      const match = ANSWERS.find(([pattern]) => pattern.test(path));
      if (match === undefined)
        return route.fulfill({ status: 404, headers: cors, body: fixture("error-404.json") });
      // Every list here fits one page; the next page is empty.
      const body = page > 1 ? "[]" : fixture(match[1]);
      return route.fulfill({
        status: 200,
        headers: { ...cors, "content-type": "application/json" },
        body,
      });
    });

    await page.locator("#viewer-coin").selectOption("cardano");
    const block = page.locator("#cardano-provider-key-block");
    await block.waitFor({ state: "visible" });
    const field = page.locator("#cardano-provider-key");
    assert.equal(await field.getAttribute("class"), "concealed");
    await page.locator("#cardano-provider-key-toggle").click();
    assert.equal(await field.getAttribute("class"), "");
    await page.locator("#cardano-provider-key-toggle").click();
    assert.equal(await field.getAttribute("class"), "concealed");

    // No key, a phrase in the key field, a test network's key: refused before any request.
    await (await viewerField(page)).fill(ADDRESS);
    for (const [typed, message] of [
      ["", /mainnet followed by 32 letters and digits/u],
      ["abandon abandon abandon abandon", /mainnet followed by 32 letters and digits/u],
      [`preprod${"A".repeat(32)}`, /Cardano mainnet only/u],
    ]) {
      await field.fill(typed);
      // A stale message of the previous submit cannot stand for this one's.
      await page.locator("#viewer-error").evaluate((error) => {
        error.textContent = "";
      });
      await page.locator("#scan-button").click();
      await page.locator("#viewer-error").filter({ hasText: message }).waitFor();
    }
    assert.deepEqual(requests, []);

    await field.fill(KEY);
    await (await viewerField(page)).fill(ADDRESS.toUpperCase());
    await page.locator("#scan-button").click();
    await page.locator("#viewer-results").waitFor({ state: "visible" });
    const card = await page.locator("#viewer-activity").textContent();
    assert.match(card, new RegExp(STAKE, "u"));
    assert.match(card, /Native assets2/u);
    assert.match(card, /"SpaceBud3412"/u);
    assert.match(await page.locator("#viewer-summary").textContent(), /1\.5 ADA/u);

    await (await viewerField(page)).fill(STAKE);
    await page.locator("#scan-button").click();
    await page.locator("#viewer-results-description").filter({ hasText: STAKE }).waitFor();
    assert.match(await page.locator("#viewer-activity").textContent(), /Registered/u);

    // The key went to the provider's host in its header, and nowhere else.
    assert.ok(requests.length > 0);
    assert.deepEqual(
      sent.filter((url) => new URL(url).host !== HOST),
      [],
      "The page sent a request to another host",
    );
    for (const { url, key } of requests) {
      assert.equal(new URL(url).host, HOST);
      assert.equal(key, KEY);
      assert.ok(!url.includes(KEY), "A request URL held the project ID");
    }
    const download = page.waitForEvent("download");
    await page.locator("#viewer-export-json").click();
    const exported = readFileSync(await (await download).path(), "utf8");
    assert.match(exported, new RegExp(STAKE, "u"));
    assert.ok(!exported.includes(KEY), "The export held the project ID");
    assert.ok(!(await page.locator("body").textContent()).includes(KEY));

    // A batch of the address and its stake address counts the address once, in the stake address.
    await page.locator('[data-query-mode="batch"]').click();
    await (await viewerField(page, "viewer-batch-input")).fill(`${ADDRESS}\n${STAKE}`);
    await page.locator("#scan-button").click();
    await page
      .locator("#viewer-results-description")
      .filter({ hasText: "2 public addresses" })
      .waitFor();
    assert.match(await page.locator("#viewer-summary").textContent(), /1,004\.500083 ADA/u);
    assert.match(await page.locator("#viewer-result-help").textContent(), /counts it there only/u);
    await page.locator('[data-query-mode="single"]').click();
    await (await viewerField(page)).fill(STAKE);

    // A refused key is named as such, never read as an empty account.
    refuse = true;
    await page.locator("#scan-button").click();
    await page
      .locator("#viewer-error")
      .filter({ hasText: /HTTP 403/u })
      .waitFor();
    assert.equal(await page.locator("#viewer-results").isHidden(), true);
    refuse = false;

    // Private material in the lookup field is refused and erased before any request.
    const before = requests.length;
    await (await viewerField(page)).fill(`acct_xsk1${"q".repeat(60)}`);
    await page.locator("#scan-button").click();
    await page.locator("#viewer-error").filter({ hasText: "Private key-like material" }).waitFor();
    assert.equal(requests.length, before);

    // Clear empties the key; switching the coin away hides the field and keeps it, until Clear
    // with that coin selected.
    await page.locator("#clear-viewer").click();
    assert.equal(await field.inputValue(), "");
    await field.fill(KEY);
    await page.locator("#viewer-coin").selectOption("bitcoin");
    await block.waitFor({ state: "hidden" });
    assert.equal(await field.inputValue(), KEY);
    await page.locator("#clear-viewer").click();
    assert.equal(await field.inputValue(), "");
    await page.locator("#viewer-coin").selectOption("cardano");
    await field.fill(KEY);
    const stored = await page.evaluate(() => localStorage.length + sessionStorage.length);
    assert.equal(stored, 0);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
    assert.equal(await field.inputValue(), "");
    assert.ok(sent.every((url) => new URL(url).host === HOST));
    assert.ok(requests.every(({ url, key }) => key === KEY && !url.includes(KEY)));
    return "Cardano Viewer lookups with a fake Blockfrost project ID: key only in the header to its host, refusals before requests, 403, Clear and pagehide";
  }

  /** The Dash Community Viewer names neither Cardano nor its provider's key field. */
  static async absent(page) {
    assert.equal(await page.locator('#viewer-coin option[value="cardano"]').count(), 0);
    assert.equal(await page.locator("#cardano-provider-key").count(), 0);
    return "Dash Community Viewer has no Cardano and no provider key field";
  }
}
