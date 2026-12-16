import {
  assertNoUnsafeInline,
  assertRecordedChecksum,
  assertReviewedDynamicCode,
  assertSingleDocument,
  assertTopBarTitle,
  assertTransportsRemoved,
  assertViewerDashPage,
  currentArtifact,
  occurrences,
  styleHashOf,
  uniqueIds,
} from "../../../tooling/artifact-checks.mjs";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { profileOfCommand } from "../../../tooling/build-profiles.mjs";
import { scanHelpLinks } from "../../../tooling/help-links.mjs";
import { DASH_MARK_CREDIT } from "../../../tooling/profile-template.mjs";
import { assertEvoSdkReadOnly } from "../../../tooling/verify-evo-read-only.mjs";
import { evoSdkCheckedSources } from "../../../tooling/evo-read-only-sources.mjs";
import { accountArtifactMarkers } from "../../../tooling/account-coins.mjs";
import { tokenArtifactMarkers } from "../../../tooling/stablecoins.mjs";
import { evmArtifactMarkers } from "../../../tooling/evm-networks.mjs";
import { cardanoArtifactMarkers } from "../../../tooling/cardano-provider.mjs";
import { compileFunction } from "node:vm";
import { SELF_TEST_TEXT } from "../../../packages/shared-ui/src/passport-self-test.ts";

const root = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
// The whole command line first: a misspelled option verified Multi-Chain's page (AUD-037-BLD002).
const profile = profileOfCommand();
const { tool, html, pagePath } = currentArtifact(root, profile, "activity-viewer", "Viewer");
const orchardWasmPath = resolve(
  root,
  "packages/dash-shielded-wasm/generated/dash_shielded_wasm_bg.wasm",
);
const ORCHARD_SCAN_EXPORT = "scan_shielded_batch_json";
// The pinned versions that the page names: write-excel-file and fflate in its Release passport,
// whose source tooling/verify-project-facts.mjs checks against the same pins, and the Evo SDK as
// its passport's dependency list names it.
const { dependencies } = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));

assertSingleDocument(html, "viewer");
// The page text as it flows: Prettier may wrap a marker such as "fflate 0.8.4" across two lines.
const flowingHtml = html.replace(/\s+/gu, " ");
assertReviewedDynamicCode(html, "activity-viewer");

