// Render supported public inputs in the real offline builds. Log decisions and public labels only.
import { chromium, firefox } from "playwright";
import { readFileSync as read } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { HDKey } from "@scure/bip32";
import { DOGECOIN_PSBT } from "../../../apps/psbt-inspector/src/self-test-vectors-dogecoin.ts";

const [engine, ...paths] = process.argv.slice(2);
const browser = await { chromium, firefox }[engine].launch();

const keys = [1, 2].map(
  (i) =>
    HDKey.fromMasterSeed(new Uint8Array(32).fill(i)).derive("m/48'/0'/7'/2'").publicExtendedKey,
);
const say = (...a) => console.log(JSON.stringify(a));
try {
  for (const [i, file] of paths.entries()) {
    const coin = i ? "dash" : "bitcoin";
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      acceptDownloads: true,
    });
    page.setDefaultTimeout(180000);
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
      for (const str of ["1.0000000000000000001", "1", "2", ""]) {
        await fill("wallet-start-index", str);
        await click("build-wallet");
        say(
          "numeric",
          await page.inputValue("#wallet-start-index"),
          await page.isVisible("#wallet-results"),
          await state(),
        );
      }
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
