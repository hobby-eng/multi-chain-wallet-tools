import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// Public fixtures only: BIP67's two keys (apps/psbt-inspector/src/self-test-checks.ts), and
// synthetic PSBTs of one input whose previous transaction the case builds itself.
const KEY_A = "02fe6f0a5a297eb38c391581c4413e084773ea23954d93f7753db7dc0adc188b2f";
const KEY_B = "02ff12471208c14bd580709cb2358d98975247d8765f92bc25eab3b2763ed605f8";
const P2PKH = `76a914${"11".repeat(20)}88ac`;
const SIBLING = "Other amounts of the previous transaction";

const hash = (name, bytes) => createHash(name).update(bytes).digest();
const integer = (value, bytes) => {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64LE(BigInt(value));
  return buffer.subarray(0, bytes);
};
const compact = (value) =>
  value < 253 ? Buffer.from([value]) : Buffer.concat([Buffer.from([253]), integer(value, 2)]);
const sized = (bytes) => Buffer.concat([compact(bytes.length), bytes]);
const hex = (text) => Buffer.from(text, "hex");
const record = (type, value, key = "") =>
  Buffer.concat([sized(Buffer.concat([Buffer.from([type]), hex(key)])), sized(value)]);
const p2sh = (script) => `a914${hash("ripemd160", hash("sha256", hex(script))).toString("hex")}87`;

/** A transaction of one input at `outpoint` paying `outputs`, pairs of an amount and a script. */
function transaction(outpoint, scriptSig, outputs) {
  return Buffer.concat([
    integer(1, 4),
    compact(1),
    outpoint,
    sized(hex(scriptSig)),
    integer(0xffffffff, 4),
    compact(outputs.length),
    ...outputs.map(([amount, script]) => Buffer.concat([integer(amount, 8), sized(hex(script))])),
    integer(0, 4),
  ]);
}

/** A PSBT v0, in hex, that spends output 0 of a previous transaction paying `previous`. */
function psbt({ previous = [[2000, P2PKH]], pays = [1000, P2PKH], scriptSig = "", fields = [] }) {
  const spent = transaction(Buffer.alloc(36), scriptSig, previous);
  const outpoint = Buffer.concat([hash("sha256", hash("sha256", spent)), integer(0, 4)]);
  return Buffer.concat([
    Buffer.from("psbt\xff", "latin1"),
    record(0, transaction(outpoint, "", [pays])),
    Buffer.from([0]),
    record(0, spent),
    ...fields,
    Buffer.from([0, 0]),
  ]).toString("hex");
}

/**
 * Rare but valid forms the Inspector must name for what they are: invalid witness programs, empty
 * scripts and pushes, large amounts and counts, fixed descriptors, and the presets' own wording.
 * Runs in both editions, by the chains and modes each offers.
 */
export class InspectorDisplayFormsCase {
  #page;

  constructor(page) {
    this.#page = page;
  }

  /** Runs every part and returns how many forms it read. */
  async run(profile) {
    const full = profile === "multi-chain";
    await this.#outputs(full ? ["bitcoin", "dash"] : ["dash"]);
    await this.#previousTransactions(full ? ["bitcoin", "dash"] : ["dash"]);
    await this.#witnessPrograms(full);
    if (full) await this.#largeValues();
    await this.#scripts(full);
    await this.#builder(full);
    await this.#wallet(full);
    return `Display forms: empty and wrong-length scripts, large values, fixed descriptors, presets and concrete wallets (${profile})`;
  }

