import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Public fixtures only. The BIP67 two-key vector (apps/psbt-inspector/src/self-test-checks.ts) and
// 3G, a public secp256k1 generator multiple, as the corrected cosigner key.
const BIP67_KEYS = [
  "02ff12471208c14bd580709cb2358d98975247d8765f92bc25eab3b2763ed605f8",
  "02fe6f0a5a297eb38c391581c4413e084773ea23954d93f7753db7dc0adc188b2f",
];
const CORRECTED_KEY = "02f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9";
// A v0 PSBT: one zero-outpoint input and one zero-value P2PKH output to HASH160(G). Its Dash
// addresses were reproduced with Python Base58Check (inspector-network-lifecycle.mjs).
const P2PKH_PSBT =
  // Magic, then the 85-byte (0x55) unsigned transaction as global key 0x00.
  "70736274ff010055" +
  // Version 2, one input: zero outpoint, empty scriptSig, final sequence.
  "0200000001" +
  "0".repeat(72) +
  "00ffffffff" +
  // One output: zero value, the 25-byte P2PKH script; locktime 0.
  "01000000000000000019" +
  "76a914751e76e8199196d454941c45d1b3a323f1433bd688ac" +
  "00000000" +
  // Global separator, one empty input map, one empty output map.
  "000000";
const DASH_MAINNET = "XmN7PQYWKn5MJFna5fRYgP6mxT2F7xpekE";
const DASH_TESTNET = "yWziQMcwmKjRdzi7eWjwiQX8EjWcd6dSg6";
// The register's witness-only PSBT: src/self-test-vectors-dash.ts DASH_UNSIGNED_TRANSACTION with
// a witness UTXO of 1 atomic unit to OP_TRUE and no previous transaction.
const WITNESS_ONLY_PSBT =
  "70736274ff01003d0200000001" +
  "0".repeat(64) +
  "0000000000ffffffff010000000000000000015100000000" +
  "0001010a010000000000000001510000";
// SHA-256(SHA-256(UTF-8 phrase)): each phrase is not 32 bytes long, so the page normalizes it with
// SHA-256 first. Independently computed with Python hashlib.
const FIRST_PHRASE = [
  "first phrase",
  "2b08976055b49aec5565ef0f3162aa39ed598a161e6e3b77307b95d3d5ab0781",
];
const SECOND_PHRASE = [
  "second phrase",
  "4b7ae1aac6ee2b9d0eecfea282fc439afcb20e5aba258156b7c7e70261a82a96",
];
// BIP32 test vectors 1 m/0h and 2 m/0 (apps/psbt-inspector/tests/independent-audit/
// official-vectors.json), with fingerprint-only origins as BIP380 allows.
const RANGED_KEYS = [
  "[d34db33f]xpub68Gmy5EdvgibQVfPdqkBBCHxA5htiqg55crXYuXoQRKfDBFA1WEjWgP6LHhwBZeNK1VTsfTFUHCdrfp1bgwQ9xv5ski8PX9rL2dZXvgGDnw",
  "[0badc0de]xpub69H7F5d8KSRgmmdJg2KhpAK8SR3DjMwAdkxj3ZuxV27CprR9LgpeyGmXUbC6wb7ERfvrnKZjXoUmmDznezpbZb7ap6r1D3tgFxHmwMkQTPH",
];
// Every input the policy Build button reads (policy-builder-feature.ts); the custom Miniscript
// fields exist only in the Multi-Chain edition.
const POLICY_INPUTS = [
  "builder-chain",
  "builder-network",
  "builder-wrapper",
  "builder-key-order",
  "policy-mode",
  "required-signatures",
  "public-keys",
  "lock-kind",
  "lock-value",
  "time-unit",
  "recovery-public-key",
  "recovery-required",
  "second-lock-kind",
  "second-lock-value",
  "second-time-unit",
  "emergency-public-keys",
  "emergency-required",
  "htlc-hash-kind",
  "htlc-hash-digest",
  "staged-multipath-choice",
  "staged-wildcard-index",
  "custom-miniscript-context",
  "custom-miniscript",
];
const COPY_FAILED = "Clipboard access failed.";

