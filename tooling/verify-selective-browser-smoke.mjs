import { runNodeScript } from "./run-script.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { loadPlaywright } from "./playwright-loader.mjs";
import { passedChecks, recordSelfTestEvents } from "./self-test-events.mjs";

/** The startup checks that `page`'s frames reported as passed, one per line. */
const startupChecks = async (page) => (await passedChecks(page, "startup")).join("\n");

/**
 * Whether `frame` may compile WebAssembly: "compiled", or the name of the error with which its
 * policy refused the smallest module, as a build whose scripts embed none must (AUD-035-SEC008).
 */
const compiles = (frame) =>
  frame.evaluate(() =>
    WebAssembly.compile(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0)).then(
      () => "compiled",
      (error) => error.name,
    ),
  );

const temporary = mkdtempSync(join(tmpdir(), "ckd-selective-browser-"));
const variants = [
  ...["bitcoin", "ethereum"].map((coin) => ({
    id: `activity-${coin}`,
    script: "apps/activity-viewer/scripts/build-activity-viewer-html.mjs",
    args: ["--coins", coin],
    selfTest: "#viewer-crypto-self-test-status.pass, #viewer-crypto-self-test-status.passed",
    fingerprint: "#viewer-build-fingerprint",
    inspect: async (page) => {
      assert.deepEqual(await page.locator("#viewer-coin option").allTextContents(), [
        coin === "bitcoin" ? "Bitcoin" : "Ethereum",
      ]);
    },
  })),
  {
    // An EVM network alone: its own option, Mainnet only.
    id: "activity-bnb-chain",
    script: "apps/activity-viewer/scripts/build-activity-viewer-html.mjs",
    args: ["--coins", "bnb-chain"],
    selfTest: "#viewer-crypto-self-test-status.pass, #viewer-crypto-self-test-status.passed",
    fingerprint: "#viewer-build-fingerprint",
    inspect: async (page) => {
      assert.deepEqual(await page.locator("#viewer-coin option").allTextContents(), ["BNB Chain"]);
      await page.waitForFunction(
        () => document.querySelector('#viewer-network option[value="testnet"]').disabled,
      );
    },
  },
  {
    // Two EVM networks without Ethereum: their own group, Ethereum's derivation self-test.
    id: "discovery-evm-networks",
    script: "apps/discovery-scanner/scripts/build-discovery-scanner-html.mjs",
    args: ["--coins", "base,gnosis", "--features", "seed-discovery"],
    selfTest: "#recovery-crypto-self-test-status.passed",
    fingerprint: "#recovery-build-fingerprint",
    frame: "#recovery-secret-vault",
    inspect: async (scope, page) => {
      assert.deepEqual(
        await scope
          .locator('#recovery-coin optgroup[label="EVM networks"] option')
          .allTextContents(),
        ["Base", "Gnosis"],
      );
      assert.match(await startupChecks(page), /Ethereum/u);
    },
  },
  {
    // Ethereum Classic alone: its own coin type 61 beside Ethereum's 60, so both derivations'
    // known answers, and its history.
    id: "discovery-ethereum-classic",
    script: "apps/discovery-scanner/scripts/build-discovery-scanner-html.mjs",
    args: ["--coins", "ethereum-classic", "--features", "seed-discovery,custom-paths"],
    selfTest: "#recovery-crypto-self-test-status.passed",
    fingerprint: "#recovery-build-fingerprint",
    frame: "#recovery-secret-vault",
    inspect: async (scope, page) => {
      assert.deepEqual(
        await scope
          .locator('#recovery-coin optgroup[label="EVM networks"] option')
          .allTextContents(),
        ["Ethereum Classic"],
      );
      const details = await startupChecks(page);
      assert.match(details, /Ethereum Classic/u);
      assert.match(details, /Ethereum\b(?! Classic)/u);
    },
  },
  {
    // An account coin alone: its own option, Mainnet only.
    id: "activity-xrp",
    script: "apps/activity-viewer/scripts/build-activity-viewer-html.mjs",
    args: ["--coins", "xrp"],
    selfTest: "#viewer-crypto-self-test-status.pass, #viewer-crypto-self-test-status.passed",
    fingerprint: "#viewer-build-fingerprint",
    inspect: async (page) => {
      assert.deepEqual(await page.locator("#viewer-coin option").allTextContents(), ["XRP"]);
      await page.waitForFunction(
        () => document.querySelector('#viewer-network option[value="testnet"]').disabled,
      );
    },
  },
  {
    // Two account coins of different kinds: their group, their derivation self-tests.
    id: "discovery-account-coins",
    script: "apps/discovery-scanner/scripts/build-discovery-scanner-html.mjs",
    args: ["--coins", "solana,tron", "--features", "seed-discovery"],
    selfTest: "#recovery-crypto-self-test-status.passed",
    fingerprint: "#recovery-build-fingerprint",
    frame: "#recovery-secret-vault",
    inspect: async (scope, page) => {
      assert.deepEqual(
        await scope
          .locator('#recovery-coin optgroup[label="Other networks"] option')
          .allTextContents(),
        ["Solana", "Tron"],
      );
      const details = await startupChecks(page);
      assert.match(details, /Solana/u);
      assert.match(details, /Tron/u);
    },
  },
  {
    // Hedera's Ed25519 and ECDSA keys in one scheme, and TON's paced provider: their group, their
    // derivation self-tests with the public addresses pinned.
    id: "discovery-hedera-ton",
    script: "apps/discovery-scanner/scripts/build-discovery-scanner-html.mjs",
    args: ["--coins", "hedera,ton", "--features", "seed-discovery"],
    selfTest: "#recovery-crypto-self-test-status.passed",
    fingerprint: "#recovery-build-fingerprint",
    frame: "#recovery-secret-vault",
    inspect: async (scope, page) => {
      assert.deepEqual(
        await scope
          .locator('#recovery-coin optgroup[label="Other networks"] option')
          .allTextContents(),
        ["Hedera", "TON"],
      );
      const details = await startupChecks(page);
      assert.match(details, /Hedera/u);
      assert.match(details, /TON/u);
    },
  },
  {
    // Injective alone: the Cosmos SDK reader it shares with the Cosmos Hub, without the Hub's.
    id: "activity-injective",
    script: "apps/activity-viewer/scripts/build-activity-viewer-html.mjs",
    args: ["--coins", "injective"],
    selfTest: "#viewer-crypto-self-test-status.pass, #viewer-crypto-self-test-status.passed",
    fingerprint: "#viewer-build-fingerprint",
    inspect: async (page) => {
      assert.deepEqual(await page.locator("#viewer-coin option").allTextContents(), ["Injective"]);
      assert.match(await startupChecks(page), /Injective bech32 and EVM address forms/u);
    },
  },
  {
    id: "discovery-seed-without-custom-paths",
    script: "apps/discovery-scanner/scripts/build-discovery-scanner-html.mjs",
    args: ["--coins", "bitcoin", "--features", "seed-discovery"],
    selfTest: "#recovery-crypto-self-test-status.passed",
    fingerprint: "#recovery-build-fingerprint",
    frame: "#recovery-secret-vault",
    inspect: async (scope, page) => {
      assert.equal(await scope.locator("#custom-path-options:visible").count(), 0);
      await page.locator("#recovery-secret-vault").evaluate((frame) => {
        if (!(frame instanceof HTMLIFrameElement))
          throw new Error("Recovery boundary iframe is missing.");
        if (frame.getBoundingClientRect().height < 500)
          throw new Error("Recovery boundary did not resize to its content.");
      });
    },
  },
  {
    id: "discovery-watch-only",
    script: "apps/discovery-scanner/scripts/build-discovery-scanner-html.mjs",
    args: ["--coins", "bitcoin", "--features", "watch-only-discovery"],
    selfTest: "#recovery-crypto-self-test-status.passed",
    fingerprint: "#recovery-build-fingerprint",
    frame: "#recovery-secret-vault",
    inspect: async (scope) => {
      assert.equal(
        await scope.locator("#recovery-crypto-self-test-status").textContent(),
        "Self-test passed",
      );
      assert.equal(await scope.locator("#seed-source-panel").count(), 0);
    },
  },
  {
    id: "deriver-minimal-recovery",
    script: "apps/key-derivation/scripts/build-key-derivation-html.mjs",
    args: ["--coins", "bitcoin", "--features", "derive,mnemocode,sskr,gordian-envelope"],
    selfTest: "#crypto-self-test-status.passed",
    fingerprint: "#build-fingerprint",
    inspect: async (page) => {
      assert.equal(await page.locator("#sskr-panel").count(), 1);
      assert.equal(await page.locator("#slip39-panel").count(), 0);
      // Its modules need the grant, and keep it.
      assert.equal(await compiles(page), "compiled");
    },
  },
  {
    // MHFE as the only recovery tab starts as the workspace opens, without a click on its tab
    // (AUD-044-UI002).
    id: "deriver-mhfe-alone",
    script: "apps/key-derivation/scripts/build-key-derivation-html.mjs",
    args: ["--coins", "bitcoin", "--features", "derive,mhfe"],
    selfTest: "#crypto-self-test-status.passed",
    fingerprint: "#build-fingerprint",
    inspect: async (page) => {
      const choices = page.locator("#mhfe-repair-count option");
      assert.match((await choices.allTextContents()).join(), /^Loading MHFE repair choices/u);
      await page.locator("#recovery-backup-mode").click();
      await page.locator("#mhfe-panel").waitFor({ state: "visible" });
      await page.waitForFunction(
        () => document.querySelectorAll("#mhfe-repair-count option").length === 5,
      );
      assert.equal(await page.locator("#mhfe-panel").evaluate((panel) => panel.inert), false);
      const ready = await choices.allTextContents();
      await page.locator("#derive-generate-mode").click();
      await page.locator("#recovery-backup-mode").click();
      assert.deepEqual(await choices.allTextContents(), ready, "a second opening changes nothing");
    },
  },
  {
    // Ethereum alone embeds no WebAssembly: the Deriver's policy then refuses to compile any.
    id: "deriver-without-webassembly",
    script: "apps/key-derivation/scripts/build-key-derivation-html.mjs",
    args: ["--coins", "ethereum", "--features", "derive"],
    selfTest: "#crypto-self-test-status.passed",
    fingerprint: "#build-fingerprint",
    inspect: async (page) => {
      assert.doesNotMatch(
        await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),
        /wasm-unsafe-eval/u,
      );
      assert.notEqual(await compiles(page), "compiled");
    },
  },
  {
    // So do the Scanner's shell and its vault for Ethereum's public keys alone.
    id: "discovery-without-webassembly",
    script: "apps/discovery-scanner/scripts/build-discovery-scanner-html.mjs",
    args: ["--coins", "ethereum", "--features", "watch-only-discovery"],
    selfTest: "#recovery-crypto-self-test-status.passed",
    fingerprint: "#recovery-build-fingerprint",
    frame: "#recovery-secret-vault",
    inspect: async (scope, page) => {
      assert.equal(await scope.locator("#seed-source-panel").count(), 0);
      assert.ok(page.frames().length >= 2, "the shell and its vault");
      for (const frame of page.frames()) assert.notEqual(await compiles(frame), "compiled");
    },
  },
].map((variant) => ({ ...variant, path: resolve(temporary, `${variant.id}.html`) }));