  /** The rows of the shown PSBT as [label, value], details included. */
  async #rows(chain, text) {
    const page = this.#page;
    await page.locator('[data-mode="inspector"]').click();
    await page.locator("#psbt-chain").selectOption(chain);
    await page.locator("#psbt-input").fill(text);
    await page.locator("#inspect-button").click();
    await page.locator("#psbt-results").waitFor({ state: "visible" });
    return page
      .locator("#psbt-results dt")
      .evaluateAll((labels) =>
        labels.map((label) => [label.textContent, label.nextElementSibling?.textContent]),
      );
  }

  static #values(rows, label) {
    return rows.filter(([name]) => name === label).map(([, value]) => value);
  }

  async #outputs(chains) {
    for (const chain of chains) {
      const empty = await this.#rows(chain, psbt({ pays: [1000, ""] }));
      assert.ok(InspectorDisplayFormsCase.#values(empty, "scriptPubKey ASM").includes("Empty"));
      assert.ok(InspectorDisplayFormsCase.#values(empty, "scriptPubKey").includes("Empty"));
      assert.ok(!JSON.stringify(empty).includes("Malformed Script hex"));
      for (const script of ["6a00024142", "6a4c00024142"]) {
        const rows = await this.#rows(chain, psbt({ pays: [1000, script] }));
        assert.deepEqual(InspectorDisplayFormsCase.#values(rows, "Payload hex"), ["4142"], script);
        assert.deepEqual(InspectorDisplayFormsCase.#values(rows, "Payload size"), ["2 bytes"]);
        assert.deepEqual(InspectorDisplayFormsCase.#values(rows, "Payload pushes"), ["2"]);
      }
    }
  }

  async #previousTransactions(chains) {
    const integers = "11".repeat(33);
    const signatures = [
      ["3000000000000001", false],
      ["300602010102010101", true],
      [`30460221${integers}0221${integers}01`, true],
    ];
    for (const chain of chains) {
      for (const [signature, named] of signatures) {
        const scriptSig = sized(hex(signature)).toString("hex") + sized(hex(KEY_A)).toString("hex");
        const rows = await this.#rows(chain, psbt({ scriptSig }));
        assert.equal(
          InspectorDisplayFormsCase.#values(rows, "Previous transaction signature").includes(
            signature,
          ),
          named,
          `${chain}: a push of ${signature.length / 2} bytes`,
        );
      }
      const supply = 2_100_000_000_000_000n;
      const checks = (amount) =>
        psbt({
          previous: [
            [2000, P2PKH],
            [amount, P2PKH],
          ],
        });
      await this.#rows(chain, checks(supply));
      assert.ok(!(await this.#page.locator("#psbt-results").textContent()).includes(SIBLING));
      await this.#rows(chain, checks(supply + 1n));
      const shown = await this.#page.locator("#psbt-results").textContent();
      assert.match(shown, /Other amounts of the previous transaction/u);
      assert.match(shown, /Previous transaction output 1 holds more than /u);
    }
  }

  async #witnessPrograms(full) {
    for (const chain of full ? ["bitcoin", "litecoin", "dash"] : ["dash"])
      for (const bytes of [16, 20, 32]) {
        const program = `00${bytes.toString(16)}${"09".repeat(bytes)}`;
        for (const nested of [false, true]) {
          const text = psbt({
            previous: [[2000, nested ? p2sh(program) : program]],
            fields: [record(3, integer(1, 4)), ...(nested ? [record(4, hex(program))] : [])],
          });
          const rows = await this.#rows(chain, text);
          const expected =
            chain === "dash"
              ? "Legacy Script"
              : bytes === 16
                ? "Invalid witness v0 program of 16 bytes · no spend can satisfy it"
                : "SegWit v0 / BIP143";
          assert.deepEqual(
            InspectorDisplayFormsCase.#values(rows, "Signature protocol"),
            [expected],
            `${chain}, ${bytes} bytes, ${nested ? "P2SH" : "native"}`,
          );
        }
      }
  }

  async #largeValues() {
    const rate = await this.#rows(
      "dogecoin",
      psbt({ previous: [[85_000_000_499_000_001n, P2PKH]], pays: [499_000_000, P2PKH] }),
    );
    const [shown] = InspectorDisplayFormsCase.#values(rate, "Fee / current unsigned size");
    assert.match(shown, /^1000000000000000\.01 koinu\/byte /u);
    for (const leaves of [252, 253]) {
      const origin = Buffer.concat([
        compact(leaves),
        Buffer.alloc(leaves * 32, 7),
        hex("deadbeef07000000"),
      ]);
      const rows = await this.#rows(
        "bitcoin",
        psbt({ fields: [record(0x16, origin, KEY_A.slice(2))] }),
      );
      assert.ok(
        InspectorDisplayFormsCase.#values(rows, "Interpretation").includes(
          "Master fingerprint deadbeef · path m/7",
        ),
        `${leaves} leaves`,
      );
    }
  }

  /** Decodes `text` and returns the shown result, or the refusal. */
  async #decode(chain, text, index = "0") {
    const page = this.#page;
    await page.locator('[data-mode="script"]').click();
    await page.locator("#script-chain").selectOption(chain);
    await page.locator("#script-input").fill(text);
    if (await page.locator("#script-wildcard-index").isVisible())
      await page.locator("#script-wildcard-index").fill(index);
    await page.locator("#decode-script").click();
    const error = page.locator("#script-error");
    return (await error.isVisible())
      ? error.textContent()
      : page.locator("#script-results").textContent();
  }

  async #scripts(full) {
    const chain = full ? "bitcoin" : "dash";
    const compiled = await this.#decode(chain, `pkh(${KEY_A})`, "");
    assert.match(compiled, /Compiled/u);
    assert.doesNotMatch(compiled, /wildcard index must/u);
    const seventeen = `51${`21${KEY_A}`.repeat(17)}0111ae`;
    assert.match(await this.#decode(chain, seventeen), /1-of-17 multisig/u);
    if (!full) return;
    const refusal = await this.#decode("bitcoin", `sp(${KEY_A},${KEY_B})`);
    assert.match(refusal, /BIP392 defines none with two public keys/u);
    assert.match(refusal, /do not enter a private key/u);
    // The page's own example of a Taproot descriptor has the shape the decoder reads.
    const example = await this.#page.locator("#script-input").getAttribute("placeholder");
    assert.match(example, /tr\(xpub…\/0\/\*,multi_a\(…\)\)#checksum$/u);
    const leaf = `tr(${KEY_A.slice(2)},multi_a(1,${KEY_B.slice(2)}))`;
    assert.match(await this.#decode("bitcoin", leaf), /multi_a/u);
  }

  async #builder(full) {
    const page = this.#page;
    await page.locator('[data-mode="builder"]').click();
    const calculator = page.locator(".preimage-calculator");
    if (!(await calculator.evaluate((element) => element.open)))
      await page.locator(".preimage-calculator > summary").click();
    await page.locator("#preimage-phrase").fill("abc");
    await page.locator("#calculate-preimage").click();
    if (full) await this.#bitcoinPresets();
    // Dash's note follows the commands shown: importdescriptors for a plain multisig only.
    await page.locator("#builder-chain").selectOption("dash");
    await page.locator("#policy-mode").selectOption("locked-multisig");
    await page.locator("#public-keys").fill(`${KEY_A}\n${KEY_B}`);
    for (const [lock, descriptors] of [
      ["none", true],
      ["height", false],
    ]) {
      await page.locator("#lock-kind").selectOption(lock);
      if (lock !== "none") await page.locator("#lock-value").fill("100");
      await page.locator("#build-policy").click();
      await page.locator("#policy-results").waitFor({ state: "visible" });
      const note = page.locator("#dash-import-warning");
      assert.match(await note.innerText(), /run\s+rescanblockchain after it/u, lock);
      assert.equal(await page.locator("#dash-gui-row").isVisible(), descriptors, lock);
      assert.equal(
        await page.locator("#dash-rpc-method").textContent(),
        descriptors ? "importdescriptors" : "importmulti",
      );
    }
  }

  async #bitcoinPresets() {
    const page = this.#page;
    await page.locator("#builder-chain").selectOption("bitcoin");
    await page.locator("#public-keys").fill(`${KEY_A}\n${KEY_B}`);
    await page.locator("#builder-wrapper").selectOption("p2tr-musig2");
    await page.locator("#use-preimage-builder").click();
    assert.match(
      await page.locator("#preimage-error").innerText(),
      /^A MuSig2 output has no script to hold a hashlock/u,
    );
    assert.equal(await page.locator("#policy-mode").inputValue(), "locked-multisig");
    for (const wrapper of ["p2wsh", "p2tr"]) {
      await page.locator("#builder-wrapper").selectOption(wrapper);
      const names = await page.locator("#builder-key-order option").allTextContents();
      assert.ok(
        names.every((name) => name.endsWith(" order") && !name.includes("(")),
        names.join(),
      );
    }
    await page.locator("#use-preimage-builder").click();
    assert.equal(await page.locator("#preimage-error").isVisible(), false);
    assert.equal(await page.locator("#policy-mode").inputValue(), "htlc");
    assert.equal(await page.locator("#htlc-hash-digest").isVisible(), true);
    await page.locator("#policy-mode").selectOption("custom-miniscript");
    for (const context of ["p2wsh", "tapscript"]) {
      const key = context === "p2wsh" ? KEY_A : KEY_A.slice(2);
      await page.locator("#custom-miniscript-context").selectOption(context);
      await page.locator("#custom-miniscript").fill(`or_d(pk(${key}),pk(${key.toUpperCase()}))`);
      await page.locator("#build-policy").click();
      assert.match(
        await page.locator("#builder-error").innerText(),
        /a public key appears more than once/u,
      );
      assert.equal(await page.locator("#policy-results").isVisible(), false);
    }
    await page.locator("#policy-mode").selectOption("locked-multisig");
  }

  async #wallet(full) {
    const page = this.#page;
    await page.locator('[data-mode="wallet"]').click();
    await page.locator("#wallet-chain").selectOption(full ? "bitcoin" : "dash");
    await page.locator("#wallet-keys").fill(`${KEY_A}\n${KEY_B}`);
    await page.locator("#wallet-export-format").selectOption("structured");
    for (const wrapper of full ? ["p2sh", "p2wsh"] : ["p2sh"]) {
      if (full) await page.locator("#wallet-wrapper").selectOption(wrapper);
      await page.locator("#build-wallet").click();
      await page.locator("#wallet-results").waitFor({ state: "visible" });
      await page.locator("#wallet-mode-advanced").click();
      const panel = page.locator("#wallet-address-rows");
      assert.equal(await panel.getAttribute("aria-labelledby"), null);
      assert.equal(await panel.getAttribute("aria-label"), "Wallet address");
      const name = wrapper === "p2wsh" ? "witnessScript" : "redeemScript";
      const labels = await panel.locator(".policy-row > span").allTextContents();
      assert.equal(labels.at(-1), name);
      const waiting = page.waitForEvent("download");
      await page.locator("#wallet-download-selected").click();
      const text = await (await waiting).createReadStream().then(async (stream) => {
        const parts = [];
        for await (const part of stream) parts.push(part);
        return Buffer.concat(parts).toString("utf8");
      });
      assert.match(text, new RegExp(`^${name}: 52`, "mu"));
      assert.doesNotMatch(text, /^Index:/mu);
    }
  }
}
