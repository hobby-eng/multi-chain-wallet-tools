// Render supported public inputs in the real offline builds. Log decisions and public labels only.
import { chromium, firefox } from "playwright";
import { readFileSync as read } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { HDKey } from "@scure/bip32";
import { DOGECOIN_PSBT } from "../../../apps/psbt-inspector/src/self-test-vectors-dogecoin.ts";

const [engine, ...paths] = process.argv.slice(2);
const browser = await { chromium, firefox }[engine].launch();
const test = read("tooling/browser-cases/bip38-lifecycle.mjs", "utf8");
const axe = read("node_modules/.pnpm/axe-core@4.14.1/node_modules/axe-core/axe.min.js", "utf8");
const keys = [1, 2].map(
  (i) =>
    HDKey.fromMasterSeed(new Uint8Array(32).fill(i)).derive("m/48'/0'/7'/2'").publicExtendedKey,
);
const say = (...a) => console.log(JSON.stringify(a));
try {
  for (const [i, file] of paths.entries()) {
    const coin = i ? "dash" : "bitcoin";
    const data = test.split(coin + ": {")[1].split("}")[0];
    const [encrypted, address, wif] = [...data.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      acceptDownloads: true,
    });
    page.setDefaultTimeout(210000);
    let errors = 0,
      extern = 0;
    page.on("pageerror", () => errors++);
    await page.route(/^https?:/, (r) => {
      extern++;
      return r.abort();
    });
    await page.goto(pathToFileURL(resolve(file)).href);
    await page.waitForFunction(() =>
      /passed/i.test(document.querySelector("#psbt-self-test-status").textContent),
    );
    say(engine, coin);
    const click = (id) => page.click("#" + id),
      fill = (id, val) => page.fill("#" + id, val);
    try {
      await page.evaluate(axe);
      for (const id of [
        "inspector",
        "script",
        "builder",
        "wallet",
        "verify",
        "bip38",
        "bip38-decrypt",
        "bip38-encrypt",
      ]) {
        await click(id + "-tab");
        say(
          "layout",
          id,
          await page.evaluate(async () => [
            document.documentElement.scrollWidth,
            window.innerWidth,
            (
              await window.axe.run(document, {
                runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
              })
            ).violations.map((v) => [
              v.id,
              v.nodes.length,
              v.nodes.slice(0, 2).map((n) => n.target),
            ]),
          ]),
        );
      }
    } catch (e) {
      say("layout incomplete", e.message.slice(0, 110));
      process.exitCode = 1;
    }
    try {
      await click("bip38-tab");
      await click("bip38-encrypt-tab");
      await fill("bip38-plain-keys", wif);
      for (const id of ["password", "repeat"]) await fill("bip38-encrypt-" + id, "Satoshi");
      await click("encrypt-bip38");
      await page.waitForFunction(
        () =>
          document.querySelector("#bip38-encrypt-result-list").textContent.length ||
          !document.querySelector("#bip38-encrypt-error").hidden,
        null,
        { timeout: 210000 },
      );
      const txt = await page.textContent("#bip38-encrypt-result-list");
      say(
        "BIP38",
        txt.includes(encrypted),
        txt.includes(address),
        !!(await page.isVisible("#bip38-encrypt-error")),
      );
    } catch (e) {
      say("encrypt incomplete", e.message.split("\n")[0]);
      process.exitCode = 1;
    }
    try {
      await click("wallet-tab");
      await fill("wallet-keys", keys.join("\n"));
      await fill("wallet-end-index", "1");
      await click("build-wallet");
      await page.waitForSelector("#wallet-results");
      const rowSel = "#wallet-address-rows";
      const state = () =>
        page.evaluate(() => [
          document.querySelector("#wallet-address-rows").getAttribute("aria-labelledby"),
          document.querySelectorAll("#wallet-address-rows input[type=checkbox]").length,
          !document.querySelector("#wallet-copy-all-displayed").disabled,
        ]);
      const addresses = [];
      for (const branch of ["receive", "change"]) {
        await click("wallet-" + branch + "-tab");
        const t = await page.innerText(rowSel);
        const found = t.match(/(?:[13X7][1-9A-HJ-NP-Za-km-z]{24,36}|bc1[a-z0-9]{30,70})/g) || [];
        say("rows", branch, await state(), found.length);
        addresses.push(...found);
      }
      for (const mode of ["basic", "advanced"]) {
        await click("wallet-mode-" + mode);
        for (const format of ["plain", "structured", "tsv"]) {
          await page.selectOption("#wallet-export-format", format);
          const [dl] = await Promise.all([
            page.waitForEvent("download"),
            click("wallet-download-selected"),
          ]);
          const raw = read(await dl.path(), "utf8");
          if (addresses.length !== 4 || !addresses.every((a) => raw.includes(a)))
            process.exitCode = 1;
          say(
            "save",
            mode,
            format,
            new Set(addresses).size,
            addresses.filter((a) => raw.includes(a)).length,
            raw.length,
          );
        }
      }
      await click("wallet-mode-basic");
      await page
        .locator("label")
        .filter({ has: page.locator("#wallet-receive-branch") })
        .click();
      await click("build-wallet");
      await page.waitForSelector("#wallet-results");
      say("only change", await state());
      await click("wallet-receive-tab");
      say("receive", await state());
      await click("wallet-change-tab");
      say("change", await state());
    } catch (e) {
      say("wallet incomplete", e.message.split("\n")[0]);
      process.exitCode = 1;
    }
    say("errors/external", errors, extern);
    await page.close();
  }
} finally {
  await browser.close();
}
