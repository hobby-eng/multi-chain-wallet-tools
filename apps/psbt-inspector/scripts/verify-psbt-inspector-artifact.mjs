import {
  assertNoUnsafeInline,
  assertRecordedChecksum,
  assertReviewedDynamicCode,
  assertTopBarTitle,
  assertTransportsRemoved,
  currentArtifact,
  occurrences,
  styleHashOf,
} from "../../../tooling/artifact-checks.mjs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { profileOfCommand } from "../../../tooling/build-profiles.mjs";
import { scanHelpLinks } from "../../../tooling/help-links.mjs";
import { compileFunction } from "node:vm";

const root = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
// The whole command line first: a misspelled option verified Multi-Chain's page (AUD-037-BLD002).
const profile = profileOfCommand();
const { tool, html, pagePath } = currentArtifact(
  root,
  profile,
  "psbt-inspector",
  "PSBT & Multisig Inspector",
);
assertReviewedDynamicCode(html, "psbt-inspector");
// Every help mark ends with its "More" link to its section of docs/HELP.md at this release's tag,
// opened apart, and no other link of the page leads to a web address.
scanHelpLinks(html, {
  replacement: "#reviewed-help-section",
  context: "PSBT & Multisig Inspector artifact",
});
const scriptStart = html.indexOf("<script>");
const scriptEnd = html.lastIndexOf("</script>");
if (scriptStart < 0 || scriptEnd <= scriptStart) {
  throw new Error("PSBT & Multisig Inspector artifact has no inline application script.");
}
const inlineScript = html.slice(scriptStart + "<script>".length, scriptEnd);
const inlineScriptHash = `'sha256-${createHash("sha256").update(inlineScript).digest("base64")}'`;
const expectedCsp = `default-src 'none'; script-src ${inlineScriptHash}${profile.id === "multi-chain" ? " 'wasm-unsafe-eval'" : ""}; style-src ${styleHashOf(html)}; img-src 'none'; font-src 'none'; connect-src 'none'; worker-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`;
const csp = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"\s*\/?\s*>/su.exec(
  html,
)?.[1];
if (csp !== expectedCsp)
  throw new Error(
    "PSBT & Multisig Inspector artifact CSP changed from the reviewed offline policy.",
  );
assertNoUnsafeInline(csp, "PSBT & Multisig Inspector");

for (const [marker, expected] of [
  ["<!doctype html>", 1],
  ["<style>", 1],
  ["</style>", 1],
  ["<script>", 1],
  ["</script>", 1],
]) {
  if (occurrences(html, marker) !== expected)
    throw new Error(`Expected ${expected} PSBT & Multisig Inspector ${marker} marker.`);
}
const normalizedHtml = html.replace(/\s+/gu, " ");
const containsMarker = (marker) =>
  html.includes(marker) || normalizedHtml.includes(marker.replace(/\s+/gu, " "));
