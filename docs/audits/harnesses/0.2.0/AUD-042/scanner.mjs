// Rehearse disposable public fixtures only. Never read a wallet, log a seed or forward traffic.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { entropyToMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { chromium, firefox } from "playwright";

const [engine, multi, , dash] = process.argv.slice(2);
const filter = process.env.CASES?.split(",");
const phrases = [16, 20, 24, 28, 32].map((n) => entropyToMnemonic(randomBytes(n), wordlist));
const suffix = randomBytes(9).toString("hex");
const passes = ["Aa ", "  space ", "prefix|", "café-", "Ａ字-"].map(
  (s, i) => s + suffix + (i === 1 ? "  " : ""),
);
const rows = phrases.map((words, i) => ({ words, pass: passes[i], line: i + 1 }));
const special = [
  rows[3],
  { words: "", pass: "skip-" + suffix },
  { words: phrases[0], pass: "" },
  { words: phrases[3], pass: passes[3].normalize("NFD") },
  { words: phrases[3], pass: passes[1] },
  { words: phrases[1], pass: passes[0] },
  { words: phrases[4], pass: "" },
].map((r, i) => ({ ...r, line: i + 1 }));
const privateValues = [...phrases, suffix];
function clean(text) {
  return !privateValues.some((str) => text.includes(str) || text.includes(encodeURIComponent(str)));
}
function oracle(inputs, paths) {
  const proc = spawnSync("python3", ["-B", fileURLToPath(new URL("oracle.py", import.meta.url))], {
    input: JSON.stringify(inputs.map((r) => ({ ...r, paths }))),
    encoding: "utf8",
  });
  assert.equal(proc.status, 0, "Reference calculator failed");
  return JSON.parse(proc.stdout).map((row) =>
    row.map((value, i) =>
      paths[i][1] === "evm"
        ? "0x" +
          Buffer.from(keccak_256(Buffer.from(value, "hex")))
            .toString("hex")
            .slice(-40)
        : value,
    ),
  );
}
const known = oracle(
  [{ words: "abandon ".repeat(11) + "about", pass: "" }],
  [
    ["m/44'/0'/0'/0/0", "44"],
    ["m/49'/0'/0'/0/0", "49"],
    ["m/84'/0'/0'/0/0", "84"],
    ["m/86'/0'/0'/0/0", "86"],
    ["m/44'/60'/0'/0/0", "evm"],
  ],
);
assert.deepEqual(known[0], [
  "1LqBGSKuX5yYUonjxT5qGfpUsXKYYWeabA",
  "37VucYSaXLCAsxYyAPfbSi9eh4iEcbShgf",
  "bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu",
  "bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr",
  "0x9858effd232b4033e47d90003d41ec34ecaeda94",
]);
console.log("PASS public controls BIP44/49/84/86 and EVM");
function pathsFor(coin, extra, hit, testnet) {
  const paths = [],
    type = testnet ? 1 : 5;
  const put = (prefix, n, kind = testnet ? "tdash" : "dash") => {
    for (let i = 0; i < n; i++) paths.push([prefix + "/" + i, kind]);
  };
  if (coin === "dash") {
    put("m/44'/" + type + "'/7'/0", hit ? 22 : 2);
    put("m/44'/" + type + "'/7'/1", 1);
    if (extra) {
      for (let b = 0; b < 2; b++) {
        put("m/7'/" + b, 1);
        put("m/9'/" + type + "'/4'/7'/" + b, 1);
      }
      put("m/9'/" + type + "'/3'/0'", 1);
    }
  } else if (coin === "bitcoin") {
    for (const purpose of ["44", "49", "84", "86"]) {
      put("m/" + purpose + "'/0'/7'/0", 2, purpose);
      put("m/" + purpose + "'/0'/7'/1", 1, purpose);
    }
  } else {
    put("m/44'/60'/7'/0", 2, "evm");
    put("m/44'/60'/8'/0", 1, "evm");
    put("m/44'/60'/0'", 2, "evm");
  }
  return paths;
}
function mock(expectedHits) {
  const seen = new Set(),
    nonces = new Set(),
    unexpected = new Set();
  let unsafe = false;
  const handle = async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname;
    if (!clean(req.url() + (req.postData() ?? "") + JSON.stringify(req.headers()))) unsafe = true;
    let json;
    if (req.method() === "OPTIONS") json = {};
    else if (["dashscan.pshenmic.dev", "testnet.dashscan.pshenmic.dev"].includes(url.hostname)) {
      if (path === "/status") json = { status: "ok" };
      if (path === "/blocks") json = { resultSet: [{ height: 7 }] };
      if (path === "/addresses/info")
        json = url.searchParams
          .get("addresses")
          .split(",")
          .map((address) => {
            seen.add(address);
            const balance = expectedHits.get(address) ?? "0";
            return { address, balance, txCount: balance === "0" ? 0 : 1 };
          });
      const addr = path.split("/")[2];
      if (path === "/address/" + addr && expectedHits.has(addr)) {
        const balance = expectedHits.get(addr);
        json = {
          address: addr,
          balance,
          txCount: 1,
          received: balance,
          sent: "0",
          firstSeenBlockTimestamp: null,
          lastSeenBlockTimestamp: null,
        };
      }
    } else if (url.hostname === "blockchain.info" && path === "/balance") {
      json = Object.fromEntries(
        url.searchParams
          .get("active")
          .split("|")
          .reverse()
          .map((a) => {
            seen.add(a);
            return [a, { final_balance: 0, n_tx: 0 }];
          }),
      );
    } else if (url.hostname === "blockchain.info" && path === "/multiaddr") {
      json = {
        addresses: url.searchParams
          .get("active")
          .split("|")
          .map((address) => {
            seen.add(address);
            return { address, final_balance: 0, n_tx: 0 };
          }),
      };
    } else if (
      url.hostname === "api.blockcypher.com" &&
      path.startsWith("/v1/btc/main/addrs/") &&
      path.endsWith("/balance")
    ) {
      json = path
        .split("/")
        .at(-2)
        .split(";")
        .map((address) => {
          seen.add(address);
          return { address, final_balance: 0, final_n_tx: 0 };
        });
    } else if (
      ["blockstream.info", "mempool.space"].includes(url.hostname) &&
      path.startsWith("/api/address/")
    ) {
      const address = path.split("/").at(-1);
      seen.add(address);
      const stats = { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 };
      json = { address, chain_stats: stats, mempool_stats: stats };
    } else if (url.hostname === "ethereum-rpc.publicnode.com") {
      const answer = ({ id, method, params }) => {
        if (method === "eth_getBalance") seen.add(params[0].toLowerCase());
        if (method === "eth_getTransactionCount") nonces.add(params[0].toLowerCase());
        return {
          id,
          jsonrpc: "2.0",
          result:
            { eth_chainId: "0x1", eth_blockNumber: "0x10", eth_call: "0x" + "00".repeat(32) }[
              method
            ] ?? "0x0",
        };
      };
      const body = req.postDataJSON();
      json = Array.isArray(body) ? body.map(answer).reverse() : answer(body);
    }
    if (json === undefined) {
      unexpected.add(url.hostname);
      return route.abort();
    }
    await route.fulfill({
      json,
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    });
  };
  return { seen, nonces, unexpected, handle, unsafe: () => unsafe };
}
async function exercise(
  browser,
  file,
  name,
  coin,
  input,
  { hit = false, testnet = false, extra = false, single = false, candidates = false } = {},
) {
  const selected = input.filter((r) => r.words),
    kinds = candidates ? ["bitcoin", "ethereum"] : [coin];
  const paths = kinds.flatMap((c) => pathsFor(c, extra, hit, testnet));
  const expected = oracle(selected, paths),
    all = new Set(expected.flat());
  const hits = new Map(hit ? expected.map((set, i) => [set[1], String(i + 1)]) : []);
  const control = oracle(
    selected.map((r) => ({ ...r, pass: "" })),
    paths.slice(0, 1),
  );
  for (const [i, row] of selected.entries())
    assert.equal(expected[i][0] === control[i][0], row.pass === "");
  if (input === special) assert.equal(expected[0][0], expected[2][0]);
  const context = await browser.newContext({ serviceWorkers: "block", acceptDownloads: true });
  const tap = mock(hits);
  await context.route(/^https?:/u, tap.handle);
  const page = await context.newPage();
  page.setDefaultTimeout(360000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  let stage = "open";
  try {
    await page.goto(pathToFileURL(file).href);
    const f = page.frames().find((item) => item.parentFrame() === page.mainFrame());
    const el = (s) => f.locator(s);
    await el("#start-recovery-scan").waitFor();
    if (await el("#recovery-coin").count()) await el("#recovery-coin").selectOption(coin);
    if (testnet) await el("#recovery-network").selectOption("testnet");
    stage = "config";
    if (coin === "dash") {
      for (const label of ["platform-addresses", "platform-identities", "shielded"])
        await el("#scan-" + label).uncheck();
      if (extra) {
        for (const label of ["legacy-core", "coinjoin", "provider-collateral"])
          await el("#scan-" + label).check();
        for (const label of [
          "legacy-core",
          "coinjoin-external",
          "coinjoin-internal",
          "provider-collateral",
        ])
          await el("#" + label + "-count").fill("1");
      }
    }
    if (candidates) {
      await el("#automatic-candidates").check();
      for (const field of await el("#candidate-coins input[value]").all()) {
        const value = await field.getAttribute("value");
        await field.setChecked(kinds.includes(value));
      }
    }
    await el("#recovery-account").fill("7");
    await el("#core-receive-count").fill("2");
    if (await el("#core-change-count").isVisible()) await el("#core-change-count").fill("1");
    stage = "input";
    if (single) {
      await el("#single-mnemonic").fill("\n" + input[0].words.replace(" ", "\n") + "\n");
      await el("#single-passphrase").fill(input[0].pass);
    } else {
      await el('[data-input-mode="batch"]').click();
      if (await el("#batch-concurrency").isVisible())
        await el("#batch-concurrency").selectOption("2");
      await el("#batch-mnemonics").fill(input.map((r) => r.words).join("\n"));
      await el("#batch-passphrases").fill(
        input
          .map((r) => r.pass)
          .join("\n")
          .replace(/\n$/u, ""),
      );
    }
    stage = "start";
    await el("#start-recovery-scan").click();
    stage = "scan";
    await f.waitForFunction(() => !document.getElementById("start-recovery-scan").disabled);
    if (await el("#recovery-error").isVisible()) {
      const note = await el("#recovery-error").innerText();
      console.log("message", clean(note) ? note.slice(0, 130) : "redacted");
      if (!(await el("#recovery-results").isVisible())) throw Error("Form refused");
    }
    await el("#recovery-results").waitFor({ timeout: 90000 });
    stage = "results";
    if (all.difference(tap.seen).size) {
      console.log(name, "warning state", await el(".wallet-state").allInnerTexts());
      const [partial] = await Promise.all([
        page.waitForEvent("download"),
        el("#export-recovery-json").click(),
      ]);
      const data = JSON.parse(readFileSync(await partial.path(), "utf8"));
      for (const result of data.results) {
        const sections = result.sections.filter(
          (s) => s.state !== "complete" && s.state !== "skipped",
        );
        for (const section of sections) {
          const categories = JSON.stringify(section).match(
            /time[ -]?out|timed out|cancelled|abort|unavailable|not found|unexpected|failed|network|invalid|not ready/giu,
          );
          console.log("Incomplete section", result.inputId, section.id, section.state, [
            ...new Set(categories),
          ]);
        }
      }
    }
    assert.equal(tap.unsafe(), false);
    assert.equal(tap.unexpected.size, 0);
    assert.equal(errors.length, 0);
    assert.equal(tap.seen.difference(all).size, 0, "Unexpected destination");
    assert.equal(all.difference(tap.seen).size, 0, "Missing destination");
    if (kinds.includes("ethereum"))
      assert.equal(
        tap.nonces.size,
        new Set(expected.flat().filter((a) => a.startsWith("0x"))).size,
      );
    for (const tab of await el(".recovery-result-tab:visible").all()) {
      await tab.click();
      assert.equal(await tab.getAttribute("aria-pressed"), "true");
      assert.equal(await el(".wallet-result").count(), selected.length);
    }
    if (!candidates) assert.equal(await el(".wallet-result").count(), selected.length);
    stage = "export";
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      el("#export-recovery-json").click(),
    ]);
    const text = readFileSync(await dl.path(), "utf8");
    assert.ok(clean(text));
    const report = JSON.parse(text);
    assert.equal(report.results.length, kinds.length * selected.length);
    for (const kind of kinds) {
      const results = report.results.filter((r) => r.coinId === kind);
      assert.equal(results.length, selected.length);
      for (const [i, row] of selected.entries()) {
        const result = candidates
          ? results[i]
          : results.find((r) => r.inputId === "seed-" + (i + 1));
        assert.ok(result);
        if (!single && !candidates) assert.ok(result.label.endsWith("source line " + row.line));
        if (kind === "dash") {
          const enabled = extra
            ? ["core", "legacyCore", "coinjoin", "providerCollateral"]
            : ["core"];
          assert.deepEqual(
            result.sections
              .filter((s) => s.state === "complete")
              .map((s) => s.id)
              .sort(),
            enabled.sort(),
          );
          assert.ok(
            result.sections.every(
              (s) => s.state === (enabled.includes(s.id) ? "complete" : "skipped"),
            ),
          );
        } else assert.ok(result.sections.every((s) => s.state === "complete"));
        if (hit) {
          const found = result.sections.find((s) => s.id === "core").findings;
          assert.equal(found.length, 1);
          assert.ok(found[0].title === expected[i][1] && found[0].balanceAtomic === String(i + 1));
          assert.ok(JSON.stringify(found[0]).includes(paths[1][0]));
        }
      }
    }
    console.log(
      "PASS",
      name,
      selected.length,
      "wallets",
      tap.seen.size,
      "addresses",
      report.results.length,
      "reports",
    );
  } catch (error) {
    process.exitCode = 1;
    const line = error.stack
      ?.split("\n")
      .find((l) => l.includes("scanner.mjs:"))
      ?.match(/scanner.mjs:\d+/u)?.[0];
    console.log(
      "FAIL",
      name,
      stage,
      error.name,
      line,
      "expected",
      all.size,
      "seen",
      tap.seen.size,
      error.name === "AssertionError"
        ? [
            typeof error.actual === "number" ? error.actual : "",
            typeof error.expected === "number" ? error.expected : "",
          ]
        : "",
      "other",
      tap.seen.difference(all).size,
      "unknown hosts",
      [...tap.unexpected].filter((s) => clean(s)),
      "page errors",
      errors.length,
    );
  } finally {
    await context.close();
  }
}
const browser = await { chromium, firefox }[engine].launch({ headless: true });
console.log(engine, browser.version());
try {
  for (const [edition, file] of [
    ["multi", multi],
    ["dash", dash],
  ]) {
    if (process.env.EDITION && process.env.EDITION !== edition) continue;
    const run = (id, ...args) =>
      !filter || filter.includes(id)
        ? exercise(browser, file, edition + "-" + id, ...args)
        : undefined;
    await run("funded", "dash", rows, { hit: true });
    await run("special", "dash", special, { extra: true });
    await run("wrapped", "dash", [rows[2]], { single: true, testnet: true });
    if (edition === "multi") {
      await run("btc", "bitcoin", rows);
      await run("eth", "ethereum", rows);
      await run("two", "bitcoin", rows, { candidates: true });
    }
  }
} finally {
  await browser.close();
}
