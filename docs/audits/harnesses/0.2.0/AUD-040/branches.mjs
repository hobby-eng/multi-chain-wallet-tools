import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route(/^https?:/, (r) => r.abort());
  page.setDefaultTimeout(24000);
  await page.goto(pathToFileURL(resolve(process.argv[2])).href, { timeout: 60000 });
  const el = (s) => page.locator(s).first();
  await el("#crypto-self-test-status.passed").waitFor({ timeout: 90000 });
  const phrase = "abandon ".repeat(11) + "about";
  await el("#count").fill("2");
  await el("#mnemonic").fill(phrase);
  await el("#protocol-tabs [data-adapter-id=dash-core]").click();
  await el("#address-list [data-copy-field=address]").waitFor();
  await el("#include-bip85").check();
  await el("#bip85-result").waitFor();
  await el("#open-bip85-wallet").click();
  await el("#bip85-wallet-coin").selectOption("dash");
  await el("#bip85-wallet-tabs [data-adapter-id=dash-core]").click();
  await el("#bip85-wallet-count").fill("2");
  await el("#bip85-wallet-include-change").check();
  await el("#derive-bip85-wallet").click();
  const first = el("#bip85-wallet-list [data-select-row]");
  const chooser = page.locator("#bip85-wallet-branch-tabs button");
  await first.waitFor();
  console.log("buttons", await chooser.allInnerTexts());
  const count = async () => page.locator("#bip85-wallet-list [data-select-row]:checked").count();
  console.log("receive initial", await count());
  await chooser.nth(1).click();
  console.log("change initial", await count());
  await chooser.nth(0).click();
  await first.uncheck();
  console.log("receive after", await count());
  await chooser.nth(1).click();
  const changed = await count();
  console.log("change after", changed);
  if (changed !== 2) process.exitCode = 1;
  await el("#bip85-index").fill("-1");
  await el("#include-bip85").uncheck();
  console.log(
    "hidden index",
    await el("#bip85-index").evaluate((f) => ({
      visible: !!f.offsetWidth,
      disabled: f.disabled,
      form: f.form?.id,
      valid: f.validity.valid,
      buttonForm: f.form === document.querySelector("#derive-button").form,
      invalid: [...(f.form?.elements ?? [])]
        .filter((e) => e.willValidate && !e.validity.valid)
        .map((e) => e.id),
    })),
  );
  await page.evaluate(() => {
    globalThis.validation = [];
    document.addEventListener("submit", () => globalThis.validation.push("submit"), true);
    document.addEventListener("invalid", (e) => globalThis.validation.push(e.target.id), true);
  });
  await el("#derive-button").click();
  const events = await page.evaluate(() => globalThis.validation);
  console.log("main action", events);
  if (!events.includes("submit") || events.includes("bip85-index")) process.exitCode = 1;
  await el("#recovery-backup-mode").click();
  await el("#matcher-seeds").fill(
    Array.from(
      { length: 50 },
      () => "test walk nut penalty hip pave soap entry language right filter choice\n" + phrase,
    ).join("\n"),
  );
  await el("#matcher-addresses").fill("XoJA8qE3N2Y3jMLEtZ3vcN42qseZ8LvFf5");
  await el("#matcher-index-count").fill("1");
  await page.evaluate(() => {
    const status = document.querySelector("#wallet-matcher-status");
    globalThis.cancellation = "";
    const observer = new MutationObserver(() => {
      if (/^Preparing \d+\/100/.test(status.textContent)) {
        observer.disconnect();
        globalThis.cancellation = status.textContent;
        document.querySelector("#cancel-wallet-matcher").click();
      }
    });
    observer.observe(status, { childList: true, subtree: true, characterData: true });
  });
  await el("#run-wallet-matcher").click();
  await page.waitForFunction(
    () => document.querySelector("#wallet-matcher-status").textContent === "Search cancelled.",
  );
  console.log(
    "matcher",
    await page.evaluate(() => globalThis.cancellation),
    await el("#wallet-matcher-status").innerText(),
  );
} finally {
  await browser.close();
}
