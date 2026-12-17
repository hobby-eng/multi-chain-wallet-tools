import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BrowserHarness } from "../browser-regressions/host.mjs";

const { waitText } = BrowserHarness;

// Public fixtures only: the Inspector's own known answers (apps/psbt-inspector/src/
// self-test-vectors-*.ts), whose values test/oracles/inspector_coins_oracle.py reproduces.
const LITECOIN_PSBT = "cHNidP8BACoCAAAAAAFAQg8AAAAAABepFG6Rty1Vk+fUOR4v9E6R6YXDFkHwhwAAAAAAAA==";
const BITCOIN_CASH_PSBT =
  "cHNidP8BAHUCAAAAASaBcTce3/KF6Tet7qSze3gADAVmy7OtZGQXE8pCFxv2AAAAAAD+////AtPf9QUAAAAAGXapFNDFmQPFusKGh2DpD9UhpGZap2UgiKwA4fUFAAAAABepFDVF5uM7gyxHBQ8k0+65PJwDlIvHh7MuEwAAAQAiAMLrCwAAAAAZdqkUhc/xCX/Z4Ai7NK9wnGIZeziXikiIrAAAAA==";
const DOGECOIN_PSBT =
  "cHNidP8BAFUBAAAAAbj95gF4e9jJWqAuRbJJWbJHl2nR4HWHsehTVdevvMTBAAAAAAD/////AcAivh0AAAAAGXapFL2SCIu36C1hGpuU+7dKCQgVK3hPiKwAAAAAAAEAVQEAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////AP////8BAGXNHQAAAAAZdqkUvZIIi7foLWEam5T7t0oJCBUreE+IrAAAAAAAAA==";
const BIP67_SCRIPT =
  "522102fe6f0a5a297eb38c391581c4413e084773ea23954d93f7753db7dc0adc188b2f2102ff12471208c14bd580709cb2358d98975247d8765f92bc25eab3b2763ed605f852ae";
const BIP67_KEYS = [
  "02ff12471208c14bd580709cb2358d98975247d8765f92bc25eab3b2763ed605f8",
  "02fe6f0a5a297eb38c391581c4413e084773ea23954d93f7753db7dc0adc188b2f",
];
const COINS = ["bitcoin", "bitcoin-cash", "dash", "dogecoin", "litecoin"];

// Expected values of the tab audit's fixes: Bitcoin Core 32.1's getdescriptorinfo, deriveaddresses
// and decodepsbt, and each node's decodescript names (apps/psbt-inspector/tests/*.test.ts name them).
const KEY_A = "03a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd";
const KEY_B = "02fe6f0a5a297eb38c391581c4413e084773ea23954d93f7753db7dc0adc188b2f";
const KEY_C = "02ff12471208c14bd580709cb2358d98975247d8765f92bc25eab3b2763ed605f8";
// Five inputs and no UTXO: Bitcoin Core 32.1's createpsbt with psbt_version 2.
const FIVE_INPUT_PSBT =
  "cHNidP8BAgQCAAAAAQMEAAAAAAEEAQUBBQEBAfsEAgAAAAABDiB1D2mIj33P+a8or9dH8aCj95RIgel1rq4K0LJ1VFk2mQEPBAAAAAABEAT/////AAEOIJ3TpkA5JQCMM+VK94rQYdWfTWWFOSPUkCvtW/4l9hvLAQ8EAQAAAAEQBP////8AAQ4gy/uDeKpJrDImoxxqrvAw0D0KIfCvkb7fbwEJN7kp41MBDwQCAAAAARAE/////wABDiDZyc9RBlA/oSjWkNoysca9GoWzhpD+TEeqFhXd2tT+mQEPBAMAAAABEAT/////AAEOIIidjtZ35+n4PHwufy530hAisw/f4HRaePEQh14IUpAzAQ8EBAAAAAEQBP////8AAQMIgPD6AgAAAAABBBYAFMQw9kxHVtoxDb0aCFVy7ymZJicsAA==";
// Dash Core's rpc_psbt.json, valid[0]: a classic transaction.
const DASH_PSBT = JSON.parse(
  readFileSync(
    new URL("../../apps/psbt-inspector/tests/upstream/dash-core-rpc-psbt.json", import.meta.url),
    "utf8",
  ),
).valid[0];
// BIP370's PSBT v2 with both required locks: Bitcoin Core's rpc_psbt.json, valid[37].
const PSBT_V2 = JSON.parse(
  readFileSync(
    new URL("../../apps/psbt-inspector/tests/upstream/bitcoin-core-rpc-psbt.json", import.meta.url),
    "utf8",
  ),
).valid[37];

