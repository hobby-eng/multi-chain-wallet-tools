// Cardano in the Viewer, read from Demeter's Blockfrost-compatible API with the person's own
// Demeter key: the provider's answers are the public fixtures of the provider tests, served for its
// host alone, and every request is recorded. The key is visibly fake. The Dash Community Edition
// shows none of it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CARDANO_TEXTS } from "../../packages/public-data-providers/src/cardano/cardano-facts.ts";
import { BrowserHarness } from "../browser-regressions/host.mjs";
import { CARDANO_PROVIDER } from "../cardano-provider.mjs";
import { viewerField } from "./viewer-fields.mjs";

const { root } = BrowserHarness;
const FIXTURES = resolve(root, "packages/public-data-providers/tests/fixtures/blockfrost");
const { host: HOST } = CARDANO_PROVIDER;
const KEY = "TESTONLY_TESTONLY_TESTONLY_TESTONLY";
const ADDRESS =
  "addr1qy2vzmtlgvjrhkq50rngh8d482zj3l20kyrc6kx4ffl3zfqayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwqf7zhh2";
const STAKE = "stake1uywjy7h05jmhx9y3wzy94td6xz4txynuccgam0zfn800v8qq33z29";
/** The address's three synthetic transactions of the history fixtures, oldest first. */
const TX = {
  received: "225815a99860d7d48370ebb1b647486b0ddf905a4708aeea0414268f01859ad7",
  "failed-script": "938986266f98c28185542f7b7252f0ef887581b987410a4cd207b423b66e7bb9",
  reference: "3eb173536c30511b226a8f8fcf1bfa9ce4be22d8384e68cbeb03a55ddefe9f02",
};
const TRANSACTIONS = `/addresses/${ADDRESS}/transactions`;
/** The fixture of each path the reads ask for, after the endpoint's /api/v0. */
const ANSWERS = [
  ...Object.entries(TX).flatMap(([name, hash]) => [
    [new RegExp(`^/txs/${hash}$`, "u"), `tx-${name}.json`],
    [new RegExp(`^/txs/${hash}/utxos$`, "u"), `tx-${name}-utxos.json`],
  ]),
  [/^\/blocks\/latest$/u, "blocks-latest.json"],
  [new RegExp(`^/addresses/${ADDRESS}$`, "u"), "address.json"],
  [new RegExp(`^/addresses/${ADDRESS}/total$`, "u"), "address-total.json"],
  [new RegExp(`^/accounts/${STAKE}$`, "u"), "account-registered.json"],
  [new RegExp(`^/accounts/${STAKE}/addresses/total$`, "u"), "account-addresses-total.json"],
  [new RegExp(`^/accounts/${STAKE}/addresses$`, "u"), "account-addresses.json"],
  [new RegExp(`^/accounts/${STAKE}/addresses/assets$`, "u"), "account-addresses-assets.json"],
];

const fixture = (name) => readFileSync(resolve(FIXTURES, name), "utf8");

/** The page of the address's transactions that `query` asks for, oldest first by default. */
function transactionsPage(query) {
  const entries = JSON.parse(fixture("address-transactions.json"));
  const ordered = query.get("order") === "desc" ? entries : entries.reverse();
  const count = Number(query.get("count") ?? "100");
  const page = Number(query.get("page") ?? "1");
  return JSON.stringify(ordered.slice((page - 1) * count, page * count));
}

/**
 * In a build with Dash, leaves Dash in Advanced mode's Orchard records, whose rules hide and
 * disable the history limit (`leave`), or checks that Dash's Auto mode shows it again when Dash is
 * selected after Cardano (`back`). Without Dash it does nothing.
 */
async function dashHistoryMode(page, step) {
  if ((await page.locator('#viewer-coin option[value="dash"]').count()) === 0) return;
  await page.locator("#viewer-coin").selectOption("dash");
  if (step === "back") {
    await page.locator("#viewer-history-field").waitFor({ state: "visible" });
    assert.equal(await page.locator("#viewer-history-limit").isEnabled(), true);
    return;
  }
  await page.locator('[data-detection-mode="advanced"]').click();
  await page.locator('[data-viewer-mode="shielded"]').click();
  assert.equal(await page.locator("#viewer-history-limit").isDisabled(), true);
  // The Show button beside the viewing key says Show or Hide, and its name says the whole action.
  const reveal = page.locator("#reveal-viewing-key");
  const state = () =>
    reveal.evaluate((button) => [
      button.textContent.trim(),
      button.getAttribute("aria-label"),
      button.getAttribute("aria-pressed"),
    ]);
  assert.deepEqual(await state(), ["Show", "Show viewing key", "false"]);
  await reveal.click();
  assert.deepEqual(await state(), ["Hide", "Hide viewing key", "true"]);
  await reveal.click();
  assert.deepEqual(await state(), ["Show", "Show viewing key", "false"]);
}

/** The note under the history limit. */
const historyNote = (page) => page.locator("#viewer-history-note").textContent();

