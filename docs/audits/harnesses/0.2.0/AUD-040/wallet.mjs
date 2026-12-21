import { chromium, firefox } from "playwright";
import { resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { shownField } from "../../../tooling/browser-cases/shown-secret.mjs";

import {
  initSync,
  create_seed_envelope_advanced,
} from "../../../packages/recovery-envelope-wasm/generated/recovery_envelope_wasm.js";
initSync({
  module: await readFile(
    "packages/recovery-envelope-wasm/generated/recovery_envelope_wasm_bg.wasm",
  ),
});
const password = "public-example";
const records = [0, 255].map((n) =>
  create_seed_envelope_advanced(new Uint8Array(16).fill(n), "", "", password, "", "", 0, []),
);
const zero = "abandon ".repeat(11) + "about";
const [engine, ...files] = process.argv.slice(2);
const browser = await { chromium, firefox }[engine].launch({ headless: true });
const log = (name, value) => {
  console.log(JSON.stringify({ name, value }));
  if (name === "pageError" || name === "blocked") process.exitCode = 1;
  if (name === "masked" && !value) process.exitCode = 1;
  if (name === "headings") {
    for (const key of ["operatorSecretKey", "platformNodePrivateKey"]) {
      const row = value.find((r) => r[0] === key);
      if (!row || !/secret|private/i.test(row[1])) process.exitCode = 1;
    }
  }
  if (name === "childSave" && (!value.distinct || !value.child || value.parent))
    process.exitCode = 1;
  if (name.startsWith("SeedQR ") && !value.matchesZero) process.exitCode = 1;
  if (name.startsWith("multisig ") && !value.includes(name.slice(9) + " addresses"))
    process.exitCode = 1;
  if (name === "search 1" && !value.includes("m/9'/5'/3'/2'/0")) process.exitCode = 1;
  if (name === "search 1.0000000000000000001" && value.startsWith("Found at")) process.exitCode = 1;
  if ((name === "envelope 0" && value !== "zero") || (name === "envelope 1" && value !== "ff"))
    process.exitCode = 1;
  if (name.startsWith("envelope ") && name.includes(",") && value !== "no result")
    process.exitCode = 1;
};
for (const file of files) {
  const page = await browser.newPage({ acceptDownloads: true });
  const el = (selector) => page.locator(selector).first();
  const click = (selector) => el(selector).click();
  const field = (root, key) => el(root + ' [data-copy-field="' + key + '"]');
  const value = (locator) =>
    locator.evaluate(
      (btn) =>
        (btn.parentElement.querySelector(".value") ?? btn.closest(".row")?.querySelector(".value"))
          ?.textContent,
    );
  const check = async (name, action) => {
    try {
      await action();
    } catch (e) {
      log(name + " incomplete", e.message.split("\n")[0]);
      process.exitCode = 1;
    }
  };
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => log("pageError", e.name));
  await page.route(/^https?:/, (r) => {
    log("blocked", "http");
    return r.abort();
  });
  log("file", [engine, browser.version(), file]);
  await page.goto(pathToFileURL(resolve(file)).href, { timeout: 90000 });
  await el("#crypto-self-test-status.passed").waitFor({ timeout: 100000 });
  const multi = /\/multi-chain(?:-edition)?\//.test(file);
  if (multi)
    await check("Bitcoin", async () => {
      await el("#count").fill("1");
      await el("#mnemonic").fill(zero);
      for (const [adapter, expected] of [
        ["bitcoin-native-segwit", "bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu"],
        ["bitcoin-taproot", "bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr"],
      ]) {
        await click("#protocol-tabs [data-adapter-id=" + adapter + "]");
        await page.waitForFunction(
          (v) => document.querySelector("#address-list").textContent.includes(v),
          expected,
        );
        log(adapter, true);
      }
    });
  if (multi) await el("#coin").selectOption("dash");
  await el("#count").fill("1");
  await el("#mnemonic").fill(zero);
  await check("Dash", async () => {
    await click("#protocol-tabs [data-adapter-id=dash-masternode]");
    const secret = field("#address-list", "operatorSecretKey");
    await secret.waitFor();
    log("masked", await secret.isDisabled());
    await click("#toggle-result-secrets");
    log(
      "headings",
      await page.locator("#address-list [data-copy-field]").evaluateAll((buttons) =>
        buttons.flatMap((b) => {
          const cell = b.closest("td");
          return !cell
            ? []
            : [
                [
                  b.dataset.copyField,
                  cell.closest("table").tHead.rows[0].cells[cell.cellIndex]?.innerText,
                  b.disabled,
                  cell.offsetWidth > 0,
                ],
              ];
        }),
      ),
    );
    await click("#toggle-result-secrets");
    const address = await value(field("#address-list", "ownerAddress"));
    await click("#mode-advanced");
    await el("#expected-address").fill(address);
    for (const amount of ["1.0000000000000000001", "1"]) {
      await el("#search-count").fill(amount);
      await click("#search-address");
      await page.waitForFunction(
        () =>
          /Found at|Not found/.test(document.querySelector("#search-result").innerText) ||
          document.querySelector("#error")?.offsetHeight > 0,
      );
      log("search " + amount, await el("#search-result").innerText());
    }
    await click("#mode-basic");
  });
  await check("BIP85", async () => {
    await click("#protocol-tabs [data-adapter-id=dash-multisig-p2sh]");
    const account = "descriptorAccountKey";
    await field("#results", account).waitFor();
    await el("#include-bip85").check();
    await el("#bip85-result").waitFor();
    await click("#open-bip85-wallet");
    await el("#bip85-wallet-coin").selectOption("dash");
    await el("#bip85-wallet-count").fill("1");
    await click("#bip85-wallet-tabs [data-adapter-id=dash-multisig-p2sh]");
    await click("#derive-bip85-wallet");
    const child = await value(field("#bip85-wallet-results", account));
    const parent = await value(field("#results", account));
    const file = page.waitForEvent("download", { timeout: 60000 }).catch(() => null);
    await click("#bip85-wallet-results [data-save-watch-only]");
    const saved = await file;
    const content = saved ? (await readFile(await saved.path(), "utf8")).trim() : null;
    log("childSave", {
      distinct: parent !== child,
      downloaded: !!saved,
      parent: content === parent,
      child: content === child,
    });
    await saved?.delete();
  });
  await click("#recovery-backup-mode");
  await check("SeedQR", async () => {
    await click("[data-recovery-tab][aria-controls=seedqr-panel]");
    await click("[data-operation-tab][aria-controls=seedqr-restore-panel]");
    const payload = el("#seedqr-payload");
    for (const name of ["numeric", "compact", "mixed"]) {
      await payload.fill("");
      await el(
        "#seedqr-payload + .field-imports > .file-choice:first-child input[type=file]",
      ).setInputFiles(fileURLToPath(new URL(name + ".png", import.meta.url)));
      await page.waitForFunction(() => document.querySelector("#seedqr-payload").value.length > 0);
      const format = await el("#seedqr-restore-format").inputValue();
      await click("#toggle-seedqr-payload");
      const raw = await payload.inputValue();
      await click("#toggle-seedqr-payload");
      await click("#restore-seedqr");
      const match = (await shownField(el("#seedqr-restore-result textarea"))) === zero;
      log("SeedQR " + name, {
        format,
        length: raw.length,
        byteTailOnly: raw === "30".repeat(15) + "33",
        masked: /^[•●*]+$/u.test(raw),
        matchesZero: match,
      });
    }
  });
  await check("multisig", async () => {
    await click("[data-recovery-tab][aria-controls=multisig-panel]");
    await el("#multisig-scheme").selectOption("dash-p2sh");
    await el("#multisig-cosigners").fill(
      [
        zero,
        "birth kingdom trash renew flavor utility donkey gasp regular alert pave layer",
        "enemy check owner stumble unaware debris suffer peanut good fabric bleak outside",
      ].join("\n"),
    );
    await el("#multisig-path").selectOption("purpose48");
    for (const n of [50, 51, 1000]) {
      await el("#multisig-count").fill(String(n));
      await click("#run-multisig");
      await page.waitForFunction(
        () => !document.querySelector("#run-multisig").disabled,
        {},
        { timeout: 60000 },
      );
      log("multisig " + n, await el("#multisig-status").innerText());
    }
  });
  await check("Envelope", async () => {
    await click("[data-recovery-tab][aria-controls=gordian-envelope-panel]");
    await click("[data-operation-tab][aria-controls=gordian-envelope-restore-panel]");
    await el("#envelope-unlock-password").fill(password);
    for (const order of [[0], [1], [0, 1], [1, 0]]) {
      await el("#envelope-records").fill(order.map((i) => records[i]).join("\n"));
      await click("#restore-envelope");
      const field = el("#envelope-restore-result textarea");
      const answer = (await field.count()) ? await shownField(field) : null;
      log(
        "envelope " + order.join(","),
        answer === zero
          ? "zero"
          : answer === "zoo ".repeat(11) + "wrong"
            ? "ff"
            : answer === null
              ? "no result"
              : "other",
      );
    }
  });
  await page.close();
}
await browser.close();
