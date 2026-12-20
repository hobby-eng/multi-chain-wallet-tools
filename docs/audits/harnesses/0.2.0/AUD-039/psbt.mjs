import { chromium, firefox } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readRpcPsbtCorpus } from "../../../apps/psbt-inspector/tests/rpc-psbt-corpus.ts";
import { readFileSync } from "node:fs";
const data = (c) => JSON.parse(readFileSync(new URL("./" + c + ".json", import.meta.url)));
function corpus(coin) {
  const file = coin + (coin === "bitcoin-cash" ? "-node" : "-core") + "-rpc-psbt.json";
  const f = readRpcPsbtCorpus(resolve("apps/psbt-inspector/tests/upstream/" + file));
  const result = { accepted: f.accepted.map((x) => x[1]), refused: f.refused.map((x) => x[1]) };
  if (coin !== "bitcoin-cash") {
    const spends = data(coin).spends.concat(coin === "bitcoin" ? data("tap") : []);
    for (const x of spends) {
      result.accepted.push(x.unsigned, ...x.parts);
      result[coin === "bitcoin" ? "accepted" : "refused"].push(x.v2);
    }
  }
  return result;
}
for (const [name, engine] of Object.entries({ chromium, firefox })) {
  const browser = await engine.launch();
  try {
    for (const edition of ["multi-chain", "dash-community"]) {
      const page = await browser.newPage();
      let external = 0,
        errors = 0;
      page.on("pageerror", () => errors++);
      await page.route("**/*", (r) => {
        if (/^https?:/.test(r.request().url())) {
          external++;
          return r.abort();
        }
        return r.continue();
      });
      await page.goto(
        pathToFileURL(
          resolve("dist/custom-builds/aud039-a3aafcc2/" + edition + "/psbt-inspector.html"),
        ).href,
        { timeout: 60000 },
      );
      await page.waitForFunction(
        () =>
          document
            .querySelector("#psbt-self-test-status")
            .textContent.toLowerCase()
            .includes("passed"),
        null,
        { timeout: 60000 },
      );
      for (const coin of edition === "multi-chain"
        ? ["bitcoin", "dash", "litecoin", "bitcoin-cash"]
        : ["dash"]) {
        const f = corpus(coin);
        await page.locator("#psbt-chain").selectOption(coin);
        for (const mode of ["accepted", "refused"]) {
          const list = f[mode];
          const mismatches = await page.evaluate(
            ({ list, accept }) => {
              const el = (id) => document.getElementById(id),
                input = el("psbt-input");
              const mismatches = [];
              list.forEach((v, i) => {
                input.value = v;
                input.dispatchEvent(new Event("input", { bubbles: true }));
                const retired = el("psbt-results").hidden && el("psbt-error").hidden;
                el("inspect-button").click();
                const shown =
                  !el("psbt-results").hidden && el("psbt-summary").textContent.length > 0;
                const refused = !el("psbt-error").hidden && el("psbt-error").textContent.length > 0;
                if (!retired || shown !== accept || refused === accept)
                  mismatches.push([i, retired, shown, refused]);
              });
              return mismatches;
            },
            { list, accept: mode === "accepted" },
          );
          console.log(
            JSON.stringify({
              name,
              edition,
              coin,
              mode,
              n: list.length,
              mismatches,
              errors,
              external,
            }),
          );
          if (mismatches.length || errors || external) process.exitCode = 1;
        }
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
