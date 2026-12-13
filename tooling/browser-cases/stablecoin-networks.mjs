import assert from "node:assert/strict";

const PHRASE = `${"abandon ".repeat(11)}about`; // Published BIP39 zero-entropy phrase.
/** The phrase's first EVM and Tron addresses, the host coins' startup vectors. */
const EVM = "0x9858EfFD232B4033E47d90003D41EC34EcaEda94";
const TRON = "TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH";
const BSC = "BNB Smart Chain · Binance-Peg (bridged by Binance)";
const NOT_TETHER =
  "Not issued by Tether: Binance mints it against tokens it holds, and only Binance redeems it.";

/** The first shown address of a result list. */
const firstAddress = (page, list = "#address-list") =>
  page.evaluate(
    (selector) =>
      document
        .querySelector(`${selector} [data-copy-field="address"]`)
        ?.parentElement?.querySelector(".value")?.textContent ?? null,
    list,
  );

/** The text of the options of a select. */
const options = (page, selector) => page.locator(`${selector} option`).allTextContents();

/**
 * USDT and USDC on the networks whose coin the Deriver now lists, in the Multi-Chain Deriver:
 * Binance's copy on BNB Smart Chain with its notice in the picker's note and the results, USDT on
 * Avalanche on the C-Chain's tab alone, the Wallet Matcher searching a token's addresses with its
 * networks' coins, and the child wallet's Network picker.
 */
export class StablecoinNetworksCase {
  static async run(page) {
    await page.locator("#crypto-self-test-status.passed").waitFor();
    await page.locator("#count").fill("1");
    await page.locator("#mnemonic").fill(PHRASE);
    await page.locator("#coin").selectOption("usdt-tether");
    assert.equal((await options(page, "#token-network")).at(-1), BSC);
    await page.locator("#token-network").selectOption("bnb-chain");
    await page.locator("#token-fee-row:not([hidden])").waitFor();
    const note = await page.locator("#token-fee-note").innerText();
    assert.ok(note.startsWith(NOT_TETHER), note);
    assert.match(note, /\(BNB\)/u);
    assert.deepEqual(await page.locator("#protocol-tabs [data-adapter-id]").allTextContents(), [
      "BIP44 · coin type 60",
    ]);
    await page.locator("#derive-button").click();
    await page.waitForFunction((address) => {
      const shown = document
        .querySelector('#address-list [data-copy-field="address"]')
        ?.parentElement?.querySelector(".value")?.textContent;
      return shown === address;
    }, EVM);
    const notices = await page.locator("#result-notices").innerText();
    assert.ok(notices.includes(NOT_TETHER), notices);
    assert.match(notices, /chain ID 56/u);

    // USDT on Avalanche stands on the C-Chain alone, with the same 0x address.
    await page.locator("#token-network").selectOption("avalanche");
    assert.deepEqual(await page.locator("#protocol-tabs [data-adapter-id]").allTextContents(), [
      "C-Chain · coin type 60",
    ]);
    assert.match(await page.locator("#token-fee-note").innerText(), /\(AVAX\)/u);
    await page.locator("#derive-button").click();
    await page.waitForFunction(
      (address) =>
        document.querySelector("#result-title")?.textContent?.includes("Avalanche") === true &&
        document
          .querySelector('#address-list [data-copy-field="address"]')
          ?.parentElement?.querySelector(".value")?.textContent === address,
      EVM,
    );

    // The Wallet Matcher searches USDT's addresses with its networks' coins and names them.
    await page.locator("#recovery-backup-mode").click();
    await page.locator("#wallet-matcher-panel").waitFor({ state: "visible" });
    await page.locator("#matcher-seeds").fill(PHRASE);
    await page.locator("#matcher-addresses").fill(`${EVM}\n${TRON}`);
    await page.locator("#matcher-coin").selectOption("usdt-tether");
    assert.match(
      await page.locator("#matcher-scope-note").innerText(),
      /USDT \(Tether\) has no addresses of its own/u,
    );
    await page.locator("#matcher-index-count").fill("2");
    await page.locator("#run-wallet-matcher").click();
    await page.waitForFunction(() =>
      /matches? found\.$/u.test(
        document.querySelector("#wallet-matcher-status")?.textContent ?? "",
      ),
    );
    const found = await page.locator("#wallet-matcher-results tbody").innerText();
    for (const structure of [
      "USDT (Tether) on Ethereum · Ethereum EOA · BIP44",
      "USDT (Tether) on Avalanche C-Chain · Avalanche C-Chain · coin type 60",
      `USDT (Tether) on ${BSC} · BNB Smart Chain BIP44 · coin type 60`,
      "USDT (Tether) on Tron · Tron BIP44",
    ])
      assert.ok(found.includes(structure), structure);
    await page.locator("#derive-generate-mode").click();

    // A BIP85 child wallet offers the tokens with the same Network picker.
    await page.locator("#include-bip85").check();
    await page.locator("#bip85-result").waitFor({ state: "visible" });
    await page.locator("#open-bip85-wallet").click();
    await page.locator("#bip85-wallet-coin").selectOption("usdt-tether");
    await page.locator("#bip85-wallet-token-network-field:not([hidden])").waitFor();
    assert.equal((await options(page, "#bip85-wallet-token-network")).at(-1), BSC);
    await page.locator("#bip85-wallet-token-network").selectOption("bnb-chain");
    assert.ok(
      (await page.locator("#bip85-wallet-token-fee-note").innerText()).startsWith(NOT_TETHER),
    );
    await page.locator("#bip85-wallet-count").fill("1");
    await page.locator("#derive-bip85-wallet").click();
    await page.locator("#bip85-wallet-results").waitFor({ state: "visible" });
    await page.waitForFunction(() => document.querySelector("#bip85-wallet-list .value") !== null);
    assert.match(await firstAddress(page, "#bip85-wallet-list"), /^0x[0-9a-fA-F]{40}$/u);
    assert.ok((await page.locator("#bip85-wallet-notices").innerText()).includes(NOT_TETHER));
    await page.locator("#clear-all").click();
    return {
      binancePegNoticeInPickerAndResults: true,
      avalancheTokenOnCChainOnly: true,
      matcherNamesTokenNetworks: true,
      childWalletTokenPicker: true,
    };
  }
}
