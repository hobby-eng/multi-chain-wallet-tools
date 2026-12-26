// The Scanner's own settings and a scan that ends early, in the built page: a Dash setting left
// empty where the form hides it, the estimate and confirmation of large scans, and what a scan
// shows of the batches it had checked when a provider failed (AUD-047). BIP39's published
// zero-entropy phrase and BIP86's account key of it; every answer is synthetic.
import assert from "node:assert/strict";

const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const FIRST_ACCOUNT = "0x9858EfFD232B4033E47d90003D41EC34EcaEda94";
const ACCOUNT_XPUB =
  "xpub6BgBgsespWvERF3LHQu6CnqdvfEvtMcQjYrcRzx53QJjSxarj2afYWcLteoGVky7D3UKDP9QyrLprQ3VCECoY49yfdDEHGCtMMj92pReUsQ";
const HTTP = /^https?:\/\//u;
const BASE = "base-rpc.publicnode.com";
/** Base's chain ID 8453 (chainlist.org). */
const BASE_CHAIN = "0x2105";
/** One lookup reads 100 accounts, so that this many need two of them for each wallet layout. */
const TWO_BATCHES = "101";

/** Base's JSON-RPC answer to one call: the phrase's first account holds one unit. */
function result({ method, params }) {
  if (method === "eth_chainId") return BASE_CHAIN;
  if (method === "eth_blockNumber") return "0x10";
  if (method === "eth_getBalance" && params[0] === FIRST_ACCOUNT) return "0xde0b6b3a7640000";
  // A stablecoin's balanceOf: one zero ABI word.
  if (method === "eth_call") return `0x${"0".repeat(64)}`;
  return "0x0";
}

export class ScannerStoppedScanCase {
  static async run(context, page, requests) {
    const frame = page.frames().find((candidate) => candidate.parentFrame() === page.mainFrame());
    assert.ok(frame, "The actual opaque vault frame must exist");
    await ScannerStoppedScanCase.#hiddenSetting(frame);
    let batches = 0;
    const route = async (route) => {
      const request = route.request();
      requests.push({ url: request.url(), body: request.postData() });
      assert.equal(new URL(request.url()).hostname, BASE);
      const calls = [request.postDataJSON()].flat();
      if (calls.some(({ method }) => method === "eth_getBalance")) batches += 1;
      const headers = { "access-control-allow-origin": "*" };
      if (batches > 1) return route.fulfill({ status: 500, headers, json: {} });
      return route.fulfill({
        headers,
        json: calls.map((call) => ({ jsonrpc: "2.0", id: call.id, result: result(call) })),
      });
    };
    await context.route(HTTP, route);
    try {
      await ScannerStoppedScanCase.#stoppedScan(page, frame);
    } finally {
      await context.unroute(HTTP, route);
    }
    await ScannerStoppedScanCase.#largeKeyScan(frame);
    return "A hidden empty Dash setting blocks no scan of other coins; a scan stopped after its first batch keeps its rows as a part, with no total and a warning badge, at three widths; a large public-key scan asks to be confirmed";
  }

  /** An empty Dash setting left behind, and a coin the selected network lacks. */
  static async #hiddenSetting(frame) {
    await frame.locator("#recovery-coin").selectOption("dash");
    await frame.locator("#identity-gap-limit").evaluate((input) => {
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const estimate = frame.locator("#scan-estimate");
    assert.match(await estimate.textContent(), /Enter valid scan counts/u);
    await frame.locator("#automatic-candidates").check();
    for (const box of await frame.locator("#candidate-coins input[value]").all())
      if (await box.isChecked()) await box.uncheck();
    await frame.locator('#candidate-coins input[value="ethereum"]').check();
    await frame.locator('#candidate-coins input[value="base"]').check();
    assert.match(await estimate.textContent(), /^Base · Ethereum · /u);
    assert.doesNotMatch(await estimate.textContent(), /enter valid scan counts/iu);
    await frame.locator("#recovery-network").selectOption("testnet");
    assert.match(
      await estimate.textContent(),
      /^Ethereum · not on the selected network, so not scanned: Base · /u,
    );
    await frame.locator("#recovery-network").selectOption("mainnet");
    await frame.locator('#candidate-coins input[value="ethereum"]').uncheck();
  }

  /** Base alone, whose provider answers the first 100 accounts and then fails. */
  static async #stoppedScan(page, frame) {
    await frame.locator("#core-receive-count").fill(TWO_BATCHES);
    await frame.locator("#single-mnemonic").fill(PHRASE);
    await frame.locator("#start-recovery-scan").click();
    const list = frame.locator("#recovery-result-list");
    await list.locator(".scan-section").waitFor();
    await frame.waitForFunction(() => !document.getElementById("start-recovery-scan").disabled);
    assert.equal(await list.locator(".wallet-state").textContent(), "Completed with warnings");
    const section = list.locator(".scan-section");
    assert.match(await section.getAttribute("class"), /\bfailed\b/u);
    assert.match(await section.locator(".finding-card").first().textContent(), /9858EfFD/iu);
    assert.match(await section.locator(".section-metrics").textContent(), /StatusStopped/u);
    assert.match(await section.locator(".section-metrics").textContent(), /observed so far/u);
    assert.match(
      await section.locator(".section-warning").textContent(),
      /Only what was checked before it stopped is listed; the rest and the total are unknown\./u,
    );
    assert.match(
      await list.locator(".wallet-overview-metrics").textContent(),
      /Unavailable · incomplete balance coverage/u,
    );
    const size = page.viewportSize();
    for (const width of [360, 768, 1366]) {
      await page.setViewportSize({ width, height: 900 });
      const over = await frame.evaluate(() => {
        const { scrollWidth, clientWidth } = document.documentElement;
        return scrollWidth - clientWidth;
      });
      assert.ok(over <= 0, `The results are ${over} px wider than a page of ${width} px`);
    }
    if (size !== null) await page.setViewportSize(size);
  }

  /** The confirmation of a public-key scan above 1,000 lookups, gone again below. */
  static async #largeKeyScan(frame) {
    await frame.locator('[data-source-mode="public"]').click();
    await frame.locator("#recovery-coin").selectOption("ethereum");
    await frame.locator("#watch-only-keys").fill(ACCOUNT_XPUB);
    const warning = frame.locator("#large-scan-warning");
    await frame.locator("#watch-only-minimum").fill("20");
    await warning.waitFor({ state: "hidden" });
    await frame.locator("#watch-only-minimum").fill("200000");
    await warning.waitFor({ state: "visible" });
    await frame.locator("#start-recovery-scan").click();
    await frame
      .locator("#recovery-error")
      .filter({ hasText: "Confirm the warning above the Start button first." })
      .waitFor();
    await frame.locator("#watch-only-minimum").fill("20");
    await warning.waitFor({ state: "hidden" });
  }
}
