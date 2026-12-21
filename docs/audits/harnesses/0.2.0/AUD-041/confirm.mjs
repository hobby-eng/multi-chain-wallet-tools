// Render supported public inputs in the real offline builds. Log decisions and public labels only.
import { chromium, firefox } from "playwright";
import { readFileSync as read } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { HDKey } from "@scure/bip32";
import { DOGECOIN_PSBT } from "../../../apps/psbt-inspector/src/self-test-vectors-dogecoin.ts";
const local = (name) => JSON.parse(read(new URL(name + ".json", import.meta.url)));
const fixture = (name) => JSON.parse(read("apps/psbt-inspector/tests/" + name + ".json"));
const btc = fixture("upstream/bitcoin-core-rpc-psbt"),
  bch = fixture("upstream/bitcoin-cash-node-rpc-psbt");
const cases = fixture("independent-audit/official-vectors").psbt;
const [engine, html] = process.argv.slice(2);
const browser = await { chromium, firefox }[engine].launch();
const show = (name, info) => console.log(JSON.stringify([name, info]));
const check = (id, result, info = {}) => {
  show(id, { ok: !!result, ...info });
  if (!result) process.exitCode = 1;
};
const rows = local("policies-bitcoin");
const [A, B, C] = rows.find((r) => r.tag === "p2sh-2of3").req.publicKeys;
const [X, Y] = [1, 2].map(
  (i) =>
    HDKey.fromMasterSeed(new Uint8Array(32).fill(i)).derive("m/48'/0'/7'/2'").publicExtendedKey,
);

let extern = 0,
  errors = 0;