const run = (script, args) => runNodeScript(script, args, { throwOnFailure: true });

try {
  for (const variant of variants) {
    run(variant.script, ["--profile", "multi-chain", ...variant.args, "--output", variant.path]);
  }
  const { chromium, firefox } = await loadPlaywright();
  for (const [name, engine] of Object.entries({ chromium, firefox })) {
    const browser = await engine.launch({
      headless: true,
      executablePath: process.env[`${name.toUpperCase()}_EXECUTABLE_PATH`],
    });
    try {
      for (const variant of variants) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
        await recordSelfTestEvents(context);
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(String(error)));
        await page.goto(pathToFileURL(variant.path).href);
        const scope = variant.frame === undefined ? page : page.frameLocator(variant.frame);
        try {
          await scope.locator(variant.selfTest).waitFor({ timeout: 120_000 });
        } catch (cause) {
          const status = await scope
            .locator(variant.selfTest.split(".")[0])
            .first()
            .textContent()
            .catch(() => null);
          throw new Error(
            `${name}/${variant.id} did not pass its startup check. Status: ${status ?? "missing"}. Page errors: ${errors.join("; ") || "none"}`,
            { cause },
          );
        }
        assert.equal(await scope.locator(variant.fingerprint).count(), 1);
        await variant.inspect(scope, page);
        assert.deepEqual(errors, [], `${name}/${variant.id}: ${errors.join("; ")}`);
        await context.close();
      }
    } finally {
      await browser.close();
    }
  }
  console.log(`Selective browser smoke passed: ${variants.length * 2}/${variants.length * 2}.`);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