/**
 * Inspector results belong to the inputs on display: edits retire them, Copy copies what is shown,
 * and exports name what they are. Runs in both editions, guarded by the modes and chains offered.
 */
export class InspectorResultLifecycleCase {
  #page;
  #downloads = [];

  constructor(page) {
    this.#page = page;
    page.on("download", (download) => this.#downloads.push(download));
  }

  async run() {
    await this.#recordClipboard();
    return {
      psbt: await this.#psbtDecoder(),
      script: await this.#scriptCopies(),
      builder: await this.#policyBuilder(),
      preimage: await this.#preimage(),
      wallet: await this.#wallet(),
      print: await this.#printPalette(),
    };
  }

  /** A recording clipboard that can refuse, so no real clipboard is touched. */
  async #recordClipboard() {
    await this.#page.evaluate(() => {
      const clipboard = { writes: [], refuse: false };
      window.__inspectorClipboard = clipboard;
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text) => {
            if (clipboard.refuse) throw new DOMException("Refused", "NotAllowedError");
            clipboard.writes.push(text);
          },
        },
      });
    });
  }

  /** The one clipboard write of a click; a hidden control is clicked by script. */
  async #copied(selector, { hidden = false } = {}) {
    const page = this.#page;
    await page.evaluate(() => {
      window.__inspectorClipboard.writes.length = 0;
    });
    if (hidden) await page.evaluate((target) => document.querySelector(target).click(), selector);
    else await page.locator(selector).click();
    await page.waitForFunction(() => window.__inspectorClipboard.writes.length === 1);
    return page.evaluate(() => window.__inspectorClipboard.writes[0]);
  }

  async #offers(mode) {
    return this.#page.locator(`[data-mode="${mode}"]`).isVisible();
  }

  async #hasOption(select, value) {
    return (await this.#page.locator(`#${select} option[value="${value}"]`).count()) > 0;
  }

  async #inspect(psbt) {
    const page = this.#page;
    await page.locator("#psbt-input").fill(psbt);
    await page.locator("#inspect-button").click();
    await page.locator("#psbt-results").waitFor({ state: "visible" });
    assert.equal(await page.locator("#psbt-error").isVisible(), false);
    return page.locator("#transaction-details").innerText();
  }

  async #assertPsbtRetired() {
    const page = this.#page;
    assert.equal(await page.locator("#psbt-results").isVisible(), false);
    assert.equal(await page.locator("#transaction-details").textContent(), "");
    assert.equal(await page.locator("#map-details").textContent(), "");
  }

  /** R62 L-1, AUD-034-UI006 and, where Bitcoin is offered, AUD-034-UI003. */
  async #psbtDecoder() {
    const page = this.#page;
    if (!(await this.#offers("inspector"))) return { offered: false };
    await page.locator('[data-mode="inspector"]').click();
    const hasBitcoin = await this.#hasOption("psbt-chain", "bitcoin");
    if (hasBitcoin) await page.locator("#psbt-chain").selectOption("dash");
    await page.locator("#psbt-network").selectOption("mainnet");
    assert.ok((await this.#inspect(P2PKH_PSBT)).includes(DASH_MAINNET));
    await page.locator("#psbt-network").selectOption("testnet");
    await this.#assertPsbtRetired();
    const testnet = await this.#inspect(P2PKH_PSBT);
    assert.ok(testnet.includes(DASH_TESTNET));
    assert.equal(testnet.includes(DASH_MAINNET), false);
    await this.#nestedMapMarkers();
    await page.locator("#psbt-input").fill(`${P2PKH_PSBT}00`);
    await this.#assertPsbtRetired();
    if (!hasBitcoin) return { offered: true, witnessOnlyCard: false };
    await this.#inspect(P2PKH_PSBT);
    await page.locator("#psbt-chain").selectOption("bitcoin");
    await this.#assertPsbtRetired();
    await page.locator("#psbt-network").selectOption("mainnet");
    const details = await this.#inspect(WITNESS_ONLY_PSBT);
    // The matrix row, whose status the style may set in capitals.
    assert.match(details, /UTXO binding\s+Not verified\s+A witness UTXO was supplied/iu);
    const card = await page.locator(".referenced-output-card").innerText();
    assert.match(
      card,
      /UTXO binding\s+Not verified · A witness UTXO was supplied, but this offline file cannot prove it matches the referenced blockchain output\./u,
    );
    assert.equal(card.includes("Matches current input prevout"), false);
    return { offered: true, witnessOnlyCard: true };
  }

  /** Only an open details's own summary shows "−"; a closed one inside it shows "+". */
  async #nestedMapMarkers() {
    const page = this.#page;
    const marker = (summary) =>
      summary.evaluate((element) => getComputedStyle(element, "::before").content);
    const outer = page.locator(".psbt-advanced-details");
    await outer.locator(":scope > summary").click();
    assert.equal(await outer.evaluate((element) => element.open), true);
    const maps = page.locator("#map-details details");
    const global = maps.first();
    const input = maps.nth(1);
    assert.equal(await global.evaluate((element) => element.open), true);
    assert.equal(await marker(outer.locator(":scope > summary")), '"−"');
    assert.equal(await marker(global.locator(":scope > summary")), '"−"');
    await global.locator(":scope > summary").click();
    assert.equal(await global.evaluate((element) => element.open), false);
    assert.equal(await marker(global.locator(":scope > summary")), '"+"');
    assert.equal(await marker(input.locator(":scope > summary")), '"−"');
    assert.equal(await marker(outer.locator(":scope > summary")), '"−"');
  }

  /** AUD-034-UI002: the Script panel's Copy buttons copy their fields; a refusal is reported. */
  async #scriptCopies() {
    const page = this.#page;
    if (!(await this.#offers("script"))) return { offered: false };
    await page.locator('[data-mode="script"]').click();
    await page.locator("#script-input").fill("51");
    await page.locator("#decode-script").click();
    await page.locator("#script-results").waitFor({ state: "visible" });
    for (const id of ["script-policy", "script-asm"]) {
      const shown = await page.locator(`#${id}`).textContent();
      assert.ok(shown.length > 0, id);
      assert.equal(await this.#copied(`[data-copy="${id}"]`), shown, id);
    }
    await page.evaluate(() => {
      window.__inspectorClipboard.refuse = true;
    });
    await page.locator('[data-copy="script-asm"]').click();
    await page.locator("#script-error").waitFor({ state: "visible" });
    assert.equal(await page.locator("#script-error").textContent(), COPY_FAILED);
    assert.equal(await page.locator("#script-results").isVisible(), true);
    await page.evaluate(() => {
      window.__inspectorClipboard.refuse = false;
    });
    return { offered: true };
  }

  async #build() {
    const page = this.#page;
    await page.locator("#build-policy").click();
    await page.locator("#policy-results").waitFor({ state: "visible" });
    assert.equal(await page.locator("#builder-error").isVisible(), false);
    return page.locator("#policy-address").textContent();
  }

  async #assertPolicyRetired(label) {
    const page = this.#page;
    assert.equal(await page.locator("#policy-results").isVisible(), false, label);
    assert.equal(await page.locator("#policy-address").textContent(), "", label);
    assert.equal(await page.locator("#policy-descriptor").textContent(), "", label);
    // A Copy that still received a click finds the field empty and refuses: the clipboard keeps
    // what it held, and the error line says so (AUD-041-UI010).
    await page.evaluate(() => {
      window.__inspectorClipboard.writes.length = 0;
      document.querySelector('[data-copy="policy-address"]').click();
    });
    await page.locator("#builder-error", { hasText: "There is nothing to copy." }).waitFor();
    assert.equal(await page.evaluate(() => window.__inspectorClipboard.writes.length), 0, label);
  }

  async #fillPolicy(chain, network, lock) {
    const page = this.#page;
    if (await this.#hasOption("builder-chain", "bitcoin"))
      await page.locator("#builder-chain").selectOption(chain);
    await page.locator("#builder-network").selectOption(network);
    if (chain === "bitcoin") await page.locator("#builder-wrapper").selectOption("p2wsh");
    await page.locator("#policy-mode").selectOption("locked-multisig");
    await page.locator("#builder-key-order").selectOption("bip67");
    await page.locator("#public-keys").fill(BIP67_KEYS.join("\n"));
    await page.locator("#required-signatures").fill("2");
    await page.locator("#lock-kind").selectOption(lock === null ? "none" : "relative-blocks");
    if (lock !== null) await page.locator("#lock-value").fill(lock);
  }

  /** R62 M-1 and L-2, AUD-034-UI005, and the builder's own Copy. */
  async #policyBuilder() {
    const page = this.#page;
    if (!(await this.#offers("builder"))) return { offered: false };
    await page.locator('[data-mode="builder"]').click();
    const hasBitcoin = await this.#hasOption("builder-chain", "bitcoin");
    let edited = 0;
    if (hasBitcoin) {
      await this.#fillPolicy("bitcoin", "mainnet", null);
      const mainnet = await this.#build();
      assert.match(mainnet, /^bc1q/u);
      assert.equal(await this.#copied('[data-copy="policy-address"]'), mainnet);
      // The review's case: a corrected cosigner key and another network, without Build.
      await page.locator("#public-keys").fill(`${BIP67_KEYS[0]}\n${CORRECTED_KEY}`);
      await this.#assertPolicyRetired("corrected key");
      await page.locator("#builder-network").selectOption("testnet");
      const corrected = await this.#build();
      assert.match(corrected, /^tb1q/u);
      edited = await this.#everyInputRetires();
    }
    await this.#fillPolicy("dash", "testnet", "144");
    const locked = await this.#build();
    // AUD-034-UI005: the raw() output keeps its RPC JSON, named by its method.
    assert.equal(await page.locator("#dash-gui-row").isVisible(), false);
    assert.equal(await page.locator("#dash-rpc-row").isVisible(), true);
    assert.equal(await page.locator("#dash-rpc-method").textContent(), "importmulti");
    // R62 L-2: the testnet command names its network.
    assert.match(
      await page.locator("#dash-import-command").textContent(),
      /^dash-cli -testnet importmulti /u,
    );
    const saved = await this.#savedJson();
    assert.equal(saved.method, "importmulti");
    assert.equal(saved.params[0][0].scriptPubKey.address, locked);
    if (!hasBitcoin) edited = await this.#everyInputRetires();
    await page.locator("#lock-value").fill("145");
    await this.#assertPolicyRetired("lock value");
    const downloads = this.#downloads.length;
    await page.evaluate(() => document.querySelector("#download-dash-json").click());
    await page.waitForTimeout(300);
    assert.equal(this.#downloads.length, downloads, "a retired result saves nothing");
    await this.#fillPolicy("dash", "mainnet", null);
    await this.#build();
    assert.equal(await page.locator("#dash-gui-row").isVisible(), true);
    assert.equal(await page.locator("#dash-rpc-method").textContent(), "importdescriptors");
    assert.match(
      await page.locator("#dash-import-command").textContent(),
      /^dash-cli importmulti /u,
    );
    assert.equal((await this.#savedJson()).method, "importdescriptors");
    return { offered: true, bitcoin: hasBitcoin, editedInputs: edited };
  }

  /** Every Build input retires a shown result when it reports an edit. */
  async #everyInputRetires() {
    const page = this.#page;
    let edited = 0;
    for (const id of POLICY_INPUTS) {
      const control = page.locator(`#${id}`);
      // A disabled control (the Dash wrapper) cannot be edited.
      if ((await control.count()) === 0 || (await control.isDisabled())) continue;
      await this.#build();
      const tag = await control.evaluate((element) => element.tagName);
      await control.dispatchEvent(tag === "SELECT" ? "change" : "input");
      await this.#assertPolicyRetired(id);
      edited += 1;
    }
    return edited;
  }

  async #savedJson() {
    const page = this.#page;
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#download-dash-json").click(),
    ]);
    assert.equal(download.suggestedFilename(), "dash-core-import.json");
    return JSON.parse(readFileSync(await download.path(), "utf8"));
  }

  /** R62 M-2: commitments and Use in HTLC follow the phrase now in the field. */
  async #preimage() {
    const page = this.#page;
    if (!(await this.#offers("builder"))) return { offered: false };
    await page.locator('[data-mode="builder"]').click();
    await page.locator(".preimage-calculator > summary").click();
    const [firstPhrase, firstDigest] = FIRST_PHRASE;
    const [secondPhrase, secondDigest] = SECOND_PHRASE;
    await page.locator("#preimage-phrase").fill(firstPhrase);
    await page.locator("#calculate-preimage").click();
    assert.equal(await page.locator("#preimage-sha256").textContent(), firstDigest);
    assert.equal(await page.locator("#use-preimage-builder").isVisible(), true);
    await this.#preimageMasking(firstPhrase);
    await page.locator("#preimage-phrase").fill(secondPhrase);
    assert.equal(await page.locator("#preimage-results").isVisible(), false);
    assert.equal(await page.locator("#use-preimage-builder").isVisible(), false);
    assert.equal(await page.locator("#preimage-sha256").textContent(), "");
    await page.locator("#calculate-preimage").click();
    assert.equal(await page.locator("#preimage-sha256").textContent(), secondDigest);
    await page.locator("#use-preimage-builder").click();
    assert.equal(
      await page.locator("#htlc-hash-digest").evaluate((field) => field.value),
      secondDigest,
    );
    assert.equal(await page.locator("#policy-mode").evaluate((field) => field.value), "htlc");
    assert.equal(await page.locator("#policy-results").isVisible(), false);
    await page.locator("#clear-preimage").click();
    return { offered: true };
  }

  /**
   * R63 L-5 and AUD-035-SEC002: the UTF-8 bytes spell the phrase out and the preimage is the HTLC
   * secret, so while the phrase is masked both are blurred, say "Hidden" and cannot be copied, and
   * they follow Show, Hide and Clear; commitments are public.
   */
  async #preimageMasking(phrase) {
    const page = this.#page;
    const hex = Buffer.from(phrase, "utf8").toString("hex");
    const raw = page.locator("#preimage-raw");
    const copy = page.locator("#copy-preimage-normalized");
    assert.equal(await raw.textContent(), "Hidden");
    assert.equal(await page.locator("#preimage-normalized").textContent(), "Hidden");
    assert.equal(await copy.isEnabled(), false);
    const blurred = async () =>
      page.evaluate(() =>
        ["preimage-raw", "preimage-normalized", "preimage-sha256"].map((id) => {
          const style = getComputedStyle(document.getElementById(id));
          return `${style.filter} ${style.userSelect}`;
        }),
      );
    // The blur fades over 0.16 s, which a busy browser draws late: wait for the final style, up to
    // 40 samples 50 ms apart, then compare once more so that a miss names the state.
    const settles = async (expected, label) => {
      for (let sample = 0; sample < 40; sample += 1) {
        if (JSON.stringify(await blurred()) === JSON.stringify(expected)) return;
        await page.waitForTimeout(50);
      }
      assert.deepEqual(await blurred(), expected, label);
    };
    const masked = ["blur(7px) none", "blur(7px) none", "none auto"];
    assert.deepEqual(await blurred(), masked, "masked phrase");
    await page.locator("#toggle-preimage-visibility").click();
    await settles(["none text", "none text", "none auto"], "shown phrase");
    assert.equal(await raw.textContent(), `12 bytes · ${hex}`);
    assert.equal(await copy.isEnabled(), true);
    await page.locator("#toggle-preimage-visibility").click();
    await settles(masked, "hidden again");
    assert.equal(await raw.textContent(), "Hidden");
    assert.equal(await copy.isEnabled(), false);
    await page.locator("#toggle-preimage-visibility").click();
    await page.locator("#clear-preimage").click();
    await page.locator("#preimage-phrase").fill(phrase);
    await page.locator("#calculate-preimage").click();
    await settles(masked, "Clear masks the phrase again");
  }

  async #buildWallet(keys) {
    const page = this.#page;
    await page.locator("#wallet-keys").fill(keys.join("\n"));
    await page.locator("#build-wallet").click();
    await page.locator("#wallet-results").waitFor({ state: "visible" });
    assert.equal(await page.locator("#wallet-error").isVisible(), false);
  }

  async #selected() {
    return this.#page.locator("#wallet-selected-count").textContent();
  }

  /** AUD-034-UI004, AUD-034-UI002, R62 L-4, L-5 and L-3. */
  async #wallet() {
    const page = this.#page;
    if (!(await this.#offers("wallet"))) return { offered: false };
    await page.locator('[data-mode="wallet"]').click();
    await page.locator("#wallet-network").selectOption("mainnet");
    await page.locator("#wallet-required").fill("2");
    await this.#buildWallet(BIP67_KEYS);
    await page.locator("#wallet-select-none").click();
    assert.equal(await this.#selected(), "0 selected");
    assert.equal(await page.locator("#wallet-select-invert").isEnabled(), true);
    assert.equal(await page.locator("#wallet-copy-selected").isEnabled(), false);
    await page.locator("#wallet-select-invert").click();
    assert.equal(await this.#selected(), "1 selected");
    await page.locator("#wallet-select-invert").click();
    assert.equal(await this.#selected(), "0 selected");
    await page.locator("#wallet-mode-advanced").click();
    for (const id of ["wallet-import-text", "wallet-import-json", "wallet-derivation-details"]) {
      const shown = await page.locator(`#${id}`).textContent();
      assert.ok(shown.length > 0, id);
      assert.equal(await this.#copied(`[data-copy="${id}"]`), shown, id);
    }
    await page.locator("#wallet-keys").fill("");
    await page.locator("#wallet-results").waitFor({ state: "hidden" });
    await page.locator("#wallet-start-index").fill("0");
    await page.locator("#wallet-end-index").fill("1");
    await page.locator("#wallet-receive-branch").check();
    await page.locator("#wallet-change-branch").check();
    await this.#buildWallet(RANGED_KEYS);
    assert.match(await page.locator("#wallet-derivation-details").textContent(), /d34db33f/u);
    await page.locator("#wallet-mode-basic").click();
    await page.locator("#wallet-receive-tab").click();
    const receive = await this.#copied("#wallet-copy-all-displayed");
    assert.match(receive, /receive \/0\/0[\s\S]*receive \/0\/1/u);
    assert.equal(receive.includes("change"), false);
    assert.match(
      await this.#copied("#wallet-copy-selected"),
      /receive \/0\/1[\s\S]*change \/1\/1/u,
    );
    // AUD-035-UI001: the arrows, Home and End move between the branch tabs, and the address rows
    // are the panel of the tab shown.
    await page.locator("#wallet-receive-tab").focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.locator("#wallet-change-tab").getAttribute("aria-selected"), "true");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "wallet-change-tab");
    await page.keyboard.press("Home");
    assert.equal(await page.locator("#wallet-receive-tab").getAttribute("aria-selected"), "true");
    await page.keyboard.press("End");
    assert.deepEqual(
      await page.evaluate(() =>
        ["wallet-receive-tab", "wallet-change-tab"].map((id) => {
          const tab = document.getElementById(id);
          return [tab.tabIndex, tab.getAttribute("aria-controls")];
        }),
      ),
      [
        [-1, "wallet-address-rows"],
        [0, "wallet-address-rows"],
      ],
    );
    assert.equal(
      await page.locator("#wallet-address-rows").getAttribute("aria-labelledby"),
      "wallet-change-tab",
    );
    const change = await this.#copied("#wallet-copy-all-displayed");
    assert.match(change, /change \/1\/0[\s\S]*change \/1\/1/u);
    assert.equal(change.includes("receive"), false);
    await page.locator("#wallet-select-none").click();
    await page.locator("#wallet-select-invert").click();
    assert.equal(await this.#selected(), "4 selected");
    assert.equal(
      (await this.#copied("#wallet-copy-all-displayed")).includes("receive"),
      false,
      "the change tab is still the one displayed",
    );
    const refused = await this.#walletCopyRefusals();
    return { offered: true, refusedCopies: refused };
  }

  /** R63 L-4: every bulk and per-row Copy reports a refused clipboard and keeps the wallet. */
  async #walletCopyRefusals() {
    const page = this.#page;
    const rowCopy = "#wallet-address-rows .wallet-inline-actions button >> nth=0";
    assert.equal(
      await this.#copied(rowCopy),
      await page.locator("#wallet-address-rows .wallet-inline-value").first().textContent(),
    );
    const copies = [
      "#wallet-copy-addresses",
      "#wallet-copy-public-keys",
      "#wallet-copy-selected",
      "#wallet-copy-all-displayed",
      rowCopy,
    ];
    const pageErrors = [];
    const recordError = (error) => pageErrors.push(String(error));
    page.on("pageerror", recordError);
    await page.evaluate(() => {
      window.__inspectorClipboard.refuse = true;
    });
    try {
      for (const copy of copies) {
        await page.evaluate(() => {
          document.getElementById("wallet-error").hidden = true;
        });
        await page.locator(copy).click();
        await page.locator("#wallet-error").waitFor({ state: "visible" });
        assert.equal(await page.locator("#wallet-error").textContent(), COPY_FAILED, copy);
        assert.equal(await page.locator("#wallet-results").isVisible(), true, copy);
      }
      // An unhandled rejection would arrive as a page error.
      await page.waitForTimeout(100);
      assert.deepEqual(pageErrors, []);
    } finally {
      page.off("pageerror", recordError);
      await page.evaluate(() => {
        window.__inspectorClipboard.refuse = false;
      });
    }
    return copies.length;
  }

  /** Reads the page under print media, after the body's 0.18 s colour transition. */
  async #printed(read) {
    const page = this.#page;
    await page.emulateMedia({ media: "print" });
    try {
      await page.waitForTimeout(300);
      return await read();
    } finally {
      await page.emulateMedia({ media: "screen" });
    }
  }

  /**
   * AUD-034-UI007 and R63 L-2: print keeps the shared white palette under black text in both
   * editions, results, inner cards and form fields included.
   */
  async #printPalette() {
    const page = this.#page;
    await page.locator('[data-mode="inspector"]').click();
    const styles = await this.#printed(() =>
      page.evaluate(() => {
        const read = (element) => {
          const style = getComputedStyle(element);
          return {
            color: style.color,
            background: style.backgroundColor,
            image: style.backgroundImage,
          };
        };
        const panel = document.querySelector("#inspector-panel .panel");
        return {
          body: read(document.body),
          panel: read(panel),
          heading: read(panel.querySelector("h2")),
          actions: getComputedStyle(panel.querySelector(".actions")).display,
        };
      }),
    );
    assert.deepEqual(styles.body, {
      color: "rgb(0, 0, 0)",
      background: "rgb(255, 255, 255)",
      image: "none",
    });
    assert.equal(styles.panel.background, "rgb(255, 255, 255)");
    assert.equal(styles.panel.image, "none");
    assert.equal(styles.heading.color, "rgb(0, 0, 0)");
    assert.equal(styles.actions, "none");
    if (!(await this.#offers("builder"))) return { styles, printedElements: 0 };
    // The review's case: a Dash mainnet policy and the preimage calculator, open.
    await page.locator('[data-mode="builder"]').click();
    await this.#fillPolicy("dash", "mainnet", null);
    await this.#build();
    if (!(await page.locator(".preimage-calculator").evaluate((element) => element.open)))
      await page.locator(".preimage-calculator > summary").click();
    await page.locator("#preimage-phrase").fill(FIRST_PHRASE[0]);
    await page.locator("#calculate-preimage").click();
    const printed = await this.#printed(() =>
      page.evaluate(() => {
        const paper = new Set(["rgba(0, 0, 0, 0)", "rgb(255, 255, 255)"]);
        const visible = [...document.querySelectorAll("body *")].filter((element) =>
          element.checkVisibility(),
        );
        const name = (element) =>
          `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}${[...element.classList].map((name) => `.${name}`).join("")}`;
        const offenders = visible.flatMap((element) => {
          const style = getComputedStyle(element);
          return style.color === "rgb(0, 0, 0)" &&
            paper.has(style.backgroundColor) &&
            style.backgroundImage === "none"
            ? []
            : [`${name(element)} ${style.color} on ${style.backgroundColor}`];
        });
        return {
          count: visible.length,
          offenders,
          shown: ["policy-address", "policy-descriptor", "preimage-sha256", "public-keys"].map(
            (id) => document.getElementById(id).checkVisibility(),
          ),
        };
      }),
    );
    assert.deepEqual(printed.shown, [true, true, true, true]);
    assert.deepEqual(printed.offenders, []);
    return { styles, printedElements: printed.count };
  }
}