try {
  for (const file of [html]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.setDefaultTimeout(180000);
    page.on("pageerror", () => errors++);
    await page.route(/^https?:/, (r) => {
      extern++;
      return r.abort();
    });
    await page.goto(pathToFileURL(resolve(file)).href, { timeout: 180000 });
    await page.waitForFunction(() =>
      /passed/i.test(document.querySelector("#psbt-self-test-status").textContent),
    );
    show("file", [engine, browser.version(), file]);
    const run = async (name, action) => {
      try {
        await action();
      } catch (e) {
        check(name, false, {
          incomplete: e.message.split("\n")[0],
          line: e.stack
            .split("\n")
            .filter((l) => l.includes("confirm.mjs"))
            .at(0)
            ?.split("confirm.mjs:")
            .at(-1),
        });
      }
    };
    const ui = async (action, data = {}) =>
      page.evaluate(
        ({ action, data }) => {
          const el = (id) => document.getElementById(id),
            txt = (id) => el(id)?.textContent ?? "",
            vis = (id) => !!el(id)?.getClientRects()?.length;
          const set = (id, val, change = true) => {
            const node = el(id);
            if (!node) return;
            if (typeof val === "boolean") node.checked = val;
            else node.value = val;
            node.dispatchEvent(new Event("input", { bubbles: true }));
            if (change) node.dispatchEvent(new Event("change", { bubbles: true }));
          };
          const click = (id) => el(id).click(),
            tab = (id) => click(id + "-tab");
          const psbt = (chain, input) => {
            set("psbt-chain", chain);
            set("psbt-input", input);
            click("inspect-button");
            return {
              text: txt("psbt-results"),
              summary: txt("psbt-summary"),
              valid: vis("psbt-results"),
              error: txt("psbt-error"),
            };
          };
          if (action === "script") {
            tab("script");
            set("script-chain", data.coin);
            set("script-network", data.network ?? "mainnet");
            set("script-branch", data.branch ?? 0);
            set("script-wildcard-index", data.index ?? 0);
            set("script-input", data.value);
            click("decode-script");
            const shown = vis("script-results");
            return {
              ok: shown,
              error: txt("script-error"),
              policy: txt("script-policy"),
              tree: document.querySelector(".policy-tree")?.textContent,
              full: txt("script-results"),
              asm: txt("script-asm"),
              cards: [...document.querySelectorAll(".descriptor-path-card")].map(
                (c) => c.innerText,
              ),
            };
          }
          if (action === "builder") {
            tab("builder");
            const req = data.req;
            set("builder-wrapper", "p2sh");
            set("policy-mode", "locked-multisig");
            set("builder-chain", req.chain);
            set("builder-network", req.network);
            set("builder-wrapper", req.bitcoinWrapper);
            set("policy-mode", req.mode ?? "locked-multisig");
            set("builder-key-order", req.keyOrder);
            set("public-keys", req.publicKeys.join("\n"));
            set("required-signatures", req.required);
            set("lock-kind", req.lockKind);
            set("time-unit", "seconds");
            set("lock-value", req.lockValue);
            set("recovery-public-key", req.recoveryPublicKeys?.join("\n") ?? "");
            set("recovery-required", req.recoveryRequired ?? 1);
            set("emergency-public-keys", req.emergencyPublicKeys?.join("\n") ?? "");
            set("emergency-required", req.emergencyRequired ?? 1);
            set("second-lock-kind", req.secondLockKind ?? "height");
            set("second-lock-value", req.secondLockValue ?? 0);
            set("htlc-hash-kind", "sha256");
            set("htlc-hash-digest", req.hashDigest ?? "");
            set("custom-miniscript-context", req.customContext ?? "p2wsh");
            set("custom-miniscript", req.customMiniscript ?? "");
            click("build-policy");
            const vals = [
              "policy-address",
              "redeem-script",
              "policy-script-pubkey",
              "policy-descriptor",
              "policy-miniscript",
              "policy-expression",
              "policy-requirement",
            ].map(txt);
            return {
              ok: vis("policy-results"),
              vals,
              error: txt("builder-error"),
              copy: !!el("redeem-script").parentElement.querySelector("button:not(:disabled)"),
            };
          }
        },
        { action, data },
      );
    const script = (value, branch = 0, index = 0, coin = "bitcoin") =>
      ui("script", { value, branch, index, coin });

    const click = (id) => page.click("#" + id),
      fill = (id, val) => page.fill("#" + id, val);
    if (file === html) {
      await run("proofs", async () => {
        await click("verify-tab");
        for (const row of local("proofs"))
          for (const suffix of ["", "!"]) {
            await fill("verify-address", row.address);
            await fill("verify-message", row.message + suffix);
            await fill("verify-signature", row.proof);
            await click("verify-message-button");
            await page.waitForFunction(() =>
              ["verify-results", "verify-error"].some(
                (id) => !!document.getElementById(id).getClientRects().length,
              ),
            );
            show("proof", [
              suffix,
              await page.innerText("#verify-validity"),
              await page.innerText("#verify-format"),
              (await page.innerText("#verify-error")).slice(0, 92),
            ]);
          }
      });
      await run("display", async () => {
        await click("inspector-tab");
        for (const [coin, value] of [
          ["bitcoin-cash", bch.valid[3]],
          ["bitcoin-cash", bch.valid[4]],
          ["bitcoin", btc.finalizer[0].result],
          ...btc.valid.slice(37, 42).map((v) => ["bitcoin", v]),
        ]) {
          await page.selectOption("#psbt-chain", coin);
          await fill("psbt-input", value);
          await click("inspect-button");
          show(
            "visible",
            await page.evaluate(() => {
              const el = document.querySelector("#psbt-results"),
                read = () =>
                  el.innerText.match(
                    /.{0,12}(?:nested P2WPKH|P2WSH witness program|signer decides|No BIP32 key origins|BIP32 derivation|modifiable|SIGHASH_SINGLE|undefined bits).{0,45}/gi,
                  );
              const before = read();
              for (const d of el.querySelectorAll("details")) d.open = true;
              return [before, read()];
            }),
          );
        }
      });
      await run("outputs", async () => {
        const key = A.slice(2),
          nums = "50929b74c1a04954b78b4b6035e97a5e078a5a0f28ec96d547bfee9ace803ac0";
        for (const fn of ["pk", "pkh"]) {
          const r = await ui("script", {
            coin: "bitcoin",
            network: "regtest",
            value: "tr(" + nums + "," + fn + "(" + key + "))",
          });
          show("regtest", [fn, r.ok, r.full.match(/bcrt1\w{58,64}/)?.[0], r.error]);
        }
        const [u, v] = read(
          "apps/psbt-inspector/tests/descriptor-normalized-forms.test.ts",
          "utf8",
        ).match(/xpub\w+/g);
        const z = await script("wsh(sortedmulti(2," + u + "/*," + v + "/0/0/*))#87lt25es", 0, 1);
        show("suffix", [
          z.ok,
          z.full.includes("bc1qwwv347h8wnth9pxdw40y9mvqn85vuf5gm52j3jm8yj42hk43g0asc7qtgk"),
          z.full.includes("/0/0/*"),
        ]);
        for (const v of ["51", "5202abcd", "6002abcd"]) {
          const r = await script("raw(" + v + ")");
          show("witness", [v, r.ok, r.full.match(/Witness (?:version|program).{0,12}/gi)]);
        }
        const t = await script(
          "tr(" + key + ",{pk(" + B.slice(2) + "),{pk(" + C.slice(2) + "),pk(" + key + ")}})",
        );
        show("tree", [t.ok, t.tree, t.error]);
        const mu = await ui(
          "builder",
          rows.find((o) => o.tag === "musig2"),
        );
        show("musig", [
          mu.ok,
          await page.locator("#redeem-script").locator("..").locator("button").isVisible(),
        ]);
        let valid = 0,
          cleared = 0,
          refused = 0;
        for (const context of ["p2wsh", "tapscript"])
          for (const fn of ["sha256", "hash256", "ripemd160", "hash160"]) {
            const expr = (n) =>
              "and_v(v:pk(" +
              (context === "p2wsh" ? A : key) +
              ")," +
              fn +
              "(" +
              "11".repeat((fn.endsWith("256") ? 32 : 20) + n) +
              "))";
            const req = rows.find(
              (o) => o.tag === (context === "p2wsh" ? "p2wsh" : "p2tr") + "-custom-single",
            ).req;
            for (const shift of [-1, 1]) {
              const good = await ui("builder", { req: { ...req, customMiniscript: expr(0) } });
              valid += Number(good.ok && !!good.vals[0] && !!good.vals[3]);
              await fill("custom-miniscript", expr(shift));
              cleared += Number(!(await page.isVisible("#policy-results")));
              await click("build-policy");
              refused += Number(
                !(await page.isVisible("#policy-results")) &&
                  (await page.isVisible("#builder-error")),
              );
            }
          }
        show("hashlock", [valid, cleared, refused]);
      });
    }
    show("runtime", [errors, extern]);
    await page.close();
  }
} finally {
  await browser.close();
}