/**
 * The address's newest transactions on its `card`, up to the history limit with Cardano's bounds:
 * all three, then the newest two with the first date read apart, and their CSV records. Returns
 * the history limit field.
 */
async function checkHistory(page, card, requests) {
  const limit = page.locator("#viewer-history-limit");
  await limit.waitFor({ state: "visible" });
  // Enabled although Dash's Orchard mode left it disabled, and again after the lookup's run.
  assert.equal(await limit.isEnabled(), true);
  assert.deepEqual(await limit.evaluate((input) => [input.min, input.max, input.value]), [
    "1",
    "200",
    "20",
  ]);
  assert.match(await historyNote(page), /two Demeter requests/u);
  assert.match(card, /All 3, newest first/u);
  const transactions = page.locator("#viewer-activity .viewer-address-card.direction-self");
  assert.match(await transactions.textContent(), /Script failed: only its collateral moved/u);
  assert.match(await transactions.textContent(), /−2 ADA/u);
  assert.equal(await page.locator("#viewer-activity .direction-received").count(), 2);
  assert.equal(await limit.isEnabled(), true);
  await limit.fill("2");
  await page.locator("#scan-button").click();
  await page.locator("#viewer-activity").filter({ hasText: "The newest 2 of 3" }).waitFor();
  assert.equal(await page.locator("#viewer-activity .direction-received").count(), 1);
  assert.ok(
    requests.some(({ url }) => url.endsWith(`${TRANSACTIONS}?count=1&page=1&order=asc`)),
    "The first date was not read",
  );
  const csvDownload = page.waitForEvent("download");
  await page.locator("#viewer-export-csv").click();
  const csv = readFileSync(await (await csvDownload).path(), "utf8");
  assert.match(csv, /\r\n\r\n"coin","network","address","transaction","block_height",/u);
  assert.match(
    csv,
    new RegExp(
      `"${TX["failed-script"]}","11500000","[^"]+","self","false","1000000","3000000","-2000000","2000000","0"`,
      "u",
    ),
  );
  return limit;
}

/**
 * Routes `page`'s requests to Demeter's host to the fixtures, recording each with its key header,
 * and every request of the page to any host. `answers` turns the next answers into Demeter's empty
 * 401 (`refuse`), one empty 429 with a readable one-second Retry-After (`limitOnce`) or the stake
 * account's lookup into a 500 (`failStake`).
 */
