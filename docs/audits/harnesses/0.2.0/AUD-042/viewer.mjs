// Real HTML. No Internet. Only the shipped public Dash fixture and public address controls.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { chromium, firefox } from "playwright";
import { DashScanCoreFixture as Fixture } from "../../../test/support/dashscan-core-fixture.ts";
import { viewerField } from "../../../tooling/browser-cases/viewer-fields.mjs";
const [engine, ...files] = process.argv.slice(2);
const browser = await { chromium, firefox }[engine].launch({ headless: true });
const controls = [
  "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA",
  "bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu",
];
const modes = ["core", "transaction", "masternode", "platform", "identity", "shielded"];
async function rehearse(file, scanner, multi) {
  const label = (multi ? "multi" : "dash") + (scanner ? "-scanner" : "-viewer");
  let stage = "open",
    requests = 0,
    unexpected = 0,
    errors = 0;
  const context = await browser.newContext({ serviceWorkers: "block", acceptDownloads: true });
  const fixture = new Fixture();
  fixture.pending();
  await context.route(/^https?:/u, async (route) => {
    const url = new URL(route.request().url());
    requests++;
    let json;
    if (url.hostname === "dashscan.pshenmic.dev")
      json = await (await fixture.fetch(url.href)).json();
    else if (url.hostname === "blockchain.info" && url.pathname === "/balance")
      json = Object.fromEntries(
        url.searchParams
          .get("active")
          .split("|")
          .map((address) => [address, { final_balance: 0, n_tx: 0 }]),
      );
    else if (controls.includes(url.pathname.split("/").at(-1)))
      json = {
        address: url.pathname.split("/").at(-1),
        chain_stats: { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 },
        mempool_stats: { tx_count: 0 },
      };
    if (!json) {
      unexpected++;
      return route.abort();
    }
    await route.fulfill({ json, headers: { "access-control-allow-origin": "*" } });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(360000);
  page.on("pageerror", () => errors++);
  try {
    await page.goto(pathToFileURL(file).href);
    const scope = scanner ? page.frames().find((f) => f.parentFrame() === page.mainFrame()) : page;
    const el = (s) => scope.locator(s);
    const prefix = scanner ? "#recovery" : "#viewer";
    await el(prefix + "-crypto-self-test-status.passed").waitFor({ state: "attached" });
    stage = "full self-test";
    await el(prefix + "-full-self-test").click();
    const status = el(prefix + "-full-self-test-status");
    await status.filter({ hasText: /^(Every check passed|Failed: )/u }).waitFor();
    assert.match(await status.innerText(), /^Every check passed/u);
    console.log("PASS", label, (await status.innerText()).slice(0, 96));
    stage = "coin and mode controls";
    const select = el(prefix + "-coin");
    if (await select.count()) {
      const coins = await select
        .locator("option")
        .evaluateAll((all) => all.filter((e) => !e.disabled && e.value).map((e) => e.value));
      for (const coin of coins) {
        await select.selectOption(coin);
        assert.equal(await select.inputValue(), coin);
      }
      console.log(label, "coin controls", coins.length, coins.join(","));
      await select.selectOption("dash");
    }
    if (scanner) {
      for (const id of ["public", "seed"]) {
        await el("#" + id + "-source-tab").click();
        assert.equal(await el("#" + id + "-source-tab").getAttribute("aria-selected"), "true");
      }
      for (const mode of ["batch", "single"]) await el('[data-input-mode="' + mode + '"]').click();
      await el('[data-input-mode="batch"]').click();
      if (await el("#candidate-list-import").count()) {
        await el("#candidate-list-import > summary").click();
        await el("#candidate-list-show-key").click();
        await el("#candidate-list-key").waitFor();
        assert.ok((await el("#candidate-list-key").inputValue()).length > 0);
      }
      await el('[data-input-mode="single"]').click();
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 820 });
        console.log(
          label,
          width,
          "overflow",
          await scope.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        );
      }
      assert.equal(requests, 0);
      assert.equal(errors, 0);
      console.log("PASS", label, "sources and typed input modes");
      return;
    }
    const batch = el('[data-query-mode="batch"]'),
      single = el('[data-query-mode="single"]');
    const advanced = el('[data-detection-mode="advanced"]'),
      auto = el('[data-detection-mode="auto"]');
    const mode = (m) => el('[data-viewer-mode="' + m + '"]');
    const scan = el("#scan-button");
    async function submit() {
      await scan.click();
      await page.waitForFunction(
        () =>
          !document.querySelector("#scan-button").disabled &&
          (!document.querySelector("#viewer-results").hidden ||
            !document.querySelector("#viewer-error").hidden),
      );
    }
    const download = async (fmt) => {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        el("#viewer-export-" + fmt).click(),
      ]);
      return readFileSync(await file.path());
    };
    for (const action of [single, batch]) {
      await action.click();
      await advanced.click();
      for (const id of modes) {
        stage = "select " + id;
        await mode(id).click();
        assert.ok(await mode(id).evaluate((e) => e.classList.contains("active")));
        if (id === "shielded" && (await el("#viewer-key-capability").isVisible())) {
          await el("#viewer-key-capability").selectOption("outgoing");
          await el("#viewer-key-capability").selectOption("automatic");
        }
      }
      await mode("transaction").click();
    }
    console.log("PASS", label, "6 explicit modes in single and batch");
    await single.click();
    const active = () =>
      scope.evaluate(
        () => document.querySelector("[data-detection-mode].active")?.dataset.detectionMode,
      );
    console.log(label, "after query switch", await active());
    await advanced.click();
    await mode("transaction").click();
    await el("#viewer-network").selectOption("testnet");
    console.log(label, "after network switch", await active());
    await el("#viewer-network").selectOption("mainnet");
    await auto.click();
    stage = "public input only";
    await (await viewerField(page)).fill("abandon ".repeat(11) + "about");
    await scan.click();
    await el("#viewer-error").waitFor();
    assert.equal(requests, 0);
    stage = "pending";
    await (await viewerField(page)).fill(Fixture.address);
    await submit();
    await el("#viewer-results").waitFor();
    console.log(
      label,
      "pending",
      await el("#viewer-ledger-order").innerText(),
      await el("#viewer-completeness").innerText(),
    );
    for (const fmt of ["json", "csv", "xlsx"]) {
      const data = await download(fmt);
      if (fmt === "xlsx") assert.equal(data.toString("ascii", 0, 2), "PK");
      else assert.ok(data.toString().includes(Fixture.address));
    }
    stage = "batch";
    await batch.click();
    const field = await viewerField(page, "viewer-batch-input");
    await field.fill(Fixture.address);
    await submit();
    const old = el("#viewer-batch-results button").first();
    await old.waitFor();
    await old.click();
    if (multi) {
      stage = "switch to bitcoin";
      await select.selectOption("bitcoin");
      await field.fill(controls.join("\n"));
      await submit();
      await el("#viewer-summary").filter({ hasText: /BTC/u }).waitFor();
      const btc = (await download("json")).toString();
      assert.ok(controls.every((c) => btc.includes(c)));
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 820 });
        console.log(
          label,
          width,
          "overflow",
          await scope.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        );
      }
      await el("#viewer-network").selectOption("testnet");
      console.log(
        label,
        "BTC mainnet retained under testnet",
        await el("#viewer-results").isVisible(),
        await el("#viewer-results-heading").innerText(),
        await el("#diagnostic-mode").innerText(),
      );
      await el("#viewer-network").selectOption("mainnet");
      await field.fill(controls.join("\n"));
      await submit();
      await el("#viewer-summary").filter({ hasText: /BTC/u }).waitFor();
      const leftover = await old.isVisible();
      if (leftover) {
        await old.click();
        const next = (await download("json")).toString();
        console.log(
          label,
          "old batch selector visible",
          leftover,
          "shows Dash",
          (await el("#viewer-results").innerText()).includes(Fixture.address),
          "exports BTC",
          controls.every((c) => next.includes(c)),
        );
      } else console.log(label, "no previous selector");
      await el("#viewer-network").selectOption("testnet");
      console.log(
        label,
        "testnet",
        await el("#diagnostic-mode").innerText(),
        "previous result visible",
        await el("#viewer-results").isVisible(),
        "export visible",
        await el("#viewer-export-json").isVisible(),
      );
    }
    stage = "clear";
    await el("#clear-viewer").click();
    await el("#viewer-results").waitFor({ state: "hidden" });
    assert.equal(await field.inputValue(), "");
    assert.equal(unexpected, 0);
    assert.equal(errors, 0);
    console.log("PASS", label, "public-only admission, JSON CSV XLSX, Clear");
  } catch (e) {
    process.exitCode = 1;
    console.log(
      "FAIL",
      label,
      stage,
      e.name,
      e.message.slice(0, 155),
      e.stack
        .split("\n")
        .find((l) => l.includes("viewer.mjs:"))
        ?.split("/")
        .at(-1),
      { requests, unexpected, errors },
    );
  } finally {
    await context.close();
  }
}
console.log(engine, browser.version());
try {
  for (const i of [1, 3, 0, 2])
    if (!process.env.ONLY || process.env.ONLY.includes(String(i)))
      await rehearse(files[i], i % 2 === 0, i < 2);
} finally {
  await browser.close();
}
