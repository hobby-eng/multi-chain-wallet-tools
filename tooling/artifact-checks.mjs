// The checks every tool's artifact verifier starts and ends with: the artifact of the current
// source tree, one HTML document with one style and one script, both authorized by hash, unique
// ids, and the checksum file that matches it. Each verifier keeps only the checks that are its tool's own.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createBuildInfo } from "./build-metadata.mjs";
import { getToolBuild } from "./build-profiles.mjs";
import { sidecarRecords } from "./page-sidecar.mjs";
import UNLISTED_TRANSPORT_NAMES from "../packages/network-boundary/src/unlisted-transports.json" with { type: "json" };

/** How often `marker` occurs in `value`. */
export function occurrences(value, marker) {
  return value.split(marker).length - 1;
}

/**
 * How often the Evo SDK's reviewed debug text `Function(${name})` appears: a template literal that
 * names a function's type, not a constructor. The minifier names its variable, so another change
 * of the bundle can rename it (o, s, …); the text is counted by its shape, not by that name.
 */
export function sdkDebugFunctionTexts(text) {
  return (text.match(/Function\(\$\{[A-Za-z_$][\w$]*\}\)/gu) ?? []).length;
}

/** Count direct spellings conservatively, including qualified, bracket and optional calls. */
export function dynamicCodeCounts(source) {
  return {
    functions:
      [...source.matchAll(/\b(?:new\s+)?Function\s*(?:\?\.)?\s*\(/gu)].length +
      [...source.matchAll(/\[\s*["']Function["']\s*\]\s*(?:\?\.)?\s*\(/gu)].length,
    evals:
      [...source.matchAll(/\beval\s*(?:\?\.)?\s*\(/gu)].length +
      [...source.matchAll(/\[\s*["']eval["']\s*\]\s*(?:\?\.)?\s*\(/gu)].length +
      [...source.matchAll(/\(\s*0\s*,\s*eval\s*\)\s*\(/gu)].length,
  };
}

/** Exact reviewed defaults; no tool grants unsafe-eval, even to inert third-party glue. */
export function assertReviewedDynamicCode(html, toolId) {
  const expected = {
    "key-derivation": html.includes('Function("binder",') ? 1 : 0, // Argon2 compatibility fallback.
    "activity-viewer": html.includes('return import("node:zlib")') ? 3 : 0, // Two CSP-blocked SDK constructors and its debug Function(${…}) text.
    "discovery-scanner": html.includes('return import("node:zlib")') ? 3 : 0, // The same two SDK constructors and debug text.
    "psbt-inspector": 0,
  }[toolId];
  if (expected === undefined) throw new Error(`No reviewed dynamic-code profile for ${toolId}.`);
  const counts = dynamicCodeCounts(html);
  if (counts.functions !== expected || counts.evals !== 0)
    throw new Error(
      `${toolId} changed its reviewed dynamic-code counts: ${JSON.stringify(counts)}.`,
    );
  if (toolId === "key-derivation" && expected > 0 && occurrences(html, 'Function("binder",') !== 1)
    throw new Error("Deriver changed the reviewed Argon2 compatibility fallback.");
  if (
    expected > 0 &&
    ["activity-viewer", "discovery-scanner"].includes(toolId) &&
    (occurrences(html, "new Function") !== 2 ||
      sdkDebugFunctionTexts(html) !== 1 ||
      !html.includes('return import("node:zlib")'))
  )
    throw new Error(`${toolId} changed the reviewed, CSP-blocked SDK glue paths.`);
}

/**
 * The other ways besides fetch that a page's or a worker's own code can send, under `connect-src
 * https:` or no directive at all (WebRTC) (packages/network-boundary/src/unlisted-transports.json,
 * which the transport removal reads too). The removal deletes them from its realm; a bundle that
 * removes them names none of them anywhere else.
 */
const UNLISTED_TRANSPORTS = Object.freeze([...UNLISTED_TRANSPORT_NAMES]);
/** The list as the removal's module carries it in a bundle: the one place the names may stand. */
const REMOVAL_LIST = JSON.stringify(UNLISTED_TRANSPORT_NAMES);

/** A pattern of each transport's name as a whole word, and the name, for checks of sources. */
export function transportNamePatterns() {
  return UNLISTED_TRANSPORTS.map((name) => [new RegExp(`\\b${name}\\b`, "u"), name]);
}

/**
 * Refuses `code` (`label` names it), the bundles of realms that remove the other transports, unless
 * it holds their list (REMOVAL_LIST) in `copies` places, a realm's own module each, and names none
 * of them outside it, as written or as the minifier folds it. A name built at run time passes this
 * check; the removal leaves it nothing to find in the realm. Returns the text outside the lists.
 */
export function assertTransportsRemoved(code, label, copies) {
  // A library update that sends with another API would pass the realm's checks by.
  const outsideList = code.replaceAll(REMOVAL_LIST, "");
  const transports = UNLISTED_TRANSPORTS.filter((name) => outsideList.includes(name));
  if (transports.length > 0)
    throw new Error(
      `${label} names a way to send outside its list of transports: ${transports.join(", ")}`,
    );
  const listed = occurrences(code, REMOVAL_LIST);
  if (listed !== copies)
    throw new Error(`${label} holds its list of transports ${listed} times, not ${copies}.`);
  return outsideList;
}

/**
 * Refuses a Dash build's page or worker `code` (`label` names it) without the fetch allowlist that
 * narrows its `connect-src https:`: the refusal of packages/network-boundary/src/fetch-allowlist.ts,
 * the Dash providers' and quorum hosts' origins, and the evonode ports; and refuses one whose list
 * of the other transports is not removed as assertTransportsRemoved requires. `copies` of the list
 * stand before the Dash SDK's fetch glue, a fetching realm's module each, and `laterCopies` after
 * it, the modules of realms that hold secrets and fetch nothing (the Scanner's vault, whose document
 * the shell carries), so that no other copy can hide a name.
 */
export function assertDashFetchAllowlist(code, label, copies, laterCopies = 0) {
  const dash = JSON.parse(
    readFileSync(new URL("../packages/dash-network/src/dash-endpoints.json", import.meta.url)),
  );
  const origins = [dash.dashScan, dash.platformExplorer, dash.quorums].flatMap(Object.values);
  const allowlist = `literalHostPorts:${JSON.stringify(dash.evonodePorts)}`;
  for (const marker of [
    "The request was refused: its host is not one this build may contact.",
    allowlist,
    ...origins,
  ])
    if (!code.includes(marker)) throw new Error(`${label} lacks its fetch allowlist: ${marker}`);
  assertTransportsRemoved(code, label, copies + laterCopies);
  // The allowlist is installed by the first module of the bundle, so it comes before the Dash
  // SDK's fetch glue, whose import names start with __wbg_fetch_.
  const sdkFetch = code.indexOf("__wbg_fetch_");
  if (
    sdkFetch < 0 ||
    code.indexOf(allowlist) > sdkFetch ||
    occurrences(code.slice(0, sdkFetch), REMOVAL_LIST) !== copies
  )
    throw new Error(`${label} installs its fetch allowlist after the Dash SDK's fetch.`);
}

/** `text` as a pattern that matches it also with its single quotes escaped, inside a string. */
function sourcePattern(text) {
  return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&").replaceAll("'", "\\\\?'"), "gu");
}

/**
 * The workers that the tools' own libraries start from a Dash page or worker, as its bundle carries
 * each one's source text. A Blob worker takes its creator's `connect-src https:` and keeps the
 * original fetch and every transport (SECURITY.md), so assertReviewedWorkers holds each page to its
 * reviewed list: each reviewed text present once, and as many worker constructions as reviewed
 * workers. It counts constructions and finds texts; it does not prove which source a construction
 * starts.
 */
const REVIEWED_WORKERS = Object.freeze({
  // The Evo SDK's loader compiles the SDK's WebAssembly in a Blob worker of this source. Inside the
  // Scanner's Network Worker, whose code the shell holds as a string, its quotes are escaped.
  "the Evo SDK's compile worker": sourcePattern(
    "self.onmessage=async(event)=>{try{const data=event.data||{};let bytes=data.compressed;const compression=data.compression||null;if(!(bytes instanceof Uint8Array)){bytes=bytes?new Uint8Array(bytes):new Uint8Array();}if(compression){if(typeof Blob==='function'&&typeof Response==='function'&&typeof DecompressionStream==='function'){const res=new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(compression)));const buf=await res.arrayBuffer();bytes=new Uint8Array(buf);}else{throw new Error('DecompressionStream not available');}}const mod=await WebAssembly.compile(bytes);self.postMessage({ok:1,mod});}catch(err){self.postMessage({ok:0,err:String(err)})}}",
  ),
  // The Dash runtime check's Blob worker, which echoes its token and nothing else
  // (packages/dash-network/src/blob-worker-self-test.ts); the minifier names its token's variable.
  "the Dash runtime check's worker":
    /`self\.onmessage=function\(event\)\{if\(event\.data===\$\{JSON\.stringify\([\w$]+\)\}\)self\.postMessage\(event\.data\);\};`/gu,
  // The wrapper that fflate's async functions give the Blob worker they start. No page holds it:
  // the build gives write-excel-file fflate's synchronous zip (tooling/workbook-zip.mjs), and a
  // page that holds it again fails until it is reviewed.
  "fflate's worker wrapper": sourcePattern(
    ';addEventListener("error",function(e){e=e.error;postMessage({$e$:[e.message,e.code,e.stack]})})',
  ),
  // The Scanner shell's Network Worker, the tool's own, whose first module installs the allowlist.
  "the Scanner's Network Worker": sourcePattern('{name:"wallet-discovery-public-network"}'),
});

/** The workers of a Dash build's Viewer page: the SDK's compile worker and the runtime check's. */
const VIEWER_DASH_WORKERS = Object.freeze([
  "the Evo SDK's compile worker",
  "the Dash runtime check's worker",
]);
/** The workers of a Dash build's Scanner: the Network Worker, and the SDK's that it starts. */
const SCANNER_DASH_WORKERS = Object.freeze([
  "the Evo SDK's compile worker",
  "the Scanner's Network Worker",
]);

/**
 * Refuses a Dash build's page or worker `code` (`label` names it) unless each reviewed worker text
 * of `expected` appears in it once, no other reviewed text appears, and it holds as many worker
 * constructions (`Worker(`) as `expected` has names. A worker started through one of those
 * constructions with another source, or by another spelling (an alias, Reflect.construct, a name
 * built at run time), passes; review holds the libraries to that.
 */
export function assertReviewedWorkers(code, label, expected) {
  for (const [name, pattern] of Object.entries(REVIEWED_WORKERS)) {
    const found = (code.match(pattern) ?? []).length;
    const wanted = expected.includes(name) ? 1 : 0;
    if (found !== wanted)
      throw new Error(
        `${label} changed its reviewed workers: ${name} ${found} times, not ${wanted}.`,
      );
  }
  const workers = occurrences(code, "Worker(");
  if (workers !== expected.length)
    throw new Error(
      `${label} starts ${workers} workers, not the ${expected.length} reviewed ones.`,
    );
}

/**
 * The two Dash checks of a Viewer page's inline `script`, which every build with Dash runs: its
 * fetch allowlist with one list of transports, and its reviewed workers.
 */
export function assertViewerDashPage(script) {
  assertDashFetchAllowlist(script, "Viewer page", 1);
  assertReviewedWorkers(script, "Viewer page", VIEWER_DASH_WORKERS);
}

/**
 * The two Dash checks of a Scanner page's `html`, whose shell holds the Network Worker's code and
 * the vault's document as strings, which every build with Dash runs: the fetch allowlists of the
 * shell and the worker, the three lists of transports (the vault's too), and the reviewed workers.
 * The page's count does not tell the lists apart: the build script ties them to their realms, as it
 * checks the worker's own text (a list before its own fetch glue) and the vault's (one list).
 */
export function assertScannerDashPage(html) {
  // The shell's and the Network Worker's lists come first; the vault's comes with its document.
  assertDashFetchAllowlist(html, "Recovery Network Worker", 2, 1);
  assertReviewedWorkers(html, "Discovery Scanner", SCANNER_DASH_WORKERS);
}

/** Every TypeScript file below `directory`, with its text. */
export function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.isFile() && path.endsWith(".ts")
      ? [{ path, text: readFileSync(path, "utf8") }]
      : [];
  });
}

/**
 * The built artifact of `toolId`, refused unless it carries the fingerprint of the current source
 * tree. `label` names the artifact in a refusal.
 */
export function currentArtifact(root, profile, toolId, label) {
  const tool = getToolBuild(profile, toolId);
  const html = readFileSync(resolve(root, "dist", tool.artifactRelativePath), "utf8");
  const expectedFingerprint = createBuildInfo(root, profile).fingerprint;
  if (!html.includes(expectedFingerprint))
    throw new Error(
      `${label} artifact does not contain the fingerprint of the current source tree.`,
    );
  return { tool, html, pagePath: resolve(root, "dist", tool.artifactRelativePath) };
}

/** Refuses a page that is not exactly one HTML document with one style and one script element. */
export function assertSingleDocument(html, label) {
  for (const [marker, expected] of [
    ["<!doctype html>", 1],
    ['<html lang="en">', 1],
    ["</html>", 1],
    ["<style>", 1],
    ["</style>", 1],
    ["<script>", 1],
    ["</script>", 1],
  ]) {
    const actual = occurrences(html, marker);
    if (actual !== expected)
      throw new Error(`Expected ${expected} ${label} ${marker} marker; found ${actual}.`);
  }
}

/**
 * The CSP source of the one style element of `html` (a page or a srcdoc document), which its
 * policy must name instead of 'unsafe-inline'.
 */
export function styleHashOf(html) {
  const start = html.indexOf("<style>") + "<style>".length;
  const text = html.slice(start, html.indexOf("</style>", start));
  return `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
}

/** Refuses a policy `csp` (of the page `label` names) that grants 'unsafe-inline' anywhere. */
export function assertNoUnsafeInline(csp, label) {
  if (csp.includes("'unsafe-inline'"))
    throw new Error(`${label} CSP must authorize its inline script and style by hash.`);
}

/**
 * Refuses a page whose top bar title is not its one heading or does not read as the edition's brand
 * followed by the tool's name and `suffix` (the Inspector's chains).
 */
export function assertTopBarTitle(html, profile, tool, label, suffix = "") {
  const titles = [...html.matchAll(/<h1 class="topbar-title">([\s\S]*?)<\/h1>/gu)];
  // An h1 tag is "<h1" before a space or ">": minified code may compare with a variable named h1.
  if (titles.length !== 1 || html.match(/<h1[\s>]/gu)?.length !== 1)
    throw new Error(`${label} must have one heading, its top bar title.`);
  const text = titles[0][1]
    .replaceAll(/<[^>]*>/gu, "")
    .replaceAll("&amp;", "&")
    .replaceAll(/\s+/gu, " ")
    .trim();
  const expected = `${profile.brandName}/ ${tool.name}${suffix}`;
  if (text !== expected)
    throw new Error(`${label} top bar reads "${text}" instead of "${expected}".`);
}

/** The ids of `markup`, refused when one is used twice. */
export function uniqueIds(markup, label) {
  const ids = [...markup.matchAll(/\sid="([^"]+)"/gu)].map((match) => match[1]);
  if (new Set(ids).size !== ids.length) throw new Error(`${label} contains duplicate HTML IDs.`);
  return ids;
}

/**
 * The SHA-256 of the page at `pagePath`, whose text is `html`, refused unless the checksum file next
 * to it records the same SHA-256 under the page's release name `name`.
 */
export function assertRecordedChecksum(html, pagePath, name, label) {
  const actual = createHash("sha256").update(html).digest("hex");
  if (!sidecarRecords(pagePath, actual, name))
    throw new Error(`${label} SHA-256 checksum file does not match its HTML.`);
  return actual;
}