// Every help mark ends with its "More" link to its section of docs/HELP.md at this release's tag,
// opened apart, and no other link of the page leads to a web address.
scanHelpLinks(html, { replacement: "#reviewed-help-section", context: "Viewer artifact" });
const scriptStart = html.indexOf("<script>");
const scriptEnd = html.lastIndexOf("</script>");
if (scriptStart < 0 || scriptEnd <= scriptStart) {
  throw new Error("Viewer artifact has no inline application script.");
}
const inlineScript = html.slice(scriptStart + "<script>".length, scriptEnd);
const scriptHash = (script) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`;
const inlineScriptHash = scriptHash(inlineScript);
const normalizeCsp = (value) => value?.replace(/\s+/gu, " ").trim();
const boundary = orchardBoundaryOf(html);
// A srcdoc document inherits the page's policy too, so the page authorizes the boundary's script.
const expectedCsp = `default-src 'none'; script-src ${inlineScriptHash} ${boundary.scriptHash} 'wasm-unsafe-eval'; style-src ${styleHashOf(html)} ${boundary.styleHash}; img-src 'none'; font-src 'none'; connect-src https:; worker-src blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`;
const csp = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"\s*\/?\s*>/su.exec(
  html,
)?.[1];
if (normalizeCsp(csp) !== normalizeCsp(expectedCsp))
  throw new Error("Viewer artifact CSP changed from the reviewed connected policy.");
assertNoUnsafeInline(csp, "Viewer");
// The pinned Evo SDK's wasm-bindgen glue hands the WASM module a `new Function`
// import. It is inert only because the policy withholds 'unsafe-eval', so that
// absence is asserted by name and not merely implied by the string above. The
// quotes matter: they distinguish it from the permitted 'wasm-unsafe-eval'.
if (csp.includes("'unsafe-eval'")) throw new Error("Viewer CSP must never grant 'unsafe-eval'.");
// connect-src https: stays for Dash Platform's evonodes, found at run time; the page's fetch admits
// only its providers' origins and public evonodes. The workers its libraries start keep the
// policy, the original fetch and every transport, so the page holds only the reviewed ones' texts
// and constructions (the build script ran the same checks).
assertViewerDashPage(inlineScript);
// The Orchard boundary holds viewing keys: its own module removes the other transports first.
assertTransportsRemoved(boundary.script, "Orchard boundary", 1);
if (html.includes("__INLINE_SCRIPT_CSP__") || html.includes("/*__INLINE_")) {
  throw new Error("Viewer artifact still contains an unexpanded build marker.");
}
const styleStart = html.indexOf("<style>");
const styleEnd = html.indexOf("</style>", styleStart);
const inlineStyle = html.slice(styleStart + "<style>".length, styleEnd);
if (inlineStyle.length < 10_000)
  throw new Error("Viewer artifact inline stylesheet is unexpectedly small.");
for (const marker of [
  "color-scheme:dark",
  /--bg:\s*#080b10/u,
  ".viewer-topbar",
  ".topbar-title",
  ".flow",
  ".choice-row",
  ".viewer-mode-tabs",
  ".viewer-diagnostics",
  ".viewer-summary",
  ".viewer-activity-card",
  ".viewer-address-card",
]) {
  if (typeof marker === "string" ? !inlineStyle.includes(marker) : !marker.test(inlineStyle))
    throw new Error(`Viewer stylesheet is missing required design marker: ${marker}`);
}
if (inlineStyle.includes("__INLINE_CSS__"))
  throw new Error("Viewer CSS build marker was not replaced.");
try {
  compileFunction(inlineScript);
} catch (cause) {
  throw new Error(`Viewer application JavaScript is syntactically invalid: ${String(cause)}`);
}

const ids = uniqueIds(html, "Viewer artifact");
for (const requiredId of [
  "viewer-form",
  "viewer-network",
  "viewer-key-capability",
  "viewer-privacy-chip",
  "viewer-orchard-boundary",
  "viewer-batch-concurrency",
  "viewer-batch-results",
  "viewer-advanced-modes",
  "viewer-key-mode",
  "viewer-history-limit",
  "scan-button",
  "cancel-button",
  "clear-viewer",
  "clear-status",
  "viewer-results",
  "viewer-summary",
  "viewer-activity",
  "viewer-export-actions",
  "viewer-export-csv",
  "viewer-export-xlsx",
  "viewer-export-json",
  "diagnostic-state",
  "diagnostic-mode",
  "diagnostic-source",
  "diagnostic-requests",
  "diagnostic-proof",
  "diagnostic-remote-time",
  "diagnostic-timing",
  "diagnostic-detail",
  "viewer-build-footer",
  "viewer-crypto-self-test-status",
  "viewer-crypto-self-test-details",
  "viewer-self-test-summary",
  "viewer-address-self-test-summary",
  // The full self-test: its button, status, "Full:" line and folded results.
  "viewer-full-self-test",
  "viewer-full-self-test-status",
  "viewer-full-self-test-summary",
  "viewer-full-self-test-results",
  "viewer-full-self-test-results-title",
  "viewer-full-self-test-result",
  "viewer-build-version",
  "viewer-build-date",
  "viewer-build-edition",
  "viewer-build-profile",
  "viewer-runtime",
  "viewer-build-fingerprint",
  "viewer-artifact-checksum-file",
]) {
  if (!ids.includes(requiredId))
    throw new Error(`Viewer artifact is missing required element #${requiredId}.`);
}
for (const match of html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/gu)) {
  if (!ids.includes(match[1]))
    throw new Error(`Viewer label references missing control #${match[1]}.`);
}
// The fields an Orchard viewing key can be typed into exist in the boundary only.
for (const fieldId of ["full-viewing-key", "viewer-batch-input"]) {
  if (ids.includes(fieldId) || inlineScript.includes(fieldId))
    throw new Error(`Viewer page holds the lookup field #${fieldId} outside its Orchard boundary.`);
  if (!boundary.ids.includes(fieldId))
    throw new Error(`Orchard boundary is missing its lookup field #${fieldId}.`);
}

