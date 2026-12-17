import assert from "node:assert/strict";
import { shownSecret } from "./shown-secret.mjs";

const PHRASE = `${"abandon ".repeat(11)}about`; // Published BIP39 zero-entropy phrase.

/**
 * Native keyboard selection leaves a supplemental workspace exactly as pointer selection does: Silent
 * Payments in the Multi-Chain Edition, Dash Mobile CoinJoin in the Dash Community Edition. The open
 * Child seeds block does not depend on the derivation type and keeps its child.
 */
export class ProtocolNavigationCase {
  static async run(page) {
    await page.locator("#crypto-self-test-status.passed").waitFor();
    await page.locator("#clear-all").click();
    await page.locator("#count").fill("1");
    await page.locator("#mnemonic").fill(PHRASE);
    await page.locator("#include-bip85").check();
    await page.locator("#bip85-result").waitFor({ state: "visible" });
    const child = await shownSecret(page.locator("#toggle-bip85-secret"), () =>
      page.locator("#bip85-output").evaluate((field) => field.value),
    );
    const silentPayments = (await page.locator("#include-silent-payment").count()) > 0;
    const feature = silentPayments ? "silent-payment" : "coinjoin";
    await page
      .locator(silentPayments ? "#include-silent-payment" : "#include-coinjoin-addresses")
      .check();
    await page.locator(`#${feature}-tab`).click();
    await page.waitForFunction(
      (id) => document.getElementById(id)?.getAttribute("aria-checked") === "true",
      `${feature}-tab`,
    );
    await page.locator("#protocol-tabs [data-adapter-id]").first().press("ArrowRight");
    await page.waitForFunction(() => !document.getElementById("derive-button").disabled);
    assert.equal(await page.locator(`#${feature}-tab`).getAttribute("aria-checked"), "false");
    if (silentPayments) assert.equal(await page.locator("#silent-payment-panel").isHidden(), true);
    await page.locator("#results").waitFor({ state: "visible" });
    assert.equal(
      await page
        .locator("#derivation-panel")
        .evaluate((panel) => panel.classList.contains("feature-tab-active")),
      false,
    );
    const active = await page
      .locator("#protocol-tabs [data-adapter-id]:focus")
      .getAttribute("data-adapter-id");
    assert.equal(
      await page.locator("#protocol-tabs [aria-checked=true]").getAttribute("data-adapter-id"),
      active,
    );
    assert.equal(await page.locator("#bip85-panel").isVisible(), true);
    assert.equal(
      await shownSecret(page.locator("#toggle-bip85-secret"), () =>
        page.locator("#bip85-output").evaluate((field) => field.value),
      ),
      child,
    );
    await page.locator("#clear-all").click();
    return {
      keyboardLeavesSupplementalPanel: feature,
      visibleOrdinaryResults: true,
      childSeedsKept: true,
      focusedProtocol: active,
    };
  }
}
