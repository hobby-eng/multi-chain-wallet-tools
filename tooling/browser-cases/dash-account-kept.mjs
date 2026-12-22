import assert from "node:assert/strict";

const PHRASE = `${"abandon ".repeat(11)}about`; // Published BIP39 zero-entropy phrase.
/** Dash types visited between two looks at Dash Core; Identity and Masternode have no account. */
const VISITED = ["dash-identity", "dash-masternode", "dash-platform"];

/**
 * Dash Core keeps the network, account and range chosen on it, with the address they derive, when
 * a person visits another Dash type and returns, in the original wallet and in a BIP85 child wallet
 * alike (AUD-044-UI001). An account that the person edits is the one kept.
 */
export class DashAccountKeptCase {
  static async run(page) {
    await page.locator("#crypto-self-test-status.passed").waitFor();
    await page.locator("#clear-all").click();
    await page.locator("#mnemonic").fill(PHRASE);
    const original = await DashAccountKeptCase.#wallet(page, {
      prefix: "",
      tabs: "#protocol-tabs",
      derive: "#derive-button",
      list: "#address-list",
    });
    await page.locator("#include-bip85").check();
    await page.locator("#bip85-result").waitFor({ state: "visible" });
    await page.locator("#open-bip85-wallet").click();
    const child = await DashAccountKeptCase.#wallet(page, {
      prefix: "bip85-wallet-",
      tabs: "#bip85-wallet-tabs",
      derive: "#derive-bip85-wallet",
      list: "#bip85-wallet-list",
    });
    assert.notDeepEqual(child, original, "the child phrase derives addresses of its own");
    await page.locator("#clear-all").click();
    return { accountKeptThrough: VISITED, networks: ["mainnet", "testnet"], childWallet: true };
  }

  /** One wallet, whose fields' ids start with `prefix`, on both networks. */
  static async #wallet(page, { prefix, tabs, derive, list }) {
    const field = (name) => page.locator(`#${prefix}${name}`);
    const openType = (id) => page.locator(tabs).locator(`[data-adapter-id="${id}"]`).click();
    /** The one derived row, once the wallet shows `path`. */
    const row = async (path) => {
      await page.locator(derive).click();
      const shown = page.locator(list).locator(`.path-column[title="${path}"]`);
      await shown.waitFor({ state: "visible" });
      return page.locator(list).locator(".basic-address-cell .value").first().textContent();
    };
    const addresses = [];
    // The Dash Community Edition has the one coin and hides its list.
    if (await field("coin").isVisible()) await field("coin").selectOption("dash");
    await openType("dash-core");
    for (const [network, coinType] of [
      ["mainnet", 5],
      ["testnet", 1],
    ]) {
      await field("network").selectOption(network);
      await field("account").fill("7");
      await field("start").fill("4");
      await field("count").fill("1");
      const chosen = `m/44'/${coinType}'/7'/0/4`;
      const address = await row(chosen);
      for (const visited of VISITED) {
        await openType(visited);
        await openType("dash-core");
        assert.equal(await field("account").evaluate((input) => input.value), "7", visited);
        assert.equal(await row(chosen), address, `${network} after ${visited}`);
      }
      // The control: an account the person edits changes the path, and is then the one kept.
      await field("account").fill("0");
      await openType("dash-identity");
      await openType("dash-core");
      const other = await row(`m/44'/${coinType}'/0'/0/4`);
      assert.notEqual(other, address);
      addresses.push(address, other);
    }
    return addresses;
  }
}