for (const marker of [
  "connect-src https:",
  "worker-src blob:",
  "'wasm-unsafe-eval'",
  "Wallet Activity Viewer",
  "Dash Core · L1 address",
  "Dash Platform address",
  "Dash Platform Identity",
  "Batch · mixed inputs",
  "Auto detect",
  "Advanced · choose type",
  "orchard-ovk:",
  "Inputs queried at once",
  "Private key-like material was detected and erased",
  "deduplicated by transaction hash",
  "Query &amp; scan diagnostics",
  "Full Viewing Key",
  "Incoming Viewing Key",
  "Outgoing Viewing Key",
  "Auto-detected by length",
  "dash-shielded-viewing-bundle",
  `Evo SDK/WASM SDK ${dependencies["@dashevo/evo-sdk"]}`,
  "dashified-0.14.1",
  "DashScan Core API",
  "Dash Platform Explorer",
  "Export loaded data",
  `write-excel-file ${dependencies["write-excel-file"]}`,
  `fflate ${dependencies.fflate}`,
  "wallet-activity-viewer-export",
  "Release passport",
  "Embedded dependency versions and licenses:",
  "Self-test running",
  "Run the full self-test",
  "Full self-test results",
  // The full self-test's note: the Viewer has no slower checks than its startup ones.
  SELF_TEST_TEXT.startupChecksOnly,
  "Dash Orchard ZIP-32 fixed vector",
  "Blob Worker execution",
  DASH_MARK_CREDIT,
]) {
  if (!flowingHtml.includes(marker))
    throw new Error(`Viewer artifact is missing required marker: ${marker}`);
}
// Every EVM network of the EVM network table in the Multi-Chain Edition, none in the Dash
// Community one.
const evmMarkers = evmArtifactMarkers();
for (const marker of profile.id === "multi-chain" ? evmMarkers.required : []) {
  if (!html.includes(marker))
    throw new Error(`Multi-Chain Viewer artifact is missing EVM network marker ${marker}.`);
}
for (const marker of profile.id === "dash-community" ? evmMarkers.forbidden : []) {
  if (html.includes(marker))
    throw new Error(`Dash Community Viewer artifact names EVM network marker ${marker}.`);
}
// Every account coin of the account coin table in the Multi-Chain Edition, none in the Dash
// Community one.
const accountMarkers = accountArtifactMarkers();
for (const marker of profile.id === "multi-chain" ? accountMarkers.required : []) {
  if (!html.includes(marker))
    throw new Error(`Multi-Chain Viewer artifact is missing account coin marker ${marker}.`);
}
for (const marker of profile.id === "dash-community" ? accountMarkers.forbidden : []) {
  if (html.includes(marker))
    throw new Error(`Dash Community Viewer artifact names account coin marker ${marker}.`);
}
// Every stablecoin of the token table with its identifiers, history hosts and attributions in the
// Multi-Chain Edition, none of them in the Dash Community one.
const tokenMarkers = tokenArtifactMarkers("activity-viewer");
for (const marker of profile.id === "multi-chain" ? tokenMarkers.required : []) {
  if (!html.includes(marker))
    throw new Error(`Multi-Chain Viewer artifact is missing token marker ${marker}.`);
}
for (const marker of profile.id === "dash-community" ? tokenMarkers.forbidden : []) {
  if (html.includes(marker))
    throw new Error(`Dash Community Viewer artifact names token marker ${marker}.`);
}
// Cardano's provider, its key header and field in the Multi-Chain Edition, none of them in the
// Dash Community one, and no embedded key or key in a URL in either.
const cardanoMarkers = cardanoArtifactMarkers();
for (const marker of profile.id === "multi-chain" ? cardanoMarkers.required : []) {
  if (!html.includes(marker))
    throw new Error(`Multi-Chain Viewer artifact is missing Cardano provider marker ${marker}.`);
}
for (const marker of profile.id === "dash-community" ? cardanoMarkers.forbidden : []) {
  if (html.includes(marker))
    throw new Error(`Dash Community Viewer artifact names Cardano provider marker ${marker}.`);
}
for (const pattern of cardanoMarkers.leaks) {
  if (pattern.test(html))
    throw new Error(
      `Viewer artifact holds a Demeter key where the reader never puts one (${pattern}).`,
    );
}
const runtimeMarker =
  profile.id === "dash-community"
    ? "Dash Core, Platform, Identity and Orchard reads"
    : "Selected-coin public reads";
