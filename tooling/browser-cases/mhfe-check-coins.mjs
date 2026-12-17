import assert from "node:assert/strict";
import { MHFE_ZERO_12 } from "../../test/support/mhfe-zero-12.ts";

// MHFE's Check with the coins of the Wallet Matcher's list, on MHFE's published zero-12 vector:
// the 24-word container of the public "abandon … about" phrase under "public test password" at the
// suite defaults, memory level 0 and PIM 0. MHFE compares an address it reads itself; any other is
// searched by the page once MHFE has recovered the phrase. Each check is a full recovery, minutes
// in a page opened as a file, so each address is a case of its own. The addresses are the first
// ones the Deriver derives for the phrase (BIP84, Solana's Phantom path, BNB Smart Chain's
// m/44'/60'/0'/0/0 and Dash Platform's DIP17 path), and the wrong one is the Solana address of the
// same phrase with the BIP39 passphrase "TREZOR".
const { container: CONTAINER, password: PASSWORD } = MHFE_ZERO_12;

/** What each case compares, how the search is described first, and what the check answers. */
export const MHFE_CHECK_COINS = Object.freeze({
  "mhfe-check-coins-bitcoin": {
    coin: "bitcoin",
    address: "bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu",
    described: /^Coin: Bitcoin · Type: .*Search: /u,
    verdict: /✓ Matches[\s\S]*Found at m\/84'\/0'\/0'\/0\/0\./u,
    editions: ["multi-chain"],
  },
  "mhfe-check-coins-solana": {
    coin: "solana",
    address: "HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk",
    described:
      /^Coin: Solana · Search: accounts 0 to 9, the first 100 receiving and change addresses/u,
    verdict: /✓ Matches[\s\S]*Found at m\/44'\/501'\/0'\/0' · Solana/u,
    editions: ["multi-chain"],
  },
  "mhfe-check-coins-usdt-bsc": {
    coin: "usdt-tether",
    address: "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
    described: /^Coin: USDT \(Tether\) · Search: accounts 0 to 9/u,
    // Every EVM coin of USDT derives this address at the same path; the first one found answers.
    verdict: /✓ Matches[\s\S]*Found at m\/44'\/60'\/0'\/0\/0 · USDT \(Tether\) on /u,
    editions: ["multi-chain"],
  },
  "mhfe-check-coins-dash-platform": {
    coin: "dash",
    address: "dash1krma5z3ttj75la4m93xcndna9ullamq9y5e9n5rs",
    // MHFE reads a Platform payment address (DIP17/DIP18) itself.
    described: /^Coin: Dash · Type: .*Search: /u,
    verdict: /✓ Matches[\s\S]*Found at m\/9'\/5'\/17'\/0'\/0'\/0\./u,
    editions: ["multi-chain", "dash-community"],
  },
  "mhfe-check-coins-no-match": {
    coin: "solana",
    address: "7zSmbu6gKkb6HB7UDPtHYjwCWuBHU1D4TpNZFm4sndQe",
    described: /^Coin: Solana · Search: /u,
    verdict: /✗ Does not match\./u,
    editions: ["multi-chain"],
  },
  "mhfe-check-coins-dash-no-match": {
    coin: "dash",
    // The Dash Platform address of the same phrase with the passphrase "TREZOR".
    address: "dash1kz2u58fhw95hcr7nm7h3yzw8n82r2l0rkqsvwr9q",
    described: /^Coin: Dash · Type: .*Search: /u,
    verdict: /✗ Does not match\./u,
    editions: ["dash-community"],
  },
});

/** A recovery of the vector in a page opened as a file takes up to seven minutes. */
const CHECK_TIMEOUT_MS = 1_200_000;

export class MhfeCheckCoinsCase {
  /** The cases of `profile`'s edition, by name. */
  static names(profile) {
    return Object.entries(MHFE_CHECK_COINS)
      .filter(([, check]) => check.editions.includes(profile.id))
      .map(([name]) => name);
  }

  static async run(context, profile, run, harness, name) {
    const { coin, address, described, verdict } = MHFE_CHECK_COINS[name];
    const { page, before } = await harness.openBackupPanel(context, profile, run, "mhfe-panel");
    await page
      .locator('#mhfe-panel [data-operation-tab][aria-controls="mhfe-check-panel"]')
      .click();
    await page.locator("#mhfe-check-container").fill(CONTAINER);
    await page.locator("#mhfe-check-container").blur();
    await page.locator("#mhfe-check-password").fill(PASSWORD);
    await page.locator("#mhfe-check-reference-kind").selectOption("address");
    // The list holds the Wallet Matcher's coins once loaded.
    await page.locator(`#mhfe-check-coin option[value="${coin}"]`).waitFor({ state: "attached" });
    await page.locator("#mhfe-check-coin").selectOption(coin);
    await page.locator("#mhfe-check-address").fill(address);
    // What is searched, and by whom, is said before any work.
    await page.waitForFunction(
      (pattern) =>
        new RegExp(pattern, "u").test(
          document.querySelector("#mhfe-check-search")?.textContent ?? "",
        ),
      described.source,
    );
    await page.locator("#mhfe-check").click();
    await page.waitForFunction(
      () => {
        const status = document.querySelector("#mhfe-check-status");
        return (
          (status?.textContent ?? "").startsWith("Check complete in ") ||
          status?.classList.contains("warning")
        );
      },
      undefined,
      { timeout: CHECK_TIMEOUT_MS },
    );
    assert.match(await page.locator("#mhfe-check-status").textContent(), /^Check complete in /u);
    const shown = await page.locator("#mhfe-check-result").innerText();
    assert.match(shown, verdict);
    // The phrase is never shown, and the password and passphrase fields are emptied.
    for (const text of [shown, await page.locator("#mhfe-check-status").textContent()])
      assert.equal(text.includes("abandon"), false);
    assert.equal(await page.locator("#mhfe-check-password").evaluate((field) => field.value), "");
    assert.deepEqual(await harness.storageSnapshot(page), before);
    assert.equal(run.requests.length, 0);
    run.checks.push(
      `MHFE Check of the published zero-12 vector with ${coin} ${address}: search described first, verdict ${verdict.source}; no phrase shown, storage and no HTTP`,
    );
  }
}