/** The option values of the select `selector`, and those of them the page disables. */
async function options(page, selector) {
  return page.locator(`${selector} option`).evaluateAll((items) => ({
    values: items.map((item) => item.value),
    disabled: items.filter((item) => item.disabled).map((item) => item.value),
    labels: items.map((item) => item.textContent),
  }));
}

/** Litecoin, Bitcoin Cash and Dogecoin in every Inspector tab that serves them. */
export class InspectorCoinsCase {
  #page;

  constructor(page) {
    this.#page = page;
  }

  async #inspect(chain, psbt) {
    const page = this.#page;
    await page.locator('[data-mode="inspector"]').click();
    await page.locator("#psbt-chain").selectOption(chain);
    await page.locator("#psbt-network").selectOption("mainnet");
    await page.locator("#psbt-input").fill(psbt);
    await page.locator("#inspect-button").click();
    await page.locator("#psbt-results").waitFor({ state: "visible" });
    assert.equal(await page.locator("#psbt-error").isVisible(), false, chain);
    return page.locator("#psbt-results").innerText();
  }

  async #psbts() {
    const litecoin = await this.#inspect("litecoin", LITECOIN_PSBT);
    assert.match(litecoin, /Litecoin Core/u);
    assert.match(litecoin, /MHyo82NTAkh5MrAS1hBjxQ3ARSBZfkhZYB/u);
    assert.match(litecoin, /0\.01000000 LTC \(1000000 litoshis\)/u);
    // This PSBT has no inputs: the fee says so instead of naming missing input values.
    assert.match(litecoin, /Unavailable · the PSBT has no inputs/u);
    assert.doesNotMatch(litecoin, /input values are missing/u);
    const bitcoinCash = await this.#inspect("bitcoin-cash", BITCOIN_CASH_PSBT);
    assert.match(bitcoinCash, /Bitcoin Cash Node/u);
    assert.match(bitcoinCash, /bitcoincash:qrgvtxgrckav9p58vr5sl4fp53n94fm9yqx5my8c6a/u);
    assert.match(bitcoinCash, /Legacy address/u);
    assert.match(bitcoinCash, /0\.00000301 BCH \(301 sat\)/u);
    assert.match(bitcoinCash, /Bitcoin Cash · SIGHASH_FORKID/u);
    assert.match(bitcoinCash, /Not supported by Bitcoin Cash Node/u);
    const dogecoin = await this.#inspect("dogecoin", DOGECOIN_PSBT);
    assert.match(dogecoin, /libdogecoin/u);
    assert.match(dogecoin, /DNRTC6GZ5evmM7BZWwPqF54fyDqUqULMyu/u);
    assert.match(dogecoin, /0\.01000000 DOGE \(1000000 koinu\)/u);
    // Only the checks of fields each coin's PSBT format defines: no witness script, preimages or
    // BIP370 flags for Bitcoin Cash Node and libdogecoin, and no BIP370 flags for Litecoin Core.
    for (const [chain, text] of [
      ["bitcoin-cash", bitcoinCash],
      ["dogecoin", dogecoin],
    ]) {
      assert.match(text, /Redeem script commitment/u, chain);
      assert.doesNotMatch(
        text,
        /witness script commitments|Hash preimages|Taproot control-block/u,
        chain,
      );
    }
    for (const [chain, text] of [
      ["litecoin", litecoin],
      ["bitcoin-cash", bitcoinCash],
      ["dogecoin", dogecoin],
    ])
      assert.doesNotMatch(text, /transaction-modifiable flags/u, chain);
    // A change of chain retires the shown result and names the coin's own test network.
    await this.#page.locator("#psbt-chain").selectOption("bitcoin-cash");
    assert.equal(await this.#page.locator("#psbt-results").isVisible(), false);
    const network = await options(this.#page, "#psbt-network");
    assert.equal(network.labels[1], "Testnet / Chipnet");
    await this.#page.locator("#psbt-network").selectOption("regtest");
    await this.#page.locator("#psbt-chain").selectOption("dogecoin");
    assert.deepEqual((await options(this.#page, "#psbt-network")).disabled, ["regtest"]);
    assert.equal(
      await this.#page.locator("#psbt-network").evaluate((field) => field.value),
      "testnet",
    );
  }

  async #scripts() {
    const page = this.#page;
    await page.locator('[data-mode="script"]').click();
    for (const [chain, address] of [
      ["dogecoin", "9zLw43BKKfhh6nyMdCyestAhaxMjqXLwtA"],
      ["litecoin", "ltc1qknwt9mhqpd7hrjrvpqz57zjqk28xlp2h90te6v22en0m3uctnamsj9wyzu"],
      ["bitcoin-cash", "bitcoincash:ppttar4f8yf0xa592s4z4pj22cq03zn82sqt8glpum"],
    ]) {
      await page.locator("#script-chain").selectOption(chain);
      await page.locator("#script-network").selectOption("mainnet");
      await page.locator("#script-input").fill(BIP67_SCRIPT);
      await page.locator("#decode-script").click();
      await page.locator("#script-results").waitFor({ state: "visible" });
      assert.match(await page.locator("#script-wrappers").innerText(), new RegExp(address, "u"));
    }
  }

  async #builder() {
    const page = this.#page;
    await page.locator('[data-mode="builder"]').click();
    await page.locator("#builder-chain").selectOption("litecoin");
    assert.deepEqual((await options(page, "#builder-wrapper")).disabled, ["p2tr", "p2tr-musig2"]);
    await page.locator("#builder-chain").selectOption("dogecoin");
    assert.equal(await page.locator("#builder-wrapper").evaluate((field) => field.value), "p2sh");
    assert.deepEqual((await options(page, "#lock-kind")).disabled, [
      "relative-blocks",
      "relative-time",
    ]);
    await page.locator("#builder-network").selectOption("testnet");
    await page.locator("#policy-mode").selectOption("locked-multisig");
    await page.locator("#lock-kind").selectOption("none");
    await page.locator("#required-signatures").fill("2");
    await page.locator("#builder-key-order").selectOption("bip67");
    await page.locator("#public-keys").fill(BIP67_KEYS.join("\n"));
    await page.locator("#build-policy").click();
    await waitText(page, "#policy-address", /^2N19tNw3Ss4L9QDERtCw7FhXb6jBsYmeXNu$/u);
  }

  async #wallet() {
    const page = this.#page;
    await page.locator('[data-mode="wallet"]').click();
    // Dogecoin Core has no descriptor wallet; its multisig is the policy builder's.
    assert.deepEqual((await options(page, "#wallet-chain")).values, [
      "bitcoin",
      "bitcoin-cash",
      "dash",
      "litecoin",
    ]);
    await page.locator("#wallet-chain").selectOption("bitcoin-cash");
    await page.locator("#wallet-network").selectOption("mainnet");
    await page.locator("#wallet-keys").fill(BIP67_KEYS.join("\n"));
    await page.locator("#build-wallet").click();
    await page.locator("#wallet-results").waitFor({ state: "visible" });
    assert.match(
      await page.locator("#wallet-address-rows").innerText(),
      /bitcoincash:ppttar4f8yf0xa592s4z4pj22cq03zn82sqt8glpum/u,
    );
    assert.match(
      await page.locator("#wallet-import-text").textContent(),
      /Bitcoin Cash Node has no descriptor wallet/u,
    );
  }

  async #messages() {
    const page = this.#page;
    await page.locator('[data-mode="verify"]').click();
    for (const [chain, address, message, signature, network = "mainnet"] of [
      [
        "dogecoin",
        "DFpN6QqFfUm3gKNaxN6tNcab1FArL9cZLE",
        "vires is numeris",
        "H6k+dZwJ8oOei3PCSpdj603fDvhlhQ+sqaFNIDvo/bI+Xh6zyIKGzZpyud6YhZ1a5mcrwMVtTWL+VXq/hC5Zj7s=",
      ],
      // Litecoin Core's rpc_signmessage.py vector, on testnet as published.
      [
        "litecoin",
        "mpLQjfK79b7CCV4VMJWEWAj5Mpx8Up5zxB",
        "This is just a test message",
        "IGve8AOjIcu+a/nYW1PABSfmp2oQlEqLIOwPgNW5/Y5teggr8S0vy4SMdjL2Viv3iuBZjJbhvyBo0tv5m3H63b8=",
        "testnet",
      ],
    ]) {
      await page.locator("#verify-chain").selectOption(chain);
      await page.locator("#verify-network").selectOption(network);
      await page.locator("#verify-address").fill(address);
      await page.locator("#verify-message").fill(message);
      await page.locator("#verify-signature").fill(signature);
      await page.locator("#verify-message-button").click();
      await waitText(page, "#verify-validity", /^VALID/u);
    }
  }

  /**
   * BIP38 keys of Litecoin and Bitcoin Cash, from test/oracles/bip38_oracle.py: each decrypts with
   * its coin's own address, Bitcoin Cash's in CashAddr beside its legacy form.
   */
  async #bip38() {
    const page = this.#page;
    await page.locator('[data-mode="bip38"]').click();
    // BIP38 keys opens on Encrypt; Decrypt is the second sub-tab.
    await page.locator('[data-bip38-tab][aria-controls="bip38-decrypt-panel"]').click();
    for (const [chain, key, addresses] of [
      [
        "litecoin",
        "6PYNABbD98Y6wdjhrTXdVraZhhUAMuGPapUwzZvBxg6YatKHs4F5b15qfZ",
        ["LbzLsABkLk5MJ7zq98rrhaaToyPEHUJaj1"],
      ],
      [
        "bitcoin-cash",
        "6PYLtMnXvfG3oJde97zRyLYFZCYizPU5T3LwgdYJz1fRhh16bU7u6PPmY7",
        [
          "bitcoincash:qzm7wt4hmgqcccs7x9ppx2zgjtpg435dzvjhl7zzgd",
          "1HmPbwsvG5qJ3KJfxzsZRZWhbm1xBMuS8B",
        ],
      ],
    ]) {
      await page.locator("#bip38-chain").selectOption(chain);
      await page.locator("#bip38-network").selectOption("mainnet");
      await page.locator("#bip38-encrypted-key").fill(key);
      await page.locator("#bip38-password").fill("Satoshi");
      await page.locator("#decrypt-bip38").click();
      await waitText(page, "#bip38-result-list", /Recovered key #1/u);
      const text = await page.locator("#bip38-result-list").innerText();
      for (const address of addresses) assert.match(text, new RegExp(address, "u"), chain);
      assert.equal(text.includes("Legacy address"), chain === "bitcoin-cash", chain);
      await page.locator("#clear-bip38").click();
    }
  }

  /** The Script tab's text of `input` on `chain`, as a scriptPubKey. */
  async #decoded(chain, input) {
    const page = this.#page;
    await page.locator('[data-mode="script"]').click();
    await page.locator("#script-chain").selectOption(chain);
    await page.locator("#script-network").selectOption("mainnet");
    if ((await page.locator("#script-role").count()) > 0)
      await page.locator("#script-role").selectOption("script-pubkey");
    await page.locator("#script-input").fill(input);
    await page.locator("#decode-script").click();
    await page.locator("#script-results").waitFor({ state: "visible" });
    return page.locator("#script-results").innerText();
  }

  /** Each coin's opcode names, output classes and the Dash shared collateral template. */
  async #scriptNames(coins) {
    const named = {
      dash: [
        ["ba", "OP_CHECKDATASIG"],
        ["7f", "OP_SPLIT"],
        ["6d", "OP_2DROP"],
      ],
      "bitcoin-cash": [
        ["c0", "OP_INPUTINDEX"],
        ["65", "OP_BEGIN"],
        ["ba", "OP_CHECKDATASIG"],
      ],
      dogecoin: [
        ["ba", "OP_UNKNOWN_0xba"],
        ["7b", "OP_ROT"],
      ],
      bitcoin: [
        ["ba", "OP_CHECKSIGADD"],
        ["ff", "OP_INVALIDOPCODE"],
        ["ab", "OP_CODESEPARATOR"],
      ],
    };
    for (const chain of coins)
      for (const [hex, name] of named[chain] ?? []) {
        const text = await this.#decoded(chain, hex);
        assert.match(text, new RegExp(`\\b${name}\\b`, "u"), `${chain} ${hex}`);
        assert.doesNotMatch(text, /not interpreted/u, `${chain} ${hex}`);
      }
    for (const chain of coins) {
      assert.match(await this.#decoded(chain, `21${KEY_A}ac`), /P2PK · 35 bytes/u, chain);
      assert.match(
        await this.#decoded(chain, `5121${KEY_A}21${KEY_B}52ae`),
        /Bare multisig 1-of-2/u,
        chain,
      );
    }
    const collateral = await this.#decoded("dash", "04445348437551");
    assert.match(collateral, /Shared masternode collateral \(DSHC\)/u);
  }

  /** The descriptor's checksummed form keeps sh(), and older(1) is one block. */
  async #descriptorForms() {
    const nested = await this.#decoded("bitcoin", `sh(wpkh(${KEY_A}))`);
    assert.match(
      nested,
      new RegExp(`Checksummed descriptor\\s+sh\\(wpkh\\(${KEY_A}\\)\\)#0aua3a8r`, "u"),
    );
    assert.match(
      nested,
      new RegExp(`Descriptor of this output\\s+sh\\(wpkh\\(${KEY_A}\\)\\)#0aua3a8r`, "u"),
    );
    const locked = await this.#decoded("bitcoin", `wsh(and_v(v:pk(${KEY_A}),older(1)))`);
    assert.doesNotMatch(locked, /NaN/u);
    assert.match(locked, /relative timelock 1 = 1 blocks/u);
  }

  /** A PSBT v2 names each input's previous output in display byte order. */
  async #psbtV2() {
    const text = await this.#inspect("bitcoin", PSBT_V2);
    assert.match(text, /Unsigned transaction \(PSBT v2\)/u);
    assert.match(text, /c326fb0262ffc35324928b4a9249d150fc7b057df9f3592d44152c50a08a793d/u);
    assert.match(text, /c85f81844094f9f0eec1e41f8d63e0a99e9f73dc725d7319871c9c4121d90a0b:0/u);
    const maps = this.#page.locator("details.psbt-advanced-details");
    await maps.evaluate((details) => (details.open = true));
    assert.match(await maps.innerText(), /Unix time 1657048460/u);
  }

  /** More than four inputs fold each input's blocks; none failed here, so none is open. */
  async #foldedInputs() {
    await this.#inspect("bitcoin", FIVE_INPUT_PSBT);
    const folded = this.#page.locator("#psbt-results details.folded-result-card");
    assert.equal(await folded.count(), 10, "five check blocks and five signing blocks");
    assert.deepEqual(
      await folded.evaluateAll((items) => items.filter((item) => item.open).length),
      0,
    );
    await this.#inspect("bitcoin", PSBT_V2);
    assert.equal(await folded.count(), 0, "one input folds nothing");
  }

  /** A Dash transaction's type is named. */
  async #dashType() {
    const text = await this.#inspect("dash", DASH_PSBT);
    assert.match(text, /Dash transaction type\s+0 · Classic transaction/u);
  }

  /** Help text that one coin declares shows only while that coin is selected. */
  async #coinHelp(coins) {
    const page = this.#page;
    await page.locator('[data-mode="wallet"]').click();
    for (const chain of coins) {
      await page.locator("#wallet-chain").selectOption(chain);
      const shown = await page
        .locator('#wallet-panel [data-coins="dash"]')
        .evaluateAll((items) => items.map((item) => !item.hidden));
      assert.ok(shown.length > 0, "the wallet keys help has Dash text");
      assert.ok(
        shown.every((visible) => visible === (chain === "dash")),
        `Dash text for ${chain}`,
      );
    }
  }

  /** Each panel's per-coin help and address example follow its coin menu. */
  async #perCoinToolHelp() {
    const page = this.#page;
    const shownCoins = (selector) =>
      page
        .locator(selector)
        .evaluateAll((items) =>
          items.filter((item) => !item.hidden).map((item) => item.dataset.coins),
        );
    await page.locator('[data-mode="verify"]').click();
    await page.locator("#verify-chain").selectOption("litecoin");
    assert.equal(
      await page.locator("#verify-address").getAttribute("placeholder"),
      "Litecoin address",
    );
    assert.deepEqual(
      await shownCoins('#verify-panel [data-help="inspector-verify-inputs"] [data-coins]'),
      ["litecoin"],
    );
    await page.locator('[data-mode="script"]').click();
    await page.locator("#script-chain").selectOption("dogecoin");
    assert.deepEqual(
      await shownCoins('#script-panel [data-help="inspector-script-role"] [data-coins]'),
      ["dogecoin"],
    );
    await page.locator('[data-mode="builder"]').click();
    await page.locator("#builder-chain").selectOption("dash");
    assert.deepEqual(
      await shownCoins('#builder-panel [data-help="inspector-output-wrapper"] [data-coins]'),
      ["dash"],
    );
  }

  /** Custom Miniscript selects Bitcoin itself, and the builder's Dash text follows that choice. */
  async #customMiniscriptCoin() {
    const page = this.#page;
    await page.locator('[data-mode="builder"]').click();
    await page.locator("#builder-chain").selectOption("dash");
    const dashText = page.locator('#builder-panel [data-coins="dash"]');
    assert.ok((await dashText.count()) > 0, "the builder help has Dash text");
    await page.locator("#policy-mode").selectOption("custom-miniscript");
    assert.equal(await page.locator("#builder-chain").evaluate((field) => field.value), "bitcoin");
    const shown = await dashText.evaluateAll((items) => items.filter((item) => !item.hidden));
    assert.equal(shown.length, 0, "Dash text under a Custom Miniscript policy for Bitcoin");
    await page.locator("#policy-mode").selectOption("locked-multisig");
  }

  /** Litecoin imports a policy with importmulti; a decaying P2WSH policy repeats no key. */
  async #importAndPresets() {
    const page = this.#page;
    await page.locator('[data-mode="wallet"]').click();
    await page.locator("#wallet-chain").selectOption("litecoin");
    await page.locator("#wallet-network").selectOption("mainnet");
    await page.locator("#wallet-keys").fill(BIP67_KEYS.join("\n"));
    await page.locator("#build-wallet").click();
    await page.locator("#wallet-results").waitFor({ state: "visible" });
    const imported = await page.locator("#wallet-import-text").textContent();
    assert.match(imported, /^litecoin-cli importmulti '/u);
    assert.doesNotMatch(imported, /importdescriptors|descriptors=true/u);
    await page.locator('[data-mode="builder"]').click();
    await page.locator("#builder-chain").selectOption("bitcoin");
    await page.locator("#builder-network").selectOption("mainnet");
    await page.locator("#builder-wrapper").selectOption("p2wsh");
    await page.locator("#policy-mode").selectOption("decaying-multisig");
    await page.locator("#lock-kind").selectOption("relative-blocks");
    await page.locator("#lock-value").fill("144");
    await page.locator("#required-signatures").fill("3");
    await page.locator("#recovery-required").fill("2");
    await page.locator("#builder-key-order").selectOption("bip67");
    await page.locator("#public-keys").fill([KEY_A, KEY_B, KEY_C].join("\n"));
    await page.locator("#build-policy").click();
    await waitText(
      page,
      "#policy-address",
      /^bc1qzwp3hgk9j0rl0mdwk229a3a0f369ytnuguuvt06x6qg27wxz08nq9ar46n$/u,
    );
  }

  /** Every tab of the Multi-Chain page, or the Dash Community page's one coin; returns its check. */
  async run(profileId) {
    const page = this.#page;
    // Every workflow opens only after the startup self-test, which runs each coin's known answers.
    await waitText(page, "#psbt-self-test-status", /^Self-test (?:passed|failed)$/u);
    assert.equal(
      await page.locator("#psbt-self-test-status").textContent(),
      "Self-test passed",
      await page.locator("#psbt-self-test-details").textContent(),
    );
    if (profileId !== "multi-chain") {
      for (const select of ["#psbt-chain", "#verify-chain", "#wallet-chain", "#bip38-chain"])
        assert.deepEqual((await options(page, select)).values, ["dash"], select);
      assert.equal(await page.locator("#psbt-build-coins").textContent(), "Dash");
      await this.#scriptNames(["dash"]);
      await this.#coinHelp(["dash"]);
      await this.#dashType();
      return "The Dash Community Inspector offers and names Dash alone, with Dash's own opcodes, templates and help";
    }
    assert.deepEqual((await options(page, "#psbt-chain")).values, COINS);
    assert.deepEqual((await options(page, "#bip38-chain")).values, COINS);
    assert.equal(
      await page.locator("#psbt-build-coins").textContent(),
      "Bitcoin, Bitcoin Cash, Dash, Dogecoin, Litecoin",
    );
    await this.#psbts();
    await this.#scripts();
    await this.#builder();
    await this.#wallet();
    await this.#messages();
    await this.#scriptNames(COINS);
    await this.#descriptorForms();
    await this.#psbtV2();
    await this.#foldedInputs();
    await this.#dashType();
    await this.#coinHelp(["bitcoin", "bitcoin-cash", "dash", "litecoin"]);
    await this.#customMiniscriptCoin();
    await this.#perCoinToolHelp();
    await this.#importAndPresets();
    await this.#bip38();
    return "Litecoin, Bitcoin Cash and Dogecoin PSBTs, scripts, policies, wallets, messages and BIP38 keys decode with their own addresses, units and rules";
  }
}