async function serveDemeter(page) {
  const requests = [];
  const sent = [];
  const answers = { refuse: false, limitOnce: false, failStake: false };
  page.on("request", (request) => {
    if (/^https?:/u.test(request.url())) sent.push(request.url());
  });
  await page.route(`https://${HOST}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    requests.push({ url: request.url(), key: (await request.allHeaders()).project_id });
    const cors = { "access-control-allow-origin": "*" };
    if (answers.refuse) return route.fulfill({ status: 401, headers: cors, body: "" });
    if (answers.limitOnce) {
      answers.limitOnce = false;
      return route.fulfill({
        status: 429,
        headers: { ...cors, "retry-after": "1", "access-control-expose-headers": "Retry-After" },
        body: "",
      });
    }
    const path = url.pathname.replace(/^\/api\/v0/u, "");
    if (answers.failStake && path.startsWith(`/accounts/${STAKE}`))
      return route.fulfill({ status: 500, headers: cors, body: fixture("error-500.json") });
    if (path === TRANSACTIONS)
      return route.fulfill({
        status: 200,
        headers: { ...cors, "content-type": "application/json" },
        body: transactionsPage(url.searchParams),
      });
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
  return { requests, sent, answers };
}

/**
 * A lookup of the stake address in the field when Demeter refuses the key, and when it limits one
 * request: the refusal named with where to get a key, never read as an empty account, and the wait
 * its Retry-After asks for shown before the retry's answer.
 */
async function checkRefusals(page, answers) {
  answers.refuse = true;
  await page.locator("#scan-button").click();
  await page
    .locator("#viewer-error")
    .filter({ hasText: /HTTP 401.*demeter\.run/u })
    .waitFor();
  assert.equal(await page.locator("#viewer-results").isHidden(), true);
  answers.refuse = false;
  answers.limitOnce = true;
  await page.locator("#scan-button").click();
  await page
    .locator("#viewer-status")
    .filter({ hasText: CARDANO_TEXTS.rateLimitWait(1) })
    .waitFor();
  await page.locator("#viewer-results-description").filter({ hasText: STAKE }).waitFor();
}

/**
 * The same batch where the stake address's own lookup fails: the address counts by itself, on the
 * page and in the JSON, and the note that names the stake address widens the page at no width
 * (AUD-048-FUN004, UI008).
 */
async function checkFailedStake(page, answers) {
  answers.failStake = true;
  await page.locator("#scan-button").click();
  const summary = page.locator("#viewer-summary");
  await summary.filter({ hasText: "Partial balance" }).waitFor();
  answers.failStake = false;
  assert.match(await summary.textContent(), /Partial balance1\.5 ADA/u);
  const help = page.locator("#viewer-result-help");
  assert.match(await help.textContent(), new RegExp(`The balance leaves out ${STAKE}`, "u"));
  assert.doesNotMatch(await help.textContent(), /counts it there only/u);
  const download = page.waitForEvent("download");
  await page.locator("#viewer-export-json").click();
  const { results } = JSON.parse(readFileSync(await (await download).path(), "utf8"));
  assert.deepEqual(
    results.map(({ address, balanceAtomic, includedIn }) => [address, balanceAtomic, includedIn]),
    [
      [ADDRESS, "1500000", undefined],
      [STAKE, null, undefined],
    ],
  );
  const size = page.viewportSize();
  for (const width of [360, 768, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    const over = await page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.documentElement;
      return scrollWidth - clientWidth;
    });
    assert.ok(over <= 0, `The notes are ${over} px wider than a page of ${width} px`);
  }
  if (size !== null) await page.setViewportSize(size);
}

export class CardanoConnectedCase {
  /**
   * Looks up an address and a stake address with the fake key, and checks where the key went, the
   * notice shown with the key's field, the refusals before any request, a 401, a 429's visible
   * wait, Clear, and that neither the page nor storage keeps the key.
   */
  static async run(page) {
    const { requests, sent, answers } = await serveDemeter(page);

    await dashHistoryMode(page, "leave");
    await page.locator("#viewer-coin").selectOption("cardano");
    const block = page.locator("#cardano-provider-key-block");
    await block.waitFor({ state: "visible" });
    // What the person needs is said before any lookup, with the field.
    assert.equal(
      await page.locator("#cardano-provider-key-notice").textContent(),
      CARDANO_TEXTS.keyNotice,
    );
    const field = page.locator("#cardano-provider-key");
    assert.equal(await field.getAttribute("class"), "concealed");
    await page.locator("#cardano-provider-key-toggle").click();
    assert.equal(await field.getAttribute("class"), "");
    await page.locator("#cardano-provider-key-toggle").click();
    assert.equal(await field.getAttribute("class"), "concealed");

    // No key, a phrase in the key field, one word of a phrase: refused before any request.
    await (await viewerField(page)).fill(ADDRESS);
    for (const [typed, message] of [
      ["", /16 to 128 letters, digits/u],
      ["abandon abandon abandon abandon", /16 to 128 letters, digits/u],
      ["abandon", /16 to 128 letters, digits/u],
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
    const limit = await checkHistory(page, card, requests);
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
      assert.ok(!url.includes(KEY), "A request URL held the key");
    }
    const download = page.waitForEvent("download");
    await page.locator("#viewer-export-json").click();
    const exported = readFileSync(await (await download).path(), "utf8");
    assert.match(exported, new RegExp(STAKE, "u"));
    assert.ok(!exported.includes(KEY), "The export held the key");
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
    await checkFailedStake(page, answers);
    await page.locator('[data-query-mode="single"]').click();
    await (await viewerField(page)).fill(STAKE);

    await checkRefusals(page, answers);

    // Private material in the lookup field is refused and erased before any request.
    const before = requests.length;
    await (await viewerField(page)).fill(`acct_xsk1${"q".repeat(60)}`);
    await page.locator("#scan-button").click();
    await page.locator("#viewer-error").filter({ hasText: "Private key-like material" }).waitFor();
    assert.equal(requests.length, before);

    // Clear empties the key; switching the coin away hides the field and keeps it, until Clear
    // with that coin selected.
    await page.locator("#clear-viewer").click();
    assert.equal(await field.evaluate((field) => field.value), "");
    await field.fill(KEY);
    await page.locator("#viewer-coin").selectOption("bitcoin");
    await block.waitFor({ state: "hidden" });
    // Bitcoin's lookups take no history limit, so Cardano's goes with its bounds and note.
    await page.locator("#viewer-history-field").waitFor({ state: "hidden" });
    assert.equal(await limit.isDisabled(), true);
    assert.equal(await field.evaluate((field) => field.value), KEY);
    await page.locator("#clear-viewer").click();
    assert.equal(await field.evaluate((field) => field.value), "");
    await dashHistoryMode(page, "back");
    await page.locator("#viewer-coin").selectOption("cardano");
    await field.fill(KEY);
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
    assert.equal(await field.evaluate((field) => field.value), "");
    assert.ok(sent.every((url) => new URL(url).host === HOST));
    assert.ok(requests.every(({ url, key }) => key === KEY && !url.includes(KEY)));
    return "Cardano Viewer lookups with a fake Demeter key: the notice with its field, key only in the header to its host, the newest transactions up to the limit and their export, refusals before requests, 401, a 429's shown wait, Clear and pagehide";
  }

  /** The Dash Community Viewer names neither Cardano nor its provider's key field. */
  static async absent(page) {
    assert.equal(await page.locator('#viewer-coin option[value="cardano"]').count(), 0);
    assert.equal(await page.locator("#cardano-provider-key").count(), 0);
    return "Dash Community Viewer has no Cardano and no provider key field";
  }
}