if (!html.includes(runtimeMarker))
  throw new Error(`Viewer artifact is missing profile runtime marker: ${runtimeMarker}`);
if (profile.id === "dash-community" && !html.includes('class="profile-brand-mark"')) {
  throw new Error("Dash Community viewer is missing the official Dash brand mark.");
}
if (profile.id === "multi-chain" && html.includes('class="profile-brand-mark"')) {
  throw new Error("Multi-Chain viewer must not display the Dash-only brand mark.");
}
assertTopBarTitle(html, profile, tool, "Viewer artifact");
for (const marker of [profile.editionName, profile.id, tool.documentTitle]) {
  if (!html.includes(marker))
    throw new Error(`Viewer artifact is missing profile marker: ${marker}`);
}
if (occurrences(html, "Embedded dependency versions and licenses") !== 1) {
  throw new Error(
    "Viewer dependency versions must appear exactly once inside the Release passport.",
  );
}

const coreTab = html.indexOf('data-viewer-mode="core"');
const transactionTab = html.indexOf('data-viewer-mode="transaction"');
const masternodeTab = html.indexOf('data-viewer-mode="masternode"');
const platformTab = html.indexOf('data-viewer-mode="platform"');
const identityTab = html.indexOf('data-viewer-mode="identity"');
const orchardTab = html.indexOf('data-viewer-mode="shielded"');
if (!(
  coreTab >= 0 &&
  coreTab < transactionTab &&
  transactionTab < masternodeTab &&
  masternodeTab < platformTab &&
  platformTab < identityTab &&
  identityTab < orchardTab
)) {
  throw new Error(
    "Viewer tabs must be ordered Core address, Core transaction, masternode, Platform address, Platform Identity, Orchard.",
  );
}
if (
  !/<button\s+class="viewer-mode-tab active"\s+data-viewer-mode="core"[^>]+aria-checked="true"/u.test(
    html,
  )
) {
  throw new Error("Dash Core must be the default Advanced viewer type.");
}
if (
  !/<button\s+class="viewer-detection-tab active"\s+data-detection-mode="auto"[^>]+aria-checked="true"/u.test(
    html,
  )
) {
  throw new Error("Automatic local input detection must be enabled by default.");
}
if (!/<button[^>]*id="scan-button"[^>]*disabled/u.test(html)) {
  throw new Error(
    "Viewer query button must start fail-closed until its cryptographic self-test passes.",
  );
}
if (html.includes('<span class="viewer-brand-mark">D</span>')) {
  throw new Error("Viewer still contains the old homemade Dash letter mark.");
}

for (const [pattern, label] of [
  [/\blocalStorage\b/u, "localStorage"],
  [/\bsessionStorage\b/u, "sessionStorage"],
  [/\bindexedDB\b/u, "IndexedDB"],
  [/\bdocument\.cookie\b/u, "cookie access"],
  [/\binnerHTML\b/u, "innerHTML"],
  [/\bouterHTML\b/u, "outerHTML"],
  [/\binsertAdjacentHTML\b/u, "insertAdjacentHTML"],
  [/\bdata-(?:copy-value|value)\s*=/iu, "secret-bearing data attribute"],
  [/sourceMappingURL/u, "source map reference"],
  [/<script\b[^>]+src=/iu, "external script"],
  [/<link\b[^>]+href=/iu, "external stylesheet"],
]) {
  for (const script of [inlineScript, boundary.script])
    if (pattern.test(script)) throw new Error(`Viewer JavaScript contains forbidden ${label}.`);
}
if (!html.includes("AGFzbQ") && !html.includes("AGFzbQE")) {
  throw new Error("Embedded WebAssembly was not found in the viewer artifact.");
}
// The page's own policy; the Orchard boundary refuses workers in its own.
if (csp.includes("worker-src 'none'"))
  throw new Error("Viewer blocks the official Evo SDK Blob compilation worker.");
