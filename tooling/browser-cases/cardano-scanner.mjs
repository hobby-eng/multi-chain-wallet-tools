import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CARDANO_TEXTS } from "../../packages/public-data-providers/src/cardano/cardano-facts.ts";
import { BrowserHarness } from "../browser-regressions/host.mjs";
import { CARDANO_PROVIDER } from "../cardano-provider.mjs";

// Cardano in the actual Scanner with a visibly fake Demeter key and synthetic answers of Demeter's
// Blockfrost-compatible API in the shape of the vendored fixtures. The phrase is
// cardano-serialization-lib's test phrase, whose Icarus stake address and first base address are
// published (the Deriver's startup vectors,
// packages/verification/src/derivation-self-test-cardano.ts).
const { root } = BrowserHarness;
const FIXTURES = resolve(root, "packages/public-data-providers/tests/fixtures/blockfrost");
const { host: HOST } = CARDANO_PROVIDER;
const KEY = "TESTONLY_TESTONLY_TESTONLY_TESTONLY";
const PHRASE = "test walk nut penalty hip pave soap entry language right filter choice";
const STAKE = "stake1uyevw2xnsc0pvn9t9r9c7qryfqfeerchgrlm3ea2nefr9hqxdekzz";
const OWN =
  "addr1qx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwqfjkjv7";
const ASSET = "b0d07d45fe9514f80213f4020e5a61241458be626841cde717cb38a76e7574636f696e";

const fixture = (name) => JSON.parse(readFileSync(resolve(FIXTURES, name), "utf8"));
const cors = { "access-control-allow-origin": "*", "content-type": "application/json" };

/** Demeter's answer to `path` with `query`: the phrase's first stake key seen, all others unseen. */
function answer(path, query) {
  const first = query.get("page") === null || query.get("page") === "1";
  if (path === "/blocks/latest") return { status: 200, body: fixture("blocks-latest.json") };
  if (path === `/accounts/${STAKE}`)
    return {
      status: 200,
      body: {
        ...fixture("account-registered.json"),
        stake_address: STAKE,
        controlled_amount: "5500083",
      },
    };
  if (path === `/accounts/${STAKE}/utxos`)
    return {
      status: 200,
      body: first
        ? [
            {
              ...fixture("account-utxos.json")[0],
              address: OWN,
              amount: [
                { unit: "lovelace", quantity: "5000000" },
                { unit: ASSET, quantity: "12" },
              ],
            },
          ]
        : [],
    };
  if (path === `/accounts/${STAKE}/addresses`)
    return { status: 200, body: first ? [{ address: OWN }] : [] };
  if (/^\/accounts\/stake1[0-9a-z]+$/u.test(path))
    return { status: 404, body: fixture("error-404.json") };
  return { status: 500, body: fixture("error-500.json") };
}

/** The Scanner's Cardano seed scan, its key field and where the key went. */
export class CardanoScannerCase {
  static async run(context, page, requests) {
    const frame = page.frames().find((candidate) => candidate.parentFrame() === page.mainFrame());
    assert.ok(frame, "The actual opaque vault frame must exist");
    const route = async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      requests.push({ url: request.url(), key: (await request.allHeaders()).project_id });
      assert.equal(url.host, HOST);
      const { status, body } = answer(url.pathname.replace(/^\/api\/v0/u, ""), url.searchParams);
      await route.fulfill({ status, headers: cors, body: JSON.stringify(body) });
    };
    await context.route(`https://${HOST}/**`, route);
    try {
      const block = frame.locator("#cardano-provider-key-block");
      assert.equal(await block.isHidden(), true, "The key field waits for Cardano");
      await frame.locator("#recovery-coin").selectOption("cardano");
      await block.waitFor({ state: "visible" });
      assert.equal(await frame.locator("#core-receive-count").isVisible(), false);
      assert.equal(
        await frame.locator("#start-recovery-scan-label").textContent(),
        "Scan Cardano holdings",
      );
      // No public-key scan of Cardano.
      await frame.locator('[data-source-mode="public"]').click();
      assert.equal(
        await frame.locator('#recovery-coin option[value="cardano"]').isDisabled(),
        true,
      );
      await frame.locator('[data-source-mode="seed"]').click();
      await frame.locator("#recovery-coin").selectOption("cardano");
      // What the person needs is said with the field, before any scan.
      assert.equal(
        await frame.locator("#cardano-provider-key-notice").textContent(),
        CARDANO_TEXTS.keyNotice,
      );
      // Without the key, the start is refused before any request.
      await frame.locator("#single-mnemonic").fill(PHRASE);
      await frame.locator("#start-recovery-scan").click();
      await frame
        .locator("#recovery-error")
        .filter({ hasText: "Enter your Demeter API key" })
        .waitFor();
      assert.equal(requests.length, 0);
      const field = frame.locator("#cardano-provider-key");
      assert.equal(await field.evaluate((input) => input.classList.contains("concealed")), true);
      await field.fill(KEY);
      await frame.locator("#start-recovery-scan").click();
      // One coin's results show no tabs: the status says when the scan is complete.
      await frame.getByText("Recovery scan complete.").waitFor();
      const download = page.waitForEvent("download");
      await frame.locator("#export-recovery-json").click();
      const text = readFileSync(await (await download).path(), "utf8");
      assert.equal(text.includes(KEY), false, "The report holds the key");
      const section = JSON.parse(text).results.find(({ coinId }) => coinId === "cardano")
        .sections[0];
      assert.equal(section.state, "complete");
      assert.equal(section.findings.length, 1);
      const [finding] = section.findings;
      assert.equal(finding.title, STAKE);
      assert.equal(finding.balanceAtomic, "5500083");
      assert.ok(
        finding.fields.some(
          ({ label, value }) =>
            label === "Address · own key m/1852'/1815'/0'/0/0" && value.startsWith(OWN),
        ),
      );
      // Icarus: account 0, 20 accounts after it and stake keys /2/1 to /2/6; Ledger: account 0;
      // the seen key's latest block, outputs and addresses. Each with the key, as a header only.
      assert.equal(requests.length, 31);
      assert.ok(requests.every(({ key, url }) => key === KEY && !url.includes(KEY)));
      // Clear empties the field.
      await frame.locator("#clear-recovery").click();
      assert.equal(await field.evaluate((field) => field.value), "");
      assert.equal(await frame.locator("#clear-status").textContent(), "Cleared the page.");
      // Start, a plain button, makes the line old news; the empty fields are refused at once.
      await frame.locator("#start-recovery-scan").click();
      assert.equal(await frame.locator("#clear-status").textContent(), "");
      return "Cardano in the Scanner: its key field and notice shown with Cardano alone and refused when empty, Icarus and Ledger stake accounts read through their gaps, an own key's ADA and rewards counted, the key only in the project_id header and nowhere in the report, Clear empties it";
    } finally {
      await context.unroute(`https://${HOST}/**`, route);
    }
  }

  /** The Dash Community Scanner names no Cardano field. */
  static async absent(page) {
    const frame = page.frames().find((candidate) => candidate.parentFrame() === page.mainFrame());
    assert.ok(frame, "The actual opaque vault frame must exist");
    assert.equal(await frame.locator("#cardano-provider-key").count(), 0);
    return "Dash Community Scanner: no Cardano key field";
  }
}
