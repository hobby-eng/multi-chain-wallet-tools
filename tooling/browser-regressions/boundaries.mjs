import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { pathToFileURL } from "node:url";
import { BrowserHarness } from "./host.mjs";
const { open, fullSelfTestPasses, artifact, root, storageSnapshot } = BrowserHarness;
import { BrowserFixtures } from "./fixtures.mjs";
import { passedChecks, recordSelfTestEvents } from "../self-test-events.mjs";
import UNLISTED_TRANSPORTS from "../../packages/network-boundary/src/unlisted-transports.json" with { type: "json" };
import { SELF_TEST_TEXT } from "../../packages/shared-ui/src/passport-self-test.ts";
const { mnemonic } = BrowserFixtures;

/**
 * Presses the full self-test of `scope`, the page or the frame that holds the tool, whose elements
 * carry the ids after `prefix`, and checks that it passes, that its "Full:" line says so and that
 * its folded results open when their line is pressed. Returns the checks it announced.
 */
async function fullSelfTest(page, scope, prefix) {
  await scope.locator(`#${prefix}full-self-test`).click();
  await fullSelfTestPasses(scope, `#${prefix}full-self-test-status`);
  assert.match(
    await scope.locator(`#${prefix}full-self-test-summary`).innerText(),
    /^Full: [\d,]+ passed · /u,
  );
  const results = scope.locator(`#${prefix}full-self-test-results`);
  assert.equal(await results.getAttribute("open"), null, `${prefix}full results stay folded`);
  await results.locator("summary").click();
  assert.notEqual(await results.getAttribute("open"), null, `${prefix}full results open`);
  return passedChecks(page, "full");
}

/**
 * Checks a tool without slower checks: its full self-test ran each startup check again, a row for
 * each in its table, and the note under the table says so.
 */
async function startupChecksAgain(page, scope, prefix, full) {
  const sorted = (checks) => [...checks].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(sorted(full), sorted(await passedChecks(page, "startup")));
  assert.equal(
    await scope.locator(`#${prefix}full-self-test-result tbody tr`).count(),
    full.length,
  );
  assert.equal(
    await scope.locator(`#${prefix}full-self-test-result p.field-note`).innerText(),
    SELF_TEST_TEXT.startupChecksOnly,
  );
}