for (const marker of [
  // The Release passport's Self-test cell and the full self-test's results.
  'id="psbt-self-test-summary"',
  'id="psbt-full-self-test-results"',
  // The passport cells that ReleasePassport writes.
  'id="psbt-build-version"',
  'id="psbt-build-date"',
  'id="psbt-build-edition"',
  'id="psbt-build-profile"',
  'id="psbt-build-coins"',
  'id="psbt-build-fingerprint"',
  'id="psbt-artifact-checksum-file"',
  'id="psbt-build-footer"',
  // Clear all and the line that says what a Clear emptied (ClearButtons).
  'id="clear-all"',
  'id="clear-status"',
  "PSBT & Multisig Inspector",
  profile.brandName,
  "Inspect PSBT",
  "Decode script",
  "Build multisig policy",
  "Verify message",
  "Transaction accounting",
  "Signing commitments / transaction mutability",
  "Sighash",
  "RBF",
  "Locktime",
  "Fee / current unsigned size",
  "Referenced previous output",
  "Complete previous transaction",
  "Previous transaction signature",
  "Payload hex",
  "Internally verified",
  "Transaction ID",
  "Virtual size",
  "scriptPubKey ASM",
  "Raw / advanced PSBT maps",
  "No PSBT metadata supplied",
  "Signing state",
  "Verify message",
  "No private key is requested",
  "This does not create a PSBT",
  "Portable output descriptor",
  "Miniscript fragment",
  "Compiled Script ASM",
  "Miniscript safety analysis",
  "Policy expression",
  "Recovery multisig · M-of-N now OR R-of-K later",
  "Flexible multisig · primary OR backup committee later",
  "Escalating timelocked recovery",
  "Decaying multisig",
  "Expanding multisig",
  "Flexible multisig",
  "Multisig wallet",
  "Build multisig outputs",
  "Experimental utility — do not use with real funds yet",
  "Compressed child public keys or account xpubs",
  "Input is detected automatically",
  "BIP67 <code>sortedmulti()</code> is selected by default",
  "Receive addresses",
  "Change addresses",
  "Advanced",
  "scroll-code",
  "Copy addresses",
  "Copy public keys",
  "Save selected",
  "wallet-basic-table",
  "wallet-inline-actions",
  "wallet-advanced-card",
  "Dash Purpose48 option:",
  "Dash Core signer option:",
  "individual single-signer receive addresses are not part of the multisig wallet",
  "private keys are needed only by signers when spending",
  "Supplied order · multi()",
  "BIP67 sorted · sortedmulti()",
  "Compressed child public keys or account xpubs",
  // The passport's line on what the build reads; its "?" says the rest, docs/HELP.md the details.
  "What this build reads",
  "It never signs or broadcasts a transaction.",
  "Network: blocked",
  "connect-src 'none'",
  "worker-src 'none'",
  "Release passport",
  "70736274ff",
  // The Policy shape's "?": a hashlock is a contract, an OP_RETURN output is spent by nobody, and
  // on Dash, whose canonical pages both have it, wallets may not sign a custom branch.
  "HTLC-like hashlock",
  "not ordinary multisig recovery",
  "OP_RETURN outputs cannot be spent",
  "wallets may not sign or recover a custom branch",
  "Descriptor wildcard index",
  "HTLC-like",
  "Miniscript hashlocks require exactly 32 preimage bytes",
  "Local 32-byte preimage &amp; HTLC commitment calculator",
  "Use in HTLC",
  "Compiled descriptor data",
  "Policy tree",
  "descriptor-path-card",
  profile.editionName,
  profile.id,
  tool.documentTitle,
])
  if (!containsMarker(marker))
    throw new Error(`PSBT & Multisig Inspector artifact is missing required marker: ${marker}`);
// The canonical Multi-Chain page inspects five chains, too many for its top bar, and names them in
// its passport; the Dash Community Edition's brand names its one chain.
assertTopBarTitle(html, profile, tool, "PSBT & Multisig Inspector artifact", "");
const profileMarkers =
  profile.id === "dash-community"
    ? [
        "This build inspects Dash PSBTs, scripts, and descriptors",
        'class="profile-brand-mark"',
        // The Dash theme files define the mark's colour (dash-theme-*.css).
        "--dash-brand-fill:",
      ]
    : [
        "This build inspects Bitcoin, Bitcoin Cash, Dash, Dogecoin, and Litecoin PSBTs, scripts, and descriptors",
        "Scure BTC Signer 2.5.0",
        "Custom Bitcoin Miniscript",
        "Taproot P2TR · Tapscript policy",
        "Taproot P2TR · MuSig2 key path",
        "all four hashlocks",
        "wrappers <code>a s c t d v j n l u</code>",
        "does not have a unique inverse Miniscript expression",
        "BIP-322 legacy, simple, full, and proof-of-funds",
      ];
for (const marker of profileMarkers)
  if (!containsMarker(marker))
    throw new Error(
      `PSBT & Multisig Inspector artifact is missing required profile marker: ${marker}`,
    );
