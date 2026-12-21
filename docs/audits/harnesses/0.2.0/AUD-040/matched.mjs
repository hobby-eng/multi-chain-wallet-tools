import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route(/^https?:/, (r) => r.abort());
  page.setDefaultTimeout(60000);
  await page.goto(pathToFileURL(resolve(process.argv[2])).href);
  const el = (s) => page.locator(s).first();
  const click = (s) => el(s).click();
  await el("#crypto-self-test-status.passed").waitFor({ timeout: 120000 });
  const phrase = "abandon ".repeat(11) + "about";
  await el("#coin").selectOption("dash");
  await el("#count").fill("1");
  await el("#mnemonic").fill(phrase);
  await click("#protocol-tabs [data-adapter-id=dash-identity-funding]");
  const address = await el("#address-list [data-copy-field=registrationAddress]").evaluate(
    (b) => b.parentElement.querySelector(".value").textContent,
  );
  await click("#recovery-backup-mode");
  await el("#matcher-seeds").fill(phrase);
  await el("#matcher-coin").selectOption("dash");
  await el("#matcher-addresses").fill(address);
  await el("#matcher-index-count").fill("1");
  await click("#run-wallet-matcher");
  await el("#wallet-matcher-results .secret-toggle").waitFor();
  console.log("public", await el("#wallet-matcher-status").innerText());
  await click("#wallet-matcher-results .secret-toggle");
  await el(".matcher-private-fields strong").waitFor();
  const labels = await page.locator(".matcher-private-fields strong").allTextContents();
  console.log(
    "fields",
    labels.length,
    "distinct labels",
    new Set(labels).size,
    "different keys",
    await page
      .locator(".matcher-private-fields code")
      .evaluateAll((nodes) => new Set(nodes.map((n) => n.textContent)).size),
  );
  if (labels.length !== new Set(labels).size) process.exitCode = 1;
  await click("#wallet-matcher-results .secret-toggle");
  await click("[data-recovery-tab][aria-controls=multisig-panel]");
  await el("#multisig-scheme").selectOption("bitcoin-p2tr-musig2");
  await el("#multisig-cosigners").fill(
    [
      phrase,
      "birth kingdom trash renew flavor utility donkey gasp regular alert pave layer",
      "enemy check owner stumble unaware debris suffer peanut good fabric bleak outside",
    ].join("\n"),
  );
  await el("#multisig-count").fill("1");
  await click("#run-multisig");
  await el("#multisig-results [data-copy-field=address]").waitFor();
  const path = await el("#multisig-summary .path").innerText();
  const aggregate = await el("#multisig-summary").evaluate((el) =>
    el.textContent.includes(")/0/*"),
  );
  console.log("path", path, "aggregate suffix", aggregate);
  if (path.includes("each cosigner") && aggregate) process.exitCode = 1;
} finally {
  await browser.close();
}
