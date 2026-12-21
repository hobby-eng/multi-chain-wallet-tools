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
const [engine, html, dash, selective] = process.argv.slice(2);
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
  for (const file of [html, dash, selective]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.setDefaultTimeout(20000);
    page.on("pageerror", () => errors++);
    await page.route(/^https?:/, (r) => {
      extern++;
      return r.abort();
    });
    await page.goto(pathToFileURL(resolve(file)).href);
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
            .filter((l) => l.includes("visible.mjs"))
            .at(0)
            ?.split("visible.mjs:")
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
          if (action === "cases") {
            tab("inspector");
            let total = 0,
              wrong = [];
            for (const [bip, vectors] of Object.entries(data))
              for (const [i, v] of vectors.entries()) {
                const p = psbt("bitcoin", v.base64);
                total++;
                if (p.valid !== v.valid || (!v.valid && !p.error)) wrong.push([bip, i]);
              }
            return { total, wrong };
          }
          if (action === "details") {
            tab("inspector");
            return data.map(([coin, value]) => {
              const p = psbt(coin, value);
              return {
                ok: p.valid,
                summary: p.summary,
                flags: p.text.match(/.{0,10}modifiable.{0,95}/gi),
                nested: p.text.match(/.{0,22}(?:nested P2WPKH|P2WSH witness program).{0,45}/gi),
                decisions: p.text.match(/.{0,30}signer decides.{0,54}/gi),
                sighash: p.text.includes("SIGHASH_ALL"),
                bip: p.text.match(/.{0,13}BIP32 derivation.{0,38}/gi),
                relative: p.text.includes("Relative locktime"),
                weight: p.text.includes("Virtual size"),
                unit: p.text.includes("/byte"),
                unknown: p.text.match(/.{0,24}0x08.{0,38}/gi),
              };
            });
          }
          if (action === "fees") {
            tab("inspector");
            let n = 0,
              wrong = [];
            for (const [coin, items] of Object.entries(data))
              for (const [i, v] of items.entries()) {
                const p = psbt(coin, v);
                n++;
                const checked = [
                  p.valid,
                  p.text.includes("0.00200000 "),
                  p.text.includes("0.00199000 "),
                  p.text.includes("0.00001000 "),
                  p.text.includes("0.00120000 "),
                  p.text.includes("0.00079000 "),
                  p.text.includes("0.00100000 "),
                  p.text.includes("does not verify"),
                ];
                if (checked.includes(false)) wrong.push([coin, i, checked.map(Number).join("")]);
              }
            return { n, wrong };
          }
          if (action === "script") {
            tab("script");
            set("script-chain", data.coin);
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
          if (action === "wallet") {
            tab("wallet");
            set("wallet-chain", data.coin);
            set("wallet-network", data.network ?? "mainnet");
            set("wallet-wrapper", data.wrapper ?? "p2sh");
            set("wallet-required", data.m ?? 2);
            set("wallet-order", "bip67");
            set("wallet-start-index", data.start ?? 0);
            set("wallet-end-index", data.end ?? 1);
            set("wallet-receive-branch", data.receive ?? true);
            set("wallet-change-branch", data.change ?? true);
            set("wallet-keys", data.keys.join("\n"));
            click("build-wallet");
            const active = vis("wallet-results");
            if (!active) return { ok: false, error: txt("wallet-error") };
            const branches = vis("wallet-branch-tabs");
            const rows = () =>
              [...el("wallet-address-rows").querySelectorAll('input[type="checkbox"]')].length;
            const current = rows(),
              initial = txt("wallet-address-rows");
            if (branches) click("wallet-receive-tab");
            const r = rows(),
              copy = vis("wallet-copy-all-displayed") && !el("wallet-copy-all-displayed").disabled;
            const receive = txt("wallet-address-rows");
            if (branches) click("wallet-change-tab");
            const change = txt("wallet-address-rows");
            click("wallet-mode-advanced");
            return {
              ok: active,
              branches,
              current,
              r,
              copy,
              receive,
              change,
              initial,
              imp: txt("wallet-import-json"),
            };
          }
        },
        { action, data },
      );
    const script = (value, branch = 0, index = 0, coin = "bitcoin") =>
      ui("script", { value, branch, index, coin });
    if (file === selective) {
      const names = await page
        .locator("#script-chain")
        .evaluate((s) => [...s.options].filter((o) => !o.disabled).map((o) => o.value));
      const one = await script("raw(51)"),
        two = await script("raw(51)", 0, 0, "dogecoin"),
        three = await script("51", 0, 0, "dogecoin");
      check("selective decoder", one.ok && (!names.includes("dogecoin") || two.ok || three.ok), {
        names,
        bitcoin: one.ok,
        doge: [two.error, three.error],
      });
      await page.close();
      continue;
    }
    const full = file === html,
      coin = full ? "bitcoin" : "dash";
    if (full)
      await run("standard fixtures", async () => {
        const vectors = await ui("cases", cases);
        check("BIP vectors", vectors.wrong.length === 0, vectors);
        const finals = btc.finalizer[0];
        const v = await ui("details", [
          ["bitcoin-cash", bch.valid[3]],
          ["bitcoin-cash", bch.valid[4]],
          ["bitcoin", btc.valid[3]],
          ["bitcoin", finals.result],
          ["bitcoin", finals.finalize],
          ...[37, 38, 39, 40, 41].map((i) => ["bitcoin", btc.valid[i]]),
          ["dogecoin", DOGECOIN_PSBT.psbt],
        ]);
        check(
          "selected chain wording",
          v.every((p) => p.ok) && !v[0].nested && !v[1].nested && v[2].nested,
          { bch: [v[0].nested, v[1].nested], bitcoin: v[2].nested },
        );
        check("final script commentary", !v[3].decisions, {
          after: v[3].decisions,
          before: v[4].sighash,
          state: v[3].summary.slice(0, 196),
        });
        check("origin summary", !v[5].summary.includes("No BIP32 key origins"), {
          phrase: v[5].summary.slice(100, 300),
          output: v[5].bip,
        });
        const flags = v.slice(6, 10).map((x) => x.flags);
        check(
          "v2 flags",
          new Set(flags.slice(0, 3).map(JSON.stringify)).size === 3 &&
            flags[2].join().includes("SIGHASH_SINGLE"),
          { flags, unknown: v[9].unknown },
        );
        check(
          "Dogecoin units",
          v[10].ok && !v[10].relative && !v[10].weight && v[10].unit && v[3].weight,
          {
            relative: v[10].relative,
            weight: v[10].weight,
            byte: v[10].unit,
            bitcoinWeight: v[3].weight,
          },
        );
      });
    await run("fees", async () => {
      const amounts = {};
      for (const id of full ? ["bitcoin", "dash", "litecoin"] : ["dash"]) {
        const spends = local(id).spends.concat(id === "bitcoin" ? local("tap") : []);
        amounts[id] = spends.flatMap((s) => [
          s.unsigned,
          ...s.parts,
          ...(id === "bitcoin" ? [s.v2] : []),
        ]);
      }
      const fees = await ui("fees", amounts);
      check("fees", !fees.wrong.length, {
        n: fees.n,
        failed: fees.wrong.length,
        examples: fees.wrong.slice(0, 3),
      });
    });
    await run("descriptor results", async () => {
      const good = await script("51", 0, 0, coin),
        bad = await script("514c", 0, 0, coin);
      check("script reason", good.ok && !bad.ok && bad.error.includes("OP_PUSHDATA1"), {
        good: good.ok,
        reason: bad.error,
      });
      const a = await script("sh(multi(2," + X + "/<0;1>/*," + Y + "/<0;1>/*))", 0, 5, coin);
      await page.locator("#script-wildcard-index").fill("6");
      const stale = await page.locator("#script-results").isVisible();
      await page.locator("#script-wildcard-index").blur();
      check("index retires", a.ok && !stale, {
        loaded: a.ok,
        stale,
        afterBlur: await page.locator("#script-results").isVisible(),
      });
      if (!full) return;
      const same = "wsh(multi(2," + X + "/<0;1>/*," + X + "/0/*))";
      const first = await script(same, 0, 5),
        second = await script(same, 1, 5),
        explicit = await script(same.replace("<0;1>", "0"), 0, 5);
      const child = Buffer.from(HDKey.fromExtendedKey(X).derive("m/0/5").publicKey).toString("hex");
      check(
        "child key summary",
        first.ok && second.ok && explicit.ok && !/no duplicate keys/i.test(first.full),
        {
          states: [first.ok, second.ok, explicit.ok],
          same: first.asm === explicit.asm,
          different: first.asm !== second.asm,
          childCount: first.asm.split(child).length - 1,
          claims: [first, second, explicit].map((s) =>
            s.full.match(/.{0,16}duplicate keys.{0,18}/gi),
          ),
        },
      );
      const l = await script("wsh(and_v(v:older(144),or_i(pk(" + A + "),pk(" + B + "))))");
      const r = await script("wsh(or_i(and_v(v:older(144),pk(" + A + ")),pk(" + B + ")))");
      check("policy grouping", l.ok && r.ok && l.policy !== r.policy && /└|├/.test(l.tree), {
        ok1: l.ok,
        ok2: r.ok,
        text: [l, r].map((o) => o.policy.replace(/[0-9a-f]{66}/g, "KEY")),
        tree: l.tree?.replace(/[0-9a-f]{66}/g, "KEY").slice(0, 160),
        cardsDiffer: l.cards.join() != r.cards.join(),
      });
      const agg = await script("tr(musig(" + X + "," + Y + ")/<0;1>/*)", 1, 7);
      const fixed = await script("tr(musig(" + X + "," + Y + ")/1/7)");
      check(
        "aggregate path",
        agg.ok && fixed.ok && agg.asm === fixed.asm && !agg.full.includes("/<0;1>/7"),
        { same: agg.asm === fixed.asm, info: agg.full.match(/.{0,20}\/<0;1>\/7.{0,25}/g) },
      );
      const raw = await script("rawtr(" + A.slice(2) + ")"),
        plain = await script("raw(5120" + A.slice(2) + ")");
      check(
        "rawtr details",
        raw.ok &&
          plain.ok &&
          raw.full.includes("Script size") &&
          raw.full.includes("Witness program"),
        {
          same: raw.asm === plain.asm,
          metadata: [raw, plain].map((o) => [
            o.ok,
            o.full.includes("Witness program"),
            o.full.includes("Script size"),
          ]),
        },
      );
    });
    await run("policy bytes", async () => {
      for (const id of full
        ? ["bitcoin", "bitcoin-cash", "dash", "dogecoin", "litecoin"]
        : ["dash"]) {
        const items = local("policies-" + id),
          errors = [];
        for (const row of items) {
          const out = await ui("builder", row);
          const expected = [
            row.address,
            row.redeemScript,
            row.scriptPubKey,
            row.descriptor,
            row.mini,
            row.expression,
            row.requirement,
          ];
          const mismatch = out.vals
            .map((v, i) => (v !== expected[i] ? i : -1))
            .filter((i) => i >= 0);
          if (!out.ok || mismatch.length) errors.push([row.tag, mismatch, out.error.slice(0, 70)]);
          if (row.tag === "musig2")
            check("empty script copy", !out.copy, { empty: !out.vals[1], enabled: out.copy });
          if (row.tag === "p2tr-decaying-multisig" || row.tag === "p2sh-relative-blocks")
            show(row.tag, [row.expression, row.mini.slice(0, 24), row.requirement]);
        }
        check(id + " policy fields", !errors.length, {
          n: items.length,
          failed: errors.length,
          examples: errors.slice(0, 6),
        });
      }
      if (full) {
        const source = rows.find((o) => o.tag === "p2tr-custom-single").req;
        const out = await ui("builder", {
          req: { ...source, customMiniscript: "pkh(" + A.slice(2) + ")" },
        });
        check("pkh leaf", out.ok, { error: out.error });
      }
    });
    await run("wallet", async () => {
      const wallet = (extra) => ui("wallet", { coin, keys: [X, Y], ...extra });
      const both = await wallet({}),
        only = await wallet({ receive: false }),
        receive = await wallet({ change: false });
      check(
        "only change",
        both.ok && receive.ok && only.ok && (!only.branches || only.r > 0 || !only.copy),
        {
          both: both.r,
          only: only.r,
          canCopy: only.copy,
          initial: only.current,
          singleReceiveTabs: receive.branches,
        },
      );
      const blank = await wallet({ start: "" }),
        frac = await wallet({ start: "1.0000000000000000001" }),
        one = await wallet({ start: 1 }),
        invalid = await wallet({ start: 2 });
      check("range admission", !frac.ok && one.ok && !invalid.ok, {
        blankIsZero: blank.ok && blank.imp === both.imp,
        fractionIsOne: frac.ok && frac.imp === one.imp,
        reversed: invalid.ok,
      });
      for (const id of full ? ["bitcoin", "litecoin", "dash", "bitcoin-cash"] : ["dash"]) {
        const all = local("policies-" + id),
          exports = local("imports-" + id),
          wrong = [];
        for (const row of exports) {
          const ranged = row.tag.endsWith("-ranged"),
            wrapper = row.tag.split("-")[0];
          const pol = all.find((i) => i.tag === (ranged ? wrapper + "-hd-0" : row.tag));
          const o = await wallet({
            coin: id,
            network: pol.req.network,
            keys: ranged ? pol.accountXpubs : pol.req.publicKeys,
            wrapper,
            m: pol.req.required,
            start: 7,
            end: 7,
          });
          if (
            !o.ok ||
            o.imp !== row.json ||
            (ranged
              ? !o.receive.includes(row.addresses[0]) || !o.change.includes(row.addresses[1])
              : !o.initial.includes(row.address))
          )
            wrong.push([row.tag, o.error?.slice(0, 60), o.imp === row.json]);
        }
        check(id + " address and import", !wrong.length, {
          n: exports.length,
          wrong: wrong.slice(0, 5),
        });
      }
    });
    check("runtime", !extern && !errors, { extern, errors });
    await page.close();
  }
} finally {
  await browser.close();
}
