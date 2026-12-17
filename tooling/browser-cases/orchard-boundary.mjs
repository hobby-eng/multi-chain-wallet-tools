import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { BrowserHarness } from "../browser-regressions/host.mjs";
import { inlineSafeJavascript } from "../html-artifact.mjs";

const { artifact, output, root } = BrowserHarness;

// The public scanner-compatibility fixture of the official Dash Platform wallet: a testnet FVK, the
// sender's OVK and the one encrypted action they recover, at pool position 42. No funds behind it.
const FIXTURE = JSON.parse(
  readFileSync(
    resolve(root, "packages/dash-shielded-wasm/rust/fixtures/official-platform-wallet-note.json"),
    "utf8",
  ),
);
const scriptHash = (script) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`;
const unescapeAttribute = (value) =>
  value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");

/**
 * The page side of the harness: the Viewer's own boundary client, which answers the boundary's
 * `shielded.page` requests from the fixture instead of Dash Platform, and records every message on
 * both ports in both directions.
 */
const HARNESS_ENTRY = `
import { OrchardBoundaryClient } from ${JSON.stringify(resolve(root, "apps/activity-viewer/src/orchard-boundary-client.ts"))};
const fixture = __FIXTURE__;
const bytes = (hex) => Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));
const empty = () => ({ cmx: new Uint8Array(32), nullifier: new Uint8Array(32), cvNet: new Uint8Array(32), encryptedNote: new Uint8Array(216) });
const note = () => ({ cmx: bytes(fixture.cmx), nullifier: bytes(fixture.actionNullifier), cvNet: bytes(fixture.cvNet), encryptedNote: bytes(fixture.encryptedNote) });
const messages = [];
const requests = [];
const channels = [];
const OriginalChannel = MessageChannel;
globalThis.MessageChannel = class extends OriginalChannel {
  constructor() { super(); channels.push(this); }
};
const post = MessagePort.prototype.postMessage;
MessagePort.prototype.postMessage = function (message, transfer) {
  messages.push(message);
  return post.call(this, message, transfer);
};
const client = OrchardBoundaryClient.attach(document.getElementById("viewer-orchard-boundary"), () => ({
  connect: async () => {},
  fetchPage: async (position, count) => {
    requests.push({ position: position.toString(), count });
    const notes = position === 0n ? [...Array.from({ length: Number(fixture.position) }, empty), note()] : [];
    return { notes, proofHeight: 120n, coreChainLockedHeight: 7, protocolVersion: 11, timeMs: 1n };
  },
}));
for (const channel of channels) channel.port1.addEventListener("message", (event) => messages.push(event.data));
const text = (value) => JSON.stringify(value, (_key, item) =>
  typeof item === "bigint" ? item.toString() : item instanceof Uint8Array ? Array.from(item, (byte) => byte.toString(16).padStart(2, "0")).join("") : item);