const expectedOrchardWasm = readFileSync(orchardWasmPath).toString("base64");
if (
  occurrences(boundary.script, expectedOrchardWasm) !== 1 ||
  occurrences(inlineScript, expectedOrchardWasm) !== 0
) {
  throw new Error(
    "Viewer must embed exactly one byte-identical pinned Orchard WASM module, in its Orchard boundary only.",
  );
}
// The trial decryption, by the name of the WASM export that runs it.
if (!boundary.script.includes(ORCHARD_SCAN_EXPORT) || inlineScript.includes(ORCHARD_SCAN_EXPORT))
  throw new Error("Viewer must run the Orchard trial decryption in its Orchard boundary only.");
assertEvoSdkReadOnly(evoSdkCheckedSources(root, "activity-viewer"), "Viewer source", root);

/**
 * The Orchard boundary frame of the page: sandboxed with scripts as its only capability, and its
 * srcdoc document with its own policy that opens no connection, worker or frame.
 */
function orchardBoundaryOf(page) {
  const frame = /<iframe\b[^>]*\bid="viewer-orchard-boundary"[^>]*>/u.exec(page)?.[0];
  if (frame === undefined) throw new Error("Viewer artifact has no Orchard boundary frame.");
  if (!/\bsandbox="allow-scripts"/u.test(frame))
    throw new Error("Orchard boundary must be sandboxed with scripts as its only capability.");
  for (const forbidden of [
    "allow-same-origin",
    "allow-downloads",
    "allow-forms",
    "allow-modals",
    "allow-popups",
    "allow-top-navigation",
  ])
    if (frame.includes(forbidden)) throw new Error(`Orchard boundary grants ${forbidden}.`);
  const escaped = /\bsrcdoc="([^"]*)"/u.exec(frame)?.[1];
  if (escaped === undefined) throw new Error("Orchard boundary frame has no srcdoc document.");
  const document = escaped
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
  assertSingleDocument(document, "Orchard boundary");
  const script = document.slice(
    document.indexOf("<script>") + "<script>".length,
    document.lastIndexOf("</script>"),
  );
  // A browser applies a <meta> policy only in <head>: one outside it would leave the frame
  // without its own policy while a check of the whole text still found it.
  const policy = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"\s*\/?\s*>/su;
  const head = /^<!doctype html>\s*<html lang="en">\s*<head>([\s\S]*?)<\/head>\s*<body\b/u.exec(
    document,
  )?.[1];
  const ownCsp = head === undefined ? undefined : policy.exec(head)?.[1];
  if (ownCsp === undefined || occurrences(document, 'http-equiv="Content-Security-Policy"') !== 1)
    throw new Error("Orchard boundary must state its one CSP in its <head>, before its <body>.");
  const expected = `default-src 'none'; script-src ${scriptHash(script)} 'wasm-unsafe-eval'; style-src ${styleHashOf(document)}; img-src 'none'; font-src 'none'; connect-src 'none'; worker-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`;
  if (normalizeCsp(ownCsp) !== normalizeCsp(expected))
    throw new Error("Orchard boundary CSP changed from the reviewed policy without network.");
  return {
    script,
    scriptHash: scriptHash(script),
    styleHash: styleHashOf(document),
    ids: uniqueIds(document, "Orchard boundary"),
  };
}

const actual = assertRecordedChecksum(html, pagePath, tool.artifactName, "Viewer");
console.log(`Verified separate network-enabled viewer artifact: ${actual}`);
