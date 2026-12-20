import { chromium, firefox } from "playwright";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const base = "dist/custom-builds/aud039-a3aafcc2/";
const file = (path) => readFileSync(path, "utf8");
const testKey = file("apps/psbt-inspector/tests/descriptor-normalized-forms.test.ts").match(
  /"([0-9a-f]{66})"/,
)[1];
import { stripTypeScriptTypes } from "node:module";
const Handoff = stripTypeScriptTypes(
  file("apps/key-derivation/src/ui/recovery-deriver-handoff.ts"),
  { mode: "strip" },
).replace("export class", "class");
const apps = {
  "key-derivation": ["crypto-self-test-status", "clear-all"],
  "psbt-inspector": ["psbt-self-test-status", "clear-all"],
  "activity-viewer": ["viewer-crypto-self-test-status", "clear-viewer"],
  "discovery-scanner": ["recovery-crypto-self-test-status", "clear-recovery"],
};
const axe = file("node_modules/.pnpm/axe-core@4.14.1/node_modules/axe-core/axe.min.js");
for (const [engine, driver] of Object.entries({ chromium, firefox })) {
  const browser = await driver.launch({ headless: true });
  for (const edition of ["multi-chain", "dash-community"])
    for (const [tool, [badge, clear]] of Object.entries(apps)) {
      const path = resolve(base + edition + "/" + tool + ".html");
      if (process.argv[2] && !tool.match(process.argv[2])) continue;
      const html = file(path);
      const r = {
        engine,
        version: browser.version(),
        edition,
        tool,
        sha256: createHash("sha256").update(html).digest("hex"),
        external: 0,
        errors: [],
        failed: [],
        views: [],
        actions: [],
      };
      const page = await browser.newPage({
        viewport: { width: 1280, height: 850 },
        acceptDownloads: false,
      });
      page.setDefaultTimeout(45000);
      page.on("pageerror", (e) => r.errors.push(e.name));
      await page.route("**/*", (route) => {
        if (/^https?:/.test(route.request().url())) {
          r.external++;
          return route.abort();
        }
        return route.continue();
      });
      const attempt = async (name, fn) => {
        try {
          await fn();
          r.actions.push(name);
        } catch (e) {
          r.failed.push([name, e.name, e.message.split("\n")[0].slice(0, 75)]);
          process.exitCode = 1;
        }
      };
      let scope = page;
      const loc = (s) => scope.locator(s);
      const click = async (s) => loc(s).click();
      const view = async (width, stage) => {
        await page.setViewportSize({ width, height: 850 });
        await scope.evaluate(
          () =>
            new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res()))),
        );
        r.views.push(
          await scope.evaluate((stage) => {
            const controls = [
              ...document.querySelectorAll("input,textarea,button,select,summary"),
            ].filter((x) => x.getClientRects().length);
            return {
              stage,
              w: innerWidth,
              overflow: document.documentElement.scrollWidth - innerWidth,
              visible: controls.length,
              offscreen: controls
                .filter((x) => x.getBoundingClientRect().right > innerWidth + 2)
                .map((x) => {
                  let a = x.parentElement;
                  while (
                    a &&
                    getComputedStyle(a).overflowX !== "auto" &&
                    getComputedStyle(a).overflowX !== "scroll"
                  )
                    a = a.parentElement;
                  return [x.tagName, x.className, a?.id ?? null, a?.className ?? null];
                })
                .slice(0, 8),
            };
          }, stage),
        );
      };
      try {
        await page.goto(pathToFileURL(path).href, { timeout: 40000 });
        if (tool === "discovery-scanner")
          scope = await (
            await page.locator("#recovery-secret-vault").elementHandle()
          ).contentFrame();
        await attempt("startup", async () => {
          await scope.waitForFunction(
            (id) => {
              const b = document.getElementById(id);
              return (
                b && !b.classList.contains("checking") && !/running|checking/i.test(b.textContent)
              );
            },
            badge,
            { timeout: 55000 },
          );
          r.start = await loc("#" + badge).innerText();
        });
        r.controls = await loc("input,textarea,button,select,summary").count();
        r.csp = await loc('meta[http-equiv="Content-Security-Policy" i]').count();
        await view(375, "initial");
        await view(1280, "initial");
        await attempt("help", async () => {
          const s = loc(
            "details.option-help>summary:visible,details.recovery-help>summary:visible",
          ).first();
          if (!(await s.count())) return void (r.help = "no visible match");
          await s.click();
          r.help = await s.evaluate((x) => x.parentElement.open);
          await page.keyboard.press("Escape");
          if (await s.evaluate((x) => x.parentElement.open)) await s.click();
        });
        if (tool === "key-derivation") {
          await attempt("handoff native field", async () => {
            r.native = await scope.evaluate(() => {
              const p = document.querySelector("#passphrase");
              p.value = "row1\nrow2";
              const stripped = p.value === "row1row2";
              p.value = "";
              return { stripped, type: p.type };
            });
          });
          await attempt("handoff component", async () => {
            r.transfer = await scope.evaluate(
              "(()=>{" +
                Handoff +
                ';const doc=document.implementation.createHTMLDocument();doc.body.append(document.querySelector("#mnemonic").cloneNode(),document.querySelector("#passphrase").cloneNode());const src=document.createElement("textarea");src.value="row1\\nrow2";new RecoveryDeriverHandoff(doc,()=>{}).use("fixture",src.value);return {matches:src.value===doc.querySelector("#passphrase").value,collapsed:doc.querySelector("#passphrase").value==="row1row2"}})()',
            );
          });
          await attempt("range and generation", async () => {
            if (await loc("#mode-advanced").isVisible()) await click("#mode-advanced");
            const range = () =>
              scope.evaluate(() =>
                ["start", "count", "path-preview"].map((id) => {
                  const e = document.getElementById(id);
                  return e.value ?? e.textContent.slice(0, 110);
                }),
              );
            r.initial = await range();
            for (const [sel, v] of [
              ["#start", "7"],
              ["#count", "3"],
            ]) {
              const x = loc(sel);
              if (await x.isVisible()) {
                await x.fill(v);
                await x.press("Tab");
              }
            }
            r.before = await range();
            r.words = [];
            for (const n of [12, 15, 18, 21, 24]) {
              const button = loc("#generate-" + n);
              await button.click();
              await scope.waitForFunction(
                (n) =>
                  document
                    .getElementById("word-count")
                    .textContent.trim()
                    .startsWith(String(n) + " "),
                n,
                { timeout: 45000 },
              );
              await scope.waitForFunction(() => !document.querySelector("#generate-12").disabled);
              r.words.push(n);
              if (n === 12) r.after = await range();
            }
            await view(375, "generated");
            await view(1280, "generated");
          });
          await attempt("recovery tab", async () => {
            await click("#recovery-backup-mode");
            await view(375, "recovery");
            await click("#derive-generate-mode");
          });
        }
        if (tool === "psbt-inspector") {
          await attempt("inspector panels", async () => {
            r.panels = [];
            for (const tab of ["script", "wallet", "verify", "bip38", "inspector", "builder"]) {
              const x = loc("#" + tab + "-tab");
              if (await x.isVisible()) {
                await x.click();
                r.panels.push([tab, await loc("#" + tab + "-panel").isVisible()]);
              }
            }
          });
          await attempt("builder", async () => {
            r.builder = await loc("#builder-chain option").evaluateAll((opts) =>
              opts.map((x) => x.value),
            );
            if (!r.builder.includes("bitcoin")) return;
            await loc("#builder-chain").selectOption("bitcoin");
            await loc("#policy-mode").selectOption("custom-miniscript");
            r.policy = [];
            for (const mode of ["p2wsh", "tapscript"]) {
              await loc("#custom-miniscript-context").selectOption(mode);
              for (const size of [32, 31, 33]) {
                const key = mode === "p2wsh" ? testKey : testKey.slice(2);
                await loc("#custom-miniscript").fill(
                  "and_v(v:pk(" + key + "),sha256(" + "11".repeat(size) + "))",
                );
                await click("#build-policy");
                r.policy.push({
                  mode,
                  size,
                  shown:
                    (await loc("#policy-address").isVisible()) &&
                    !!(await loc("#policy-address").textContent()).trim(),
                  error: await loc("#builder-error").isVisible(),
                  literal: (await loc("#policy-miniscript-asm").textContent()).includes(
                    "11".repeat(size),
                  ),
                });
              }
            }
            await view(375, "policy");
            await view(1280, "policy");
          });
        }
        if (tool === "activity-viewer")
          await attempt("query modes", async () => {
            for (const m of ["batch", "single"]) {
              const x = loc("[data-query-mode=" + m + "]");
              await x.click();
              r[m] = await x.getAttribute("aria-checked");
              await view(375, m);
            }
          });
        if (tool === "discovery-scanner")
          await attempt("source modes", async () => {
            for (const m of ["public", "seed"]) {
              await click("#" + m + "-source-tab");
              r[m] = await loc(
                "#" + (await loc("#" + m + "-source-tab").getAttribute("aria-controls")),
              ).isVisible();
              await view(375, m);
            }
            for (const m of ["batch", "single"]) {
              const x = loc("[data-input-mode=" + m + "]");
              await x.click();
              r[m] = await x.getAttribute("aria-checked");
            }
          });
        await page.setViewportSize({ width: 1280, height: 850 });
        await attempt("clear", async () => {
          await click("#" + clear);
          r.empty = await scope.evaluate(() =>
            [
              "mnemonic",
              "passphrase",
              "single-mnemonic",
              "single-passphrase",
              "custom-miniscript",
            ].every((id) => !document.getElementById(id)?.value),
          );
        });
        if (engine === "chromium")
          await attempt("axe diagnostic after clear", async () => {
            r.axe = await scope.evaluate(
              axe +
                '\n; (async()=>{const result=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}});return result.violations.map(v=>[v.id,v.impact,v.nodes.length,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary?.slice(0,240)])])})()',
            );
          });
      } catch (e) {
        r.failed.push(["page", e.name]);
        process.exitCode = 1;
      } finally {
        await page.close();
        console.log(JSON.stringify(r));
      }
    }
  await browser.close();
}