globalThis.harness = {
  selfTest: () => client.selfTest(),
  async single() {
    await client.settle();
    return client.singleSummary();
  },
  queryMode: (mode) => client.setQueryMode(mode),
  // A lookup's start: the boundary screens the scope and lets its checked values cross.
  async load(scope) {
    try {
      const { single, batch } = await client.prepare("testnet", "none", scope);
      return { single, batch };
    } catch (error) {
      return { failure: error.name };
    }
  },
  transcript: () => text(messages),
  // Page code that re-sandboxes the frame with allow-same-origin and reloads it.
  async unsandbox() {
    const frame = document.getElementById("viewer-orchard-boundary");
    const loaded = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
    frame.srcdoc = frame.srcdoc;
    await loaded;
    let failure = null;
    try {
      await client.settle();
    } catch (error) {
      failure = error.message;
    }
    const field = (id) => frame.contentDocument.getElementById(id);
    return {
      failure,
      single: { disabled: field("full-viewing-key").disabled, value: field("full-viewing-key").value },
      batch: { disabled: field("viewer-batch-input").disabled, value: field("viewer-batch-input").value },
    };
  },
  async scan() {
    client.setQueryMode("single");
    await client.settle();
    const field = client.singleSummary();
    await client.prepare("testnet", "detected", "single");
    const shown = [];
    const view = new Proxy({}, { get: (_target, method) => (value) => { if (method === "renderShielded") shown.push(value); } });
    await client.scanSingle("testnet", view);
    return { field, snapshot: text(shown.at(-1)), transcript: text(messages), requests };
  },
};
`;

// Public test secrets: the private key 1 as a compressed WIF.
const WIF = "KwDiBf89QgGbjEhKnhXJuH7LrciVrZi3qYjgd9M7rFU73sVHnoWn";

/** Whether `text` holds any eight characters in a row of `secret`, in any letter case. */
const holdsPartOf = (text, secret) => {
  const haystack = text.toLowerCase();
  for (let at = 0; at + 8 <= secret.length; at += 1)
    if (haystack.includes(secret.slice(at, at + 8).toLowerCase())) return true;
  return false;
};

/** A viewing key in any but its exact form: quoted, cut short, run into text or another key. */
const inexactForms = (fvk, ovk) => [
  `"${fvk}"`,
  `${fvk},`,
  fvk.slice(0, -1),
  `X${fvk}`,
  `${fvk}${fvk}`,
  ovk,
  fvk.slice(0, 96),
];

/**
 * The Viewer's Orchard boundary, as the release page ships it, under a harness page that mirrors the
 * page's policy (connect-src https:): the boundary's own fetch is refused, a scan with the public
 * fixture's FVK finds its note through the real WASM, no port message carries the key, nothing of a
 * secret typed key by key or edited crosses, a key in an inexact form stays inside, a WIF with a
 * typo and a key wrapped over batch lines, in groups or around another line, in hex or base58, are
 * refused when the lookup starts, and a frame that page code re-sandboxes and reloads no longer
 * starts.
 */
export class OrchardBoundaryCase {
  static async run(context, profile, run) {
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    page.on("pageerror", (error) => run.pageErrors.push(String(error)));
    await page.goto(pathToFileURL(await OrchardBoundaryCase.#harness(profile)).href);
    const selfTest = await page.evaluate(() => globalThis.harness.selfTest());
    assert.equal(selfTest.passed, true, selfTest.message);

    const frame = page.frameLocator("#viewer-orchard-boundary");
    const probe = await frame.locator("body").evaluate(async () => {
      const violations = [];
      document.addEventListener("securitypolicyviolation", (event) =>
        violations.push(event.effectiveDirective),
      );
      let fetchAllowed = false;
      try {
        await fetch("https://browser-regression.invalid/orchard-boundary");
        fetchAllowed = true;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 50));
      return { fetchAllowed, violations };
    });
    assert.equal(probe.fetchAllowed, false, "The Orchard boundary reached the network");
    assert.ok(probe.violations.includes("connect-src"));

    await frame.locator("#full-viewing-key").fill(FIXTURE.recipientFullViewingKey);
    const result = await page.evaluate(() => globalThis.harness.scan());
    assert.deepEqual(result.field, { kind: "orchard", shape: "full" });
    const snapshot = JSON.parse(result.snapshot);
    assert.equal(snapshot.complete, true);
    assert.equal(snapshot.records.length, 1);
    assert.equal(snapshot.records[0].cmx, FIXTURE.cmx);
    assert.equal(snapshot.records[0].position, String(FIXTURE.position));
    assert.equal(snapshot.records[0].incoming.value, String(FIXTURE.expected.value));
    assert.equal(snapshot.records[0].incoming.addressRaw, FIXTURE.expected.addressRaw);
    for (const key of [FIXTURE.recipientFullViewingKey, FIXTURE.senderOutgoingViewingKey])
      assert.equal(result.transcript.includes(key), false, "A port message carried a viewing key");
    assert.ok(result.transcript.includes(FIXTURE.encryptedNote));
    assert.ok(result.requests.length >= 3);

    const fvk = FIXTURE.recipientFullViewingKey;
    const ovk = FIXTURE.senderOutgoingViewingKey;
    for (const value of inexactForms(fvk, ovk)) {
      await frame.locator("#full-viewing-key").fill(value);
      const seen = await page.evaluate(() => globalThis.harness.single());
      assert.equal(seen?.kind, "refused", "A viewing key in an inexact form crossed to the page");
    }
    const transcript = await page.evaluate(() => globalThis.harness.transcript());
    for (const run of [ovk, fvk.slice(0, 64), fvk.slice(64, 128), fvk.slice(128)])
      assert.equal(transcript.includes(run), false, "A port message carried viewing-key hex");
    await OrchardBoundaryCase.#typed(page, frame);
    await OrchardBoundaryCase.#wrapped(page, frame);

    const unsandboxed = await page.evaluate(() => globalThis.harness.unsandbox());
    assert.match(unsandboxed.failure ?? "", /reloaded/u, "The page went on using a reloaded frame");
    for (const field of [unsandboxed.single, unsandboxed.batch])
      assert.deepEqual(field, { disabled: true, value: "" }, "An unsandboxed frame took input");
    await page.close();
    return {
      boundaryFetchRefused: true,
      fixtureNoteFound: snapshot.records[0].incoming.value,
      pageRequests: result.requests.length,
      keyInPortMessages: false,
      inexactKeysKept: inexactForms(fvk, ovk).length,
      typedSecretsKept: true,
      wrappedKeysRefused: true,
      unsandboxedFrameClosed: true,
    };
  }

  /**
   * Types a WIF and the FVK key by key, then deletes part of each with Backspace: no port message
   * holds eight characters in a row of either; the WIF, and the WIF with a typo, are refused and
   * erased when their lookup starts.
   */
  static async #typed(page, frame) {
    const field = frame.locator("#full-viewing-key");
    for (const secret of [WIF, FIXTURE.recipientFullViewingKey]) {
      await field.fill("");
      await field.pressSequentially(secret);
      for (let removed = 0; removed < 12; removed += 1) await field.press("Backspace");
      await page.evaluate(() => globalThis.harness.single());
    }
    await field.fill("");
    await field.pressSequentially(WIF);
    const load = await page.evaluate(() => globalThis.harness.load("single"));
    assert.deepEqual(load, { failure: "PrivateMaterialError" }, "A typed WIF was not refused");
    assert.equal(
      await field.evaluate((field) => field.value),
      "",
      "A refused WIF stayed in its field",
    );
    await field.fill(`${WIF.slice(0, 20)}a${WIF.slice(21)}`);
    const typo = await page.evaluate(() => globalThis.harness.load("single"));
    assert.deepEqual(
      typo,
      { failure: "PrivateMaterialError" },
      "A WIF with a typo was not refused",
    );
    assert.equal(
      await field.evaluate((field) => field.value),
      "",
      "A refused WIF with a typo stayed in its field",
    );
    const transcript = await page.evaluate(() => globalThis.harness.transcript());
    for (const secret of [WIF, FIXTURE.recipientFullViewingKey])
      assert.equal(holdsPartOf(transcript, secret), false, "A port message held part of a secret");
  }

  /**
   * Pastes the FVK into the batch wrapped at 48 and 63 characters a line, in groups of four eight
   * groups a line, and as halves around a comment, and the WIF wrapped at 20 characters a line and
   * as halves around a comment: each lookup is refused and erased.
   */
  static async #wrapped(page, frame) {
    const fvk = FIXTURE.recipientFullViewingKey;
    await page.evaluate(() => globalThis.harness.queryMode("batch"));
    const field = frame.locator("#viewer-batch-input");
    const grouped = (part) => part.match(/.{1,4}/gu).join("-");
    for (const lines of [
      ...[48, 63].map((width) => fvk.match(new RegExp(`.{1,${width}}`, "gu")).join("\n")),
      fvk
        .match(/.{1,32}/gu)
        .map(grouped)
        .join("\n"),
      `${fvk.slice(0, 96)}\n# key continues\n${fvk.slice(96)}`,
      WIF.match(/.{1,20}/gu).join("\n"),
      `${WIF.slice(0, 26)}\n# key continues\n${WIF.slice(26)}`,
    ]) {
      await field.fill(lines);
      const load = await page.evaluate(() => globalThis.harness.load("batch"));
      assert.deepEqual(load, { failure: "PrivateMaterialError" }, "A wrapped key was not refused");
      assert.equal(
        await field.evaluate((field) => field.value),
        "",
        "A refused wrapped key stayed in its field",
      );
    }
    await page.evaluate(() => globalThis.harness.queryMode("single"));
    const transcript = await page.evaluate(() => globalThis.harness.transcript());
    for (const secret of [fvk, WIF])
      assert.equal(
        holdsPartOf(transcript, secret),
        false,
        "A port message held part of a wrapped key",
      );
  }

  /** Writes the harness page around the profile's built boundary and returns its path. */
  static async #harness(profile) {
    const viewer = readFileSync(artifact(profile, "activity-viewer"), "utf8");
    const frame = /<iframe\b[^>]*\bid="viewer-orchard-boundary"[^>]*>/u.exec(viewer)?.[0];
    assert.ok(frame, "The Viewer has no Orchard boundary frame");
    const escaped = /\bsrcdoc="([^"]*)"/u.exec(frame)[1];
    const boundary = unescapeAttribute(escaped);
    const boundaryScript = boundary.slice(
      boundary.indexOf("<script>") + "<script>".length,
      boundary.lastIndexOf("</script>"),
    );
    const harness = inlineSafeJavascript(await OrchardBoundaryCase.#harnessScript());
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${scriptHash(harness)} ${scriptHash(boundaryScript)} 'wasm-unsafe-eval'; style-src 'unsafe-inline'; connect-src https:; worker-src blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'" />
<title>Orchard boundary harness</title></head>
<body>${frame}</iframe><script>${harness}</script></body></html>`;
    const directory = resolve(output, "orchard-boundary");
    mkdirSync(directory, { recursive: true });
    const path = resolve(directory, `${profile.id}.html`);
    writeFileSync(path, html);
    return path;
  }

  static #harnessScript() {
    return (OrchardBoundaryCase.#bundled ??= build({
      absWorkingDir: root,
      stdin: { contents: HARNESS_ENTRY, loader: "ts", resolveDir: root },
      bundle: true,
      format: "iife",
      platform: "browser",
      write: false,
      define: { __FIXTURE__: JSON.stringify(FIXTURE) },
      logLevel: "silent",
    }).then((result) => result.outputFiles[0].text));
  }

  static #bundled;
}
