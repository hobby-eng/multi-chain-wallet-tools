import { chromium } from "playwright";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { CoinJoinPartialCase } from "../../../tooling/browser-cases/coinjoin-partial.mjs";
import { Bip85BlockCase } from "../../../tooling/browser-cases/bip85-block.mjs";
import { ClearButtonsCase } from "../../../tooling/browser-cases/clear-buttons.mjs";
import { WalletMatcherCase } from "../../../tooling/browser-cases/wallet-matcher.mjs";
import { SilentPaymentLifecycleCase } from "../../../tooling/browser-cases/silent-payment-lifecycle.mjs";
import { ResultExportLifecycleCase } from "../../../tooling/browser-cases/result-export-lifecycle.mjs";
import { ChildWalletLifecycleCase } from "../../../tooling/browser-cases/child-wallet-lifecycle.mjs";
import { SourceClipboardLifecycleCase } from "../../../tooling/browser-cases/source-clipboard-lifecycle.mjs";
class PaymentsAndExports {
  static async run(page) {
    await SilentPaymentLifecycleCase.run(page, false);
    await ResultExportLifecycleCase.run(page);
    await ChildWalletLifecycleCase.run(page, "dash");
    await SourceClipboardLifecycleCase.run(page, "abandon ".repeat(11) + "about");
  }
}
const browser = await chromium.launch();
try {
  for (const file of process.argv.slice(2)) {
    const multi = file.includes("/multi-chain-edition/");
    const cases = multi
      ? [WalletMatcherCase]
      : [
          CoinJoinPartialCase,
          Bip85BlockCase,
          PaymentsAndExports,
          ClearButtonsCase,
          WalletMatcherCase,
        ];
    for (const test of cases) {
      const page = await browser.newPage();
      await page.route(/^https?:/, (r) => r.abort());
      page.setDefaultTimeout(120000);
      try {
        await page.goto(pathToFileURL(resolve(file)).href);
        if (test === Bip85BlockCase) await test.run(page, "dash");
        else if (test === WalletMatcherCase) await test.run(page, multi);
        else await test.run(page);
        console.log("PASS", multi ? "multi" : "dash", test.name);
      } catch (error) {
        console.log(
          "INCOMPLETE",
          multi ? "multi" : "dash",
          test.name,
          error.name,
          error.message.includes("Timeout") ? "timeout" : "check",
          error.stack
            .split("\n")
            .filter((s) => s.includes("browser-cases/"))[0]
            ?.split("browser-cases/")[1],
        );
        process.exitCode = 1;
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