async function selfTests(context, profile, run) {
  // The pages list no check; each passed stage names its checks in an event (self-test-events.mjs).
  await recordSelfTestEvents(context);
  const deriver = await open(context, profile, "key-derivation", run);
  const fullResult = (await fullSelfTest(deriver, deriver, "")).join("\n");
  assert.match(fullResult, /BIP38/u);
  // TON's phrase key, 100,000 PBKDF2 rounds, is checked in the full self-test only.
  if (profile.id === "multi-chain") assert.match(fullResult, /TON phrase key/u);
  else assert.doesNotMatch(fullResult, /TON/u);
  // The table of the full self-test's results has a row for each check, under its heading row.
  assert.equal(
    await deriver.locator("#full-self-test-result tbody tr").count(),
    (await passedChecks(deriver, "full")).length,
  );
  const startupChecks = (await passedChecks(deriver, "startup")).join("\n");
  assert.match(startupChecks, /BIP85/u);
  // Each signing coin has a startup known answer; Dash Community has Dash's only.
  for (const name of [
    "Litecoin compact",
    "Dogecoin compact",
    "Bitcoin Cash compact",
    "Zcash compact",
    "Ethereum personal_sign",
    "Ethereum Classic personal_sign",
    "Tron signMessageV2",
    "Solana signMessage and off-chain",
    "Stellar SEP-53",
    "NEAR NEP-413",
    "TON Connect signData",
    "Cosmos ADR-036",
    "Injective ADR-036 and EIP-191",
    "Hedera HIP-820",
    "Cardano CIP-30 signData",
  ]) {
    const check = new RegExp(`${name} message signature`, "u");
    if (profile.id === "multi-chain") assert.match(startupChecks, check);
    else assert.doesNotMatch(startupChecks, check);
  }
  // The decoy texts of a SeedQR hidden in a decoy QR have startup known answers in both editions.
  assert.match(startupChecks, /Decoy QR texts: vCard and Wi-Fi escaping/u);
  // MnemoCode's run in the full self-test carries the hidden SeedQR's check of both editions.
  assert.match(fullResult, /MnemoCode: Hidden SeedQR/u);

  const inspector = await open(context, profile, "psbt-inspector", run);
  assert.notEqual((await passedChecks(inspector, "startup")).length, 0);
  await fullSelfTest(inspector, inspector, "psbt-");

  const scanner = await open(context, profile, "discovery-scanner", run);
  const scannerChecks = (await passedChecks(scanner, "startup")).join("\n");
  assert.match(scannerChecks, /Candidate list import/u);
  // Watch-only discovery screens its inputs with the guard, so its known answers run too.
  assert.match(scannerChecks, /Public-input guard refuses/u);
  // The Scanner's full self-test runs in its vault, which holds the page.
  const vault = await (
    await scanner.locator("#recovery-secret-vault").elementHandle()
  ).contentFrame();
  const scannerFull = await fullSelfTest(scanner, vault, "recovery-");
  await startupChecksAgain(scanner, vault, "recovery-", scannerFull);

  const viewer = await open(context, profile, "activity-viewer", run);
  const viewerChecks = (await passedChecks(viewer, "startup")).join("\n");
  assert.match(viewerChecks, /Public-input guard/u);
  if (profile.id === "multi-chain")
    assert.match(
      await viewer.locator("#viewer-address-self-test-summary").textContent(),
      /^Address checks: \d+ passed$/u,
    );
  // The Viewer's full self-test runs its Orchard vector in the lookup field's frame again, and the
  // address checks in the Multi-Chain Edition.
  const viewerFull = await fullSelfTest(viewer, viewer, "viewer-");
  await startupChecksAgain(viewer, viewer, "viewer-", viewerFull);
  assert.match(viewerFull.join("\n"), /Dash Orchard ZIP-32 fixed vector/u);
  run.checks.push(
    "Self-tests: the full self-test of every tool passes and folds its results open (the Scanner's in its vault, the Scanner's and Viewer's the startup checks again); Scanner candidate lists and Viewer public-input guard and address checks at start",
  );
}