// The mark is drawn in that colour: its circle takes the theme's fill (dash-community.css).
if (
  profile.id === "dash-community" &&
  !/\.profile-brand-mark svg circle\s*(?:,[^{]*)?\{[^}]*fill:\s*var\(--dash-brand-fill\)/u.test(
    html,
  )
) {
  throw new Error("Dash Community Inspector artifact does not recolour the Dash mark.");
}
// Every theme's fill differs from the mark's own blue, which the page's SVG names.
if (profile.id === "dash-community") {
  const fills = [...html.matchAll(/--dash-brand-fill:\s*([^;}]+)/gu)].map(([, value]) =>
    value.trim().toLowerCase(),
  );
  if (fills.length === 0 || fills.some((value) => value === "#008de4"))
    throw new Error("Dash Community Inspector artifact keeps the Dash mark's own blue.");
}
if (html.includes("__INLINE_SCRIPT_CSP__") || html.includes("/*__INLINE_")) {
  throw new Error("PSBT & Multisig Inspector artifact still contains an unexpanded build marker.");
}
// The page's first module removes the other transports (unlisted-transports.json), WebRTC among
// them, which `connect-src 'none'` does not cover; the page names none of them anywhere else.
assertTransportsRemoved(html, "PSBT & Multisig Inspector artifact", 1);
for (const forbidden of [
  /<script\b[^>]+src=/iu,
  /<link\b[^>]+href=/iu,
  /\blocalStorage\b/u,
  /\bsessionStorage\b/u,
  /\bindexedDB\b/u,
  /\bdocument\.cookie\b/u,
  /\binnerHTML\b/u,
  /\bfetch\s*\(/u,
  /sourceMappingURL/u,
]) {
  if (forbidden.test(html))
    throw new Error(
      `PSBT & Multisig Inspector artifact contains forbidden surface ${String(forbidden)}.`,
    );
}
const markupWithoutScript = html.slice(0, scriptStart) + html.slice(scriptEnd + "</script>".length);
if (profile.id === "dash-community") {
  if (
    markupWithoutScript.includes('value="bitcoin"') ||
    markupWithoutScript.includes('value="p2wsh"') ||
    markupWithoutScript.includes('value="p2tr"') ||
    markupWithoutScript.includes('value="p2tr-musig2"')
  ) {
    throw new Error(
      "Dash Community PSBT Inspector exposes a Bitcoin chain, SegWit wrapper, or Taproot wrapper control.",
    );
  }
  if (markupWithoutScript.includes("Scure BTC Signer 2.5.0")) {
    throw new Error("Dash Community PSBT Inspector discloses a Bitcoin-only MuSig2 dependency.");
  }
  if (
    markupWithoutScript.includes("custom-miniscript") ||
    markupWithoutScript.includes("Custom Bitcoin Miniscript")
  ) {
    throw new Error(
      "Dash Community PSBT Inspector exposes the Bitcoin-only custom Miniscript builder.",
    );
  }
  if (html.includes("btcutil-js") || html.includes("BIP0322-signed-message")) {
    throw new Error("Dash Community PSBT Inspector bundles the Bitcoin-only BIP-322 verifier.");
  }
  // The Multi-Chain Inspector's other coins, by name, id or address prefix, in code or markup.
  const otherCoin =
    /\b(?:litecoin|dogecoin|bitcoin[-\s]cash|bitcoincash|bchtest|CashTokens|MWEB|FORKID|SIGHASH_UTXOS|P2SH32)\b/iu.exec(
      html,
    );
  if (otherCoin !== null)
    throw new Error(`Dash Community PSBT Inspector names another coin: ${otherCoin[0]}.`);
}
const ids = [...markupWithoutScript.matchAll(/<[^>]+\sid="([^"]+)"/gu)].map((match) => match[1]);
if (new Set(ids).size !== ids.length)
  throw new Error("PSBT & Multisig Inspector artifact contains duplicate IDs.");
for (const match of html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/gu)) {
  if (!ids.includes(match[1]))
    throw new Error(`PSBT & Multisig Inspector label references missing control #${match[1]}.`);
}
try {
  compileFunction(inlineScript);
} catch (cause) {
  throw new Error(`PSBT & Multisig Inspector JavaScript is invalid: ${String(cause)}`);
}
const actual = assertRecordedChecksum(
  html,
  pagePath,
  tool.artifactName,
  "PSBT & Multisig Inspector",
);
console.log(`Verified offline PSBT & Multisig Inspector artifact: ${actual}`);