async function selfTestFailure(context, profile, run) {
  await context.addInitScript(() => {
    globalThis.crypto.getRandomValues = (array) => array.fill(7);
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", (error) => run.pageErrors.push(String(error)));
  const path = artifact(profile, "key-derivation");
  run.artifacts[relative(root, path)] = createHash("sha256")
    .update(readFileSync(path))
    .digest("hex");
  await page.goto(pathToFileURL(path).href);
  await page.locator("#crypto-self-test-status.failed").waitFor();
  // The failed check is named in red under the grid and in the Self-test cell, nothing else.
  assert.equal(await page.locator("#crypto-self-test-details").isVisible(), true);
  for (const selector of ["#crypto-self-test-details", "#self-test-summary"])
    assert.equal(
      await page.locator(selector).textContent(),
      // RANDOMNESS_CHECK of apps/key-derivation/src/ui/startup-self-test.ts.
      "Failed: Web Crypto randomness health",
      selector,
    );
  const closed = ["#derive-button", "#derive-bip85", "#full-self-test"];
  if (profile.id === "multi-chain") closed.push("#derive-silent-payment");
  for (const selector of closed)
    assert.equal(await page.locator(selector).isDisabled(), true, `${selector} stays closed`);
  // A complete phrase starts no BIP85 derivation by itself either.
  await page.locator("#mnemonic").fill(mnemonic);
  await page.locator("#include-bip85").check();
  await page.waitForTimeout(1000);
  assert.equal(await page.locator("#bip85-output").evaluate((field) => field.value), "");
  assert.equal(await page.locator("#bip85-result").isHidden(), true);
  run.checks.push(
    "A failed startup self-test keeps Generate, BIP85, Silent Payments and the full self-test closed",
  );
}

/** The unlisted host every networked scope must refuse before asking it. */
const UNLISTED_PROBE = "https://browser-regression.invalid/probe";
/** A provider origin that every Dash allowlist lists, which the test answers with a redirect. */
const LISTED_PROBE = "https://dashscan.pshenmic.dev/probe";
/** The name the Scanner's shell gives its Network Worker (apps/discovery-scanner/src/shell.ts). */
const NETWORK_WORKER_NAME = "wallet-discovery-public-network";

/**
 * The scopes of `tool`'s page whose policy the case checks: the page, and the frame it builds for
 * secrets (the Scanner's vault, a Dash Viewer's Orchard boundary), sandboxed with scripts only.
 */
async function boundaryScopes(page, tool) {
  const scopes = [page];
  const frame = {
    "discovery-scanner": "#recovery-secret-vault",
    "activity-viewer": "#viewer-orchard-boundary",
  }[tool];
  if (frame !== undefined && (await page.locator(frame).count()) > 0) {
    assert.equal(await page.locator(frame).getAttribute("sandbox"), "allow-scripts");
    scopes.push(page.frameLocator(frame));
  }
  return scopes;
}

/**
 * The network probes of a networked scope, run where its code runs (a worker here; the same in a
 * page's probeDocument): `unlisted`, a host its allowlist refuses before the request, and `listed`,
 * an origin that answers with a redirect, which must fail rather than be followed, each by its
 * refusal's code or name ("followed" when the fetch went through); and which of `transports`, the
 * list the allowlist's module removes, the realm or its navigator still holds.
 */
async function networkProbes({ unlisted, listed, transports }) {
  const refusalOf = async (url) => {
    try {
      await fetch(url);
      return "followed";
    } catch (error) {
      return error?.code ?? error?.name ?? String(error);
    }
  };
  return {
    unlisted: await refusalOf(unlisted),
    listed: await refusalOf(listed),
    transports: transports.filter(
      (name) => name in self || (self.navigator !== undefined && name in self.navigator),
    ),
  };
}

/**
 * Probes a page or frame (`scope`) from inside: injected script and style must not run, its own
 * hashed style applies, its fetch refuses an unlisted host (and, where `listed` is given, a listed
 * origin's redirect), a frame cannot read its parent, and every refusal is a CSP violation.
 */
function probeDocument(scope, listed) {
  const probes = { unlisted: UNLISTED_PROBE, listed, transports: UNLISTED_TRANSPORTS };
  return scope.locator("body").evaluate(async (_body, urls) => {
    const violations = [];
    document.addEventListener("securitypolicyviolation", (event) =>
      violations.push(event.effectiveDirective),
    );
    const injectedScriptRuns = () => {
      const script = document.createElement("script");
      script.textContent = "window.__browserRegressionInlineExecuted = true";
      document.head.append(script);
      script.remove();
      return window.__browserRegressionInlineExecuted === true;
    };
    // Injected style, as an element or an attribute, has no hash and does not apply.
    const injectedStyleApplies = () => {
      const style = document.createElement("style");
      style.textContent = "body { outline: 7px solid rgb(1, 2, 3); }";
      document.head.append(style);
      const marked = document.createElement("div");
      marked.setAttribute("style", "outline: 7px solid rgb(1, 2, 3);");
      document.body.append(marked);
      const applied =
        getComputedStyle(document.body).outlineWidth === "7px" ||
        getComputedStyle(marked).outlineWidth === "7px";
      style.remove();
      marked.remove();
      return applied;
    };
    // A deliberate copy of networkProbes' fetch probe: evaluate() serializes this function alone,
    // so it cannot call one outside it. The transports' names come in as data, from the one list.
    const refusalOf = async (url) => {
      try {
        await fetch(url);
        return "followed";
      } catch (error) {
        return error?.code ?? error?.name ?? String(error);
      }
    };
    const transportsLeft = () =>
      urls.transports.filter((name) => name in window || name in navigator);
    const parentReadable = () => {
      if (window === window.parent) return null;
      try {
        Reflect.get(window.parent.document, "body");
        return true;
      } catch {
        return false;
      }
    };
    // The page's own style element, authorized by its hash, applies.
    const ownStyles = document.styleSheets.length;
    const inlineExecuted = injectedScriptRuns();
    const injectedStyleApplied = injectedStyleApplies();
    const fetchRefusal = await refusalOf(urls.unlisted);
    const listedRefusal = urls.listed === null ? null : await refusalOf(urls.listed);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const readable = parentReadable();
    return {
      inlineExecuted,
      ownStyles,
      injectedStyleApplied,
      fetchAllowed: fetchRefusal === "followed",
      fetchRefusal,
      listedRefusal,
      transports: transportsLeft(),
      violations,
      parentBlocked: readable === null ? null : !readable,
    };
  }, probes);
}

/**
 * Checks one scope of a tool page: its policy, its in-page probes, and that it stored nothing.
 * `networked` scopes keep connect-src https: and refuse unlisted hosts in their fetch allowlist.
 */
async function checkScope(scope, index, tool, run) {
  const networked = index === 0 && ["discovery-scanner", "activity-viewer"].includes(tool);
  const csp = await scope
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute("content");
  assert.match(csp, networked ? /connect-src https:/ : /connect-src 'none'/);
  assert.doesNotMatch(csp, /'unsafe-inline'/);
  assert.match(csp, /style-src 'sha256-/);
  const before = await storageSnapshot(scope, run);
  // Every canonical Viewer has Dash, so its page holds the fetch allowlist; the Scanner's outer page
  // refuses every URL. A provider origin of the allowlist that answers with a redirect shows that
  // the redirect fails instead of being followed.
  const listed = index === 0 && tool === "activity-viewer" ? LISTED_PROBE : null;
  const result = await probeDocument(scope, listed);
  assert.equal(result.inlineExecuted, false, "Unhashed injected script executed");
  assert.equal(result.ownStyles, 1, "The page's hashed style element did not apply");
  assert.equal(result.injectedStyleApplied, false, "Unhashed injected style applied");
  assert.ok(result.violations.some((value) => value.startsWith("style-src")));
  // The networked pages keep connect-src https:, but their fetch refuses an unlisted host before
  // the request; elsewhere the CSP refuses it.
  assert.equal(result.fetchAllowed, false, "An unlisted host was asked");
  if (networked) assert.equal(result.fetchRefusal, "FETCH_REFUSED");
  // Every realm removed the other transports before its own code ran: a networked page with its
  // fetch allowlist, and a page or frame that holds secrets with its own first module, since no
  // directive of its policy covers WebRTC.
  assert.deepEqual(result.transports, [], "A transport stayed in the realm");
  if (listed !== null) assert.equal(result.listedRefusal, "TypeError", "A redirect was followed");
  assert.ok(result.violations.some((value) => value.startsWith("script-src")));
  if (!networked) assert.ok(result.violations.includes("connect-src"));
  if (index === 1) assert.equal(result.parentBlocked, true);
  assert.deepEqual(await storageSnapshot(scope, run), before);
  run.checks.push({
    scope:
      index === 0 ? "top-level" : tool === "activity-viewer" ? "orchard-boundary" : "opaque-vault",
    csp,
    storage: before,
    probes: result,
  });
}

/**
 * Runs the network probes inside the Scanner's Network Worker, where its Dash SDK runs: the worker's
 * own fetch allowlist, installed by its first module, refuses an unlisted host and fails a listed
 * origin's redirect at run time, as the Viewer page's does.
 */
async function checkNetworkWorker(page, run) {
  let worker;
  for (let attempt = 0; worker === undefined && attempt < 100; attempt++) {
    for (const candidate of page.workers())
      if ((await candidate.evaluate(() => self.name).catch(() => "")) === NETWORK_WORKER_NAME)
        worker = candidate;
    if (worker === undefined) await page.waitForTimeout(100);
  }
  assert.ok(worker, "The Scanner's Network Worker did not start");
  const probes = await worker.evaluate(networkProbes, {
    unlisted: UNLISTED_PROBE,
    listed: LISTED_PROBE,
    transports: UNLISTED_TRANSPORTS,
  });
  assert.equal(probes.unlisted, "FETCH_REFUSED", "The Network Worker asked an unlisted host");
  assert.equal(probes.listed, "TypeError", "The Network Worker followed a redirect");
  assert.deepEqual(probes.transports, [], "A transport the allowlist cannot see stayed");
  run.checks.push({ scope: "network-worker", probes });
}

/** The transports that only a window has, which no worker realm holds. */
const WINDOW_ONLY_TRANSPORTS = Object.freeze([
  "RTCPeerConnection",
  "webkitRTCPeerConnection",
  "fetchLater",
  "sendBeacon",
]);

/**
 * Probes a Blob worker that the Deriver page starts as it starts its own workers (embedded source
 * behind a Blob URL, which `worker-src blob:` admits), since those live only while a job runs: a
 * worker realm holds none of the window's transports (WebRTC among them) and keeps a worker's
 * others, and its fetch and XMLHttpRequest are refused by the page's `connect-src 'none'`, which a
 * Blob worker takes from the page. The context answers the probe's URL, so a request that the policy
 * let through would be followed and recorded.
 */
async function checkDeriverWorker(page, run) {
  const probes = await page.evaluate(
    async ({ unlisted, transports }) => {
      const source = `self.onmessage = async () => {
        let fetched;
        try { await fetch(${JSON.stringify(unlisted)}); fetched = "followed"; }
        catch (error) { fetched = error && error.name ? error.name : String(error); }
        const requested = await new Promise((done) => {
          const request = new XMLHttpRequest();
          request.onload = () => done("loaded");
          request.onerror = () => done("error");
          try { request.open("GET", ${JSON.stringify(unlisted)}); request.send(); }
          catch (error) { done(error && error.name ? error.name : String(error)); }
        });
        const names = ${JSON.stringify(transports)};
        postMessage({ fetched, requested, kept: names.filter((name) => name in self || name in self.navigator) });
      };`;
      const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      const worker = new Worker(url);
      try {
        return await new Promise((resolve, reject) => {
          worker.onmessage = (event) => resolve(event.data);
          worker.onerror = (event) => reject(new Error(event.message || "The probe worker failed"));
          worker.postMessage("probe");
        });
      } finally {
        worker.terminate();
        URL.revokeObjectURL(url);
      }
    },
    { unlisted: UNLISTED_PROBE, transports: UNLISTED_TRANSPORTS },
  );
  assert.equal(probes.fetched, "TypeError", "A Deriver worker's fetch was not refused");
  assert.notEqual(probes.requested, "loaded", "A Deriver worker's XMLHttpRequest was answered");
  for (const name of WINDOW_ONLY_TRANSPORTS)
    assert.ok(!probes.kept.includes(name), `A Deriver worker holds ${name}`);
  run.checks.push({ scope: "deriver-blob-worker", probes });
}

async function boundaries(context, profile, tool, run) {
  const page = await open(context, profile, tool, run);
  const scopes = await boundaryScopes(page, tool);
  const redirects = [];
  // The listed origin answers with a redirect, for the page's and the workers' requests alike.
  await context.route(LISTED_PROBE, async (route) => {
    redirects.push(route.request().url());
    await route.fulfill({
      status: 302,
      headers: { location: UNLISTED_PROBE, "access-control-allow-origin": "*" },
    });
  });
  for (const [index, scope] of scopes.entries()) await checkScope(scope, index, tool, run);
  if (tool === "discovery-scanner") await checkNetworkWorker(page, run);
  if (tool === "key-derivation") await checkDeriverWorker(page, run);
  // The Viewer page and the Scanner's Network Worker each asked the listed origin once.
  if (["activity-viewer", "discovery-scanner"].includes(tool))
    assert.deepEqual(redirects, [LISTED_PROBE]);
  await page.reload();
  assert.deepEqual(await context.cookies(), []);
  assert.equal(run.requests.filter((request) => !request.url.endsWith("/probe")).length, 0);
  // Neither the refused probe nor the redirect's target was ever asked.
  assert.equal(run.requests.filter((request) => request.url === UNLISTED_PROBE).length, 0);
}

/** Cohesive boundaries cases; helpers stay private to this module. */
export class BrowserBoundaryCases {
  /** Shared boundaries boundary for the native browser cases. */
  static boundaries = boundaries;
  /** Shared selfTests boundary for the native browser cases. */
  static selfTests = selfTests;
  /** Shared selfTestFailure boundary for the native browser cases. */
  static selfTestFailure = selfTestFailure;
}
