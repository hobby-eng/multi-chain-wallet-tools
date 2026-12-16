import {
  assertNoUnsafeInline,
  assertRecordedChecksum,
  assertReviewedDynamicCode,
  assertScannerDashPage,
  assertTopBarTitle,
  currentArtifact,
  transportNamePatterns,
  occurrences,
  sourceFiles,
  styleHashOf,
} from "../../../tooling/artifact-checks.mjs";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyProfileTemplate, profileOfCommand } from "../../../tooling/build-profiles.mjs";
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
const { tool, html, pagePath } = currentArtifact(
  root,
  profile,
  "discovery-scanner",
  "Discovery Scanner",
);
const sourceRoot = resolve(root, "apps/discovery-scanner/src");
const orchardWasmPath = resolve(
  root,
  "packages/dash-shielded-wasm/generated/dash_shielded_wasm_bg.wasm",
);
const vaultTemplate = applyProfileTemplate(
  readFileSync(resolve(sourceRoot, "index.html"), "utf8"),
  profile,
  tool,
);
const shellTemplate = applyProfileTemplate(
  readFileSync(resolve(sourceRoot, "shell.html"), "utf8"),
  profile,
  tool,
);

function idsIn(markup) {
  return [...markup.matchAll(/\sid="([^"]+)"/gu)].map((match) => match[1]);
}

function assertNoDuplicateIds(markup, label) {
  const ids = idsIn(markup);
  if (new Set(ids).size !== ids.length) throw new Error(`${label} contains duplicate HTML IDs.`);
  return ids;
}

const SHA256_SOURCE = /'sha256-[A-Za-z0-9+/]+=*'/gu;
const expectedOuterCsp =
  /^default-src 'none'; script-src ('sha256-[A-Za-z0-9+/]+=*' 'sha256-[A-Za-z0-9+/]+=*') 'wasm-unsafe-eval'; style-src ('sha256-[A-Za-z0-9+/]+=*' 'sha256-[A-Za-z0-9+/]+=*'); connect-src https:; worker-src blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'$/u;
const csp = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"\s*\/?\s*>/u.exec(
  html,
)?.[1];
const outerCsp = csp === undefined ? null : expectedOuterCsp.exec(csp);
if (outerCsp === null) {
  throw new Error("Recovery shell CSP changed from the reviewed isolated-network policy.");
}
assertNoUnsafeInline(csp, "Recovery shell");
if (csp.includes("'unsafe-eval'")) throw new Error("Recovery CSP must never grant 'unsafe-eval'.");

assertReviewedDynamicCode(html, "discovery-scanner");
// Every help mark ends with its "More" link to its section of docs/HELP.md at this release's tag,
// opened apart, and no other link of the page leads to a web address.
scanHelpLinks(html, {
  replacement: "#reviewed-help-section",
  context: "Discovery Scanner artifact",
});
const scriptStart = html.indexOf("<script>");
const scriptEnd = html.lastIndexOf("</script>");
const styleStart = html.indexOf("<style>");
const styleEnd = html.indexOf("</style>", styleStart);
if (scriptStart < 0 || scriptEnd <= scriptStart || styleStart < 0 || styleEnd <= styleStart) {
  throw new Error("Discovery Scanner artifact has no complete isolation-shell script/style pair.");
}
const inlineScript = html.slice(scriptStart + "<script>".length, scriptEnd);
const shellScriptHash = `'sha256-${createHash("sha256").update(inlineScript).digest("base64")}'`;
if (!csp.includes(shellScriptHash))
  throw new Error("Recovery shell CSP hash does not match its inline script bytes.");
// A srcdoc document inherits the shell's policy, so script-src and style-src each name the shell's
// own element and the vault's, whose own policy names its hash a second time.
for (const [directive, sources, own] of [
  ["script", outerCsp[1], shellScriptHash],
  ["style", outerCsp[2], styleHashOf(html)],
]) {
  const hashes = [...sources.matchAll(SHA256_SOURCE)].map((match) => match[0]);
  if (new Set(hashes).size !== 2 || !hashes.includes(own))
    throw new Error(
      `Recovery shell CSP must authorize exactly the shell and inherited srcdoc-vault ${directive} hashes.`,
    );
  const inheritedVaultHash = hashes.find((hash) => hash !== own);
  if (inheritedVaultHash === undefined || occurrences(html, inheritedVaultHash) < 2)
    throw new Error(
      `Recovery shell CSP does not repeat the embedded vault ${directive} hash required by srcdoc CSP inheritance.`,
    );
}
try {
  compileFunction(inlineScript);
} catch (cause) {
  throw new Error(`Recovery isolation-shell JavaScript is syntactically invalid: ${String(cause)}`);
}

const outerIds = assertNoDuplicateIds(shellTemplate, "Recovery shell template");
for (const id of ["recovery-secret-vault", "recovery-shell-error"]) {
  if (!outerIds.includes(id)) throw new Error(`Recovery shell is missing required element #${id}.`);
}
const iframe = /<iframe\b[^>]+id="recovery-secret-vault"[^>]*>/u.exec(shellTemplate)?.[0];
if (iframe === undefined || !/\bsandbox="allow-scripts"/u.test(iframe)) {
  throw new Error(
    "Recovery Secret Vault must be sandboxed with scripts as its only sandbox capability.",
  );
}
for (const forbidden of [
  "allow-downloads",
  "allow-same-origin",
  "allow-forms",
  "allow-popups",
  "allow-top-navigation",
]) {
  if (iframe.includes(forbidden))
    throw new Error(`Recovery Secret Vault unexpectedly grants ${forbidden}.`);
}

const vaultCsp =
  /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"\s*\/?\s*>/u.exec(
    vaultTemplate,
  )?.[1] ?? "";
if (!/(?:^|;)\s*connect-src\s+'none'\s*(?:;|$)/u.test(vaultCsp)) {
  throw new Error("Recovery Secret Vault must enforce connect-src 'none'.");
}
if (!/(?:^|;)\s*worker-src\s+'none'\s*(?:;|$)/u.test(vaultCsp)) {
  throw new Error("Recovery Secret Vault must enforce worker-src 'none'.");
}
if (!/(?:^|;)\s*style-src __INLINE_STYLE_CSP__\s*(?:;|$)/u.test(vaultCsp))
  throw new Error(
    "Recovery Secret Vault style policy no longer uses a build-time SHA-256 placeholder.",
  );
if (!/script-src __VAULT_SCRIPT_CSP__ 'wasm-unsafe-eval'/u.test(vaultCsp)) {
  throw new Error(
    "Recovery Secret Vault script policy no longer uses a build-time SHA-256 placeholder.",
  );
}
const unexpandedMarker = /__[A-Z][A-Z0-9_]+__|\/\*__INLINE_/u.exec(html)?.[0];
if (unexpandedMarker !== undefined) {
  throw new Error(
    `Discovery Scanner artifact still contains unexpanded build marker ${unexpandedMarker}.`,
  );
}
if (!html.includes("connect-src 'none'"))
  throw new Error("Embedded Recovery Secret Vault CSP is missing from the artifact.");
if (!html.includes("connect-src https:"))
  throw new Error("Recovery Network Worker shell has no HTTPS permission.");
// The Network Worker keeps the shell's connect-src https: for Dash Platform's evonodes, found at run
// time; its fetch admits only its providers' origins and public evonodes. The page holds the list
// of transports three times: in the shell's allowlist module, in the worker's and in the vault's
// removal module. The workers that the shell and the Network Worker start keep the policy, so the
// page holds only the reviewed ones' texts and constructions (the build script ran the same checks).
assertScannerDashPage(html);

const vaultIds = assertNoDuplicateIds(vaultTemplate, "Recovery Secret Vault template");
for (const requiredId of [
  "recovery-form",
  "recovery-network",
  "recovery-account",
  "seed-source-tab",
  "public-source-tab",
  "seed-source-panel",
  "public-input",
  "seed-mode-tabs",
  "watch-only-keys",
  "watch-only-minimum",
  "watch-only-detection",
  "seed-coverage",
  "single-mnemonic",
  "single-passphrase",
  "batch-mnemonics",
  "batch-passphrases",
  "batch-concurrency",
  "reveal-recovery-input",
  "scan-core",
  "core-receive-count",
  "core-change-count",
  "scan-legacy-core",
  "legacy-core-count",
  "scan-coinjoin",
  "coinjoin-external-count",
  "coinjoin-internal-count",
  "scan-identity-funding",
  "identity-funding-count",
  "scan-provider-collateral",
  "provider-collateral-count",
  "coinjoin-path-preview",
  "platform-address-count",
  "identity-start-index",
  "identity-gap-limit",
  "identity-scan-limit",
  "request-concurrency",
  "include-used-zero-balance",
  "scan-shielded",
  "scan-estimate",
  "large-scan-warning",
  "large-scan-lookups",
  "large-scan-confirm",
  "start-recovery-scan",
  "start-recovery-scan-label",
  "cancel-recovery-scan",
  "clear-recovery",
  "clear-status",
  "recovery-progress",
  "recovery-wallet-progress",
  "recovery-results",
  "recovery-result-tabs",
  "recovery-result-list",
  "export-recovery-csv",
  "export-recovery-json",
  "export-recovery-xlsx",
  "recovery-build-footer",
  "recovery-crypto-self-test-status",
  "recovery-crypto-self-test-details",
  "recovery-self-test-summary",
  // The full self-test: its button, status, "Full:" line and folded results.
  "recovery-full-self-test",
  "recovery-full-self-test-status",
  "recovery-full-self-test-summary",
  "recovery-full-self-test-results",
  "recovery-full-self-test-results-title",
  "recovery-full-self-test-result",
  "recovery-build-version",
  "recovery-build-date",
  "recovery-runtime",
  "recovery-build-fingerprint",
  "recovery-artifact-checksum-file",
  "recovery-build-edition",
  "recovery-build-profile",
]) {
  if (!vaultIds.includes(requiredId))
    throw new Error(`Recovery Secret Vault is missing required element #${requiredId}.`);
}
if (profile.id === "dash-community" && vaultIds.includes("recovery-coin")) {
  throw new Error(
    "Dash Community Discovery Scanner artifact must omit the single-coin selector from its HTML.",
  );
}
if (profile.id === "multi-chain" && !vaultIds.includes("recovery-coin")) {
  throw new Error("Multi-Chain Discovery Scanner artifact is missing its coin selector.");
}
for (const id of [
  "custom-path-options",
  "scan-custom-path",
  "custom-path-field",
  "custom-path-template",
  "custom-path-format",
  "custom-path-count",
]) {
  if (!vaultIds.includes(id))
    throw new Error(`Discovery Scanner artifact is missing extensible custom-path control #${id}.`);
}
// The EVM networks' sections are named from their rows; evmArtifactMarkers() below checks them.
for (const marker of ["Bitcoin wallet addresses"]) {
  if (profile.id === "multi-chain" && !html.includes(marker)) {
    throw new Error(`Multi-Chain Discovery Scanner artifact is missing its ${marker} adapter.`);
  }
  if (profile.id === "dash-community" && html.includes(marker)) {
    throw new Error(`Dash Community recovery vault unexpectedly bundles the ${marker} adapter.`);
  }
}
// Every EVM network of the EVM network table in the Multi-Chain Edition, none in the Dash
// Community one.
const evmMarkers = evmArtifactMarkers();
for (const marker of profile.id === "multi-chain" ? evmMarkers.required : []) {
  if (!html.includes(marker))
    throw new Error(
      `Multi-Chain Discovery Scanner artifact is missing EVM network marker ${marker}.`,
    );
}
for (const marker of profile.id === "dash-community" ? evmMarkers.forbidden : []) {
  if (html.includes(marker))
    throw new Error(
      `Dash Community Discovery Scanner artifact names EVM network marker ${marker}.`,
    );
}
// Every account coin of the account coin table in the Multi-Chain Edition, none in the Dash
// Community one.
const accountMarkers = accountArtifactMarkers();
for (const marker of profile.id === "multi-chain" ? accountMarkers.required : []) {
  if (!html.includes(marker))
    throw new Error(
      `Multi-Chain Discovery Scanner artifact is missing account coin marker ${marker}.`,
    );
}
for (const marker of profile.id === "dash-community" ? accountMarkers.forbidden : []) {
  if (html.includes(marker))
    throw new Error(
      `Dash Community Discovery Scanner artifact names account coin marker ${marker}.`,
    );
}
// Every stablecoin of the token table with its identifiers and the token operation in the
// Multi-Chain Edition, none of them in the Dash Community one.
const tokenMarkers = tokenArtifactMarkers("discovery-scanner");
for (const marker of profile.id === "multi-chain" ? tokenMarkers.required : []) {
  if (!html.includes(marker))
    throw new Error(`Multi-Chain Discovery Scanner artifact is missing token marker ${marker}.`);
}
for (const marker of profile.id === "dash-community" ? tokenMarkers.forbidden : []) {
  if (html.includes(marker))
    throw new Error(`Dash Community Discovery Scanner artifact names token marker ${marker}.`);
}
// Cardano's provider, its key header and the vault's field in the Multi-Chain Edition, none of
// them in the Dash Community one, and no embedded key or key in a URL in either.
const cardanoMarkers = cardanoArtifactMarkers();
for (const marker of profile.id === "multi-chain" ? cardanoMarkers.required : []) {
  if (!html.includes(marker))
    throw new Error(
      `Multi-Chain Discovery Scanner artifact is missing Cardano provider marker ${marker}.`,
    );
}
for (const marker of profile.id === "dash-community" ? cardanoMarkers.forbidden : []) {
  if (html.includes(marker))
    throw new Error(
      `Dash Community Discovery Scanner artifact names Cardano provider marker ${marker}.`,
    );
}
for (const pattern of cardanoMarkers.leaks) {
  if (pattern.test(html))
    throw new Error(
      `Discovery Scanner artifact holds a Demeter key where the reader never puts one (${pattern}).`,
    );
}
for (const marker of [
  "Custom derivation path",
  "Custom path template",
  "Address format",
  "Minimum addresses",
  "{index}",
]) {
  if (!html.includes(marker))
    throw new Error(
      `Discovery Scanner artifact is missing its generic custom-path marker: ${marker}`,
    );
}
// The watch-only path screens its inputs with the public-input guard, whose known answers must
// run at startup with the rest (AUD-023-BLD007).
if (
  !html.includes(
    "Public-input guard refuses phrases, WIF, extended private keys, Ed25519 secret keys, DER private keys, secret seeds and codex32 records",
  )
)
  throw new Error("Discovery Scanner artifact lacks the public-input guard's startup check.");
for (const match of vaultTemplate.matchAll(/<label\b[^>]*\bfor="([^"]+)"/gu)) {
  if (!vaultIds.includes(match[1]))
    throw new Error(`Recovery label references missing control #${match[1]}.`);
}

/** `text` with each Latin-1 character outside ASCII written as `${slash}xHH`, as a script string holds it. */
const escapeLatin1 = (text, slash) =>
  text.replace(
    /[\u0080-ÿ]/gu,
    (character) => `${slash}x${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

for (const marker of [
  "Wallet Discovery Scanner",
  "Opaque-origin Secret Vault",
  "Use a trusted computer.",
  "What the scan covers",
  "warning-callout public-key-scope",
  "candidate-network-privacy",
  "Core receive minimum",
  "Core change minimum",
  "Platform minimum per receive/change chain",
  "Identity empty-gap limit",
  "Platform identities",
  "Reads every encrypted note of the Orchard shielded pool",
  "spent or previously used resources with zero balance",
  "CoinJoin",
  "Legacy mobile per branch",
  "Discovered Identity funding details",
  "Masternode holdings minimum",
  "Masternode holdings",
  "Where DashSync and dashj keep the 1,000 DASH collateral",
  "Scan components for this result",
  "component-result-tab",
  "20 addresses after the last used address",
  "Self-test running",
  "ALL RESULTS",
  "STANDARD-WALLET HANDOFF",
  "Run a new scan",
  "bounded-memory page stream",
  "Dash Mobile CoinJoin · DIP9",
  "The separate CoinJoin receive and change chains (DIP9)",
  "Identity registration funding",
  "shows the Core asset-lock transaction that funded each registration",
  "Legacy mobile Core",
  "Older Dash Wallet for Android backups, which keep coins",
  "Dash Core",
  "The BIP44 receive and change chains of a standard Dash wallet",
  "Dash Mobile CoinJoin · DIP9 paths for the selected network",
  "m/9'/5'/4'/0'/0/i",
  "CoinJoin external minimum",
  "CoinJoin internal minimum",
  "No funded Dash Mobile CoinJoin · DIP9 address was found in this section and scanned range.",
  "core.address-info",
  "Release passport",
  "Run the full self-test",
  "Full self-test results",
  // The full self-test's note: the Scanner has no slower checks than its startup ones.
  SELF_TEST_TEXT.startupChecksOnly,
  "Embedded dependency versions and licenses:",
  "Dash Identity mainnet / DIP13",
  "Dash Identity testnet / DIP13",
  "Wallet-wide located balances",
  "Detailed results by recovery type",
  "Identity credits",
  "Lifetime self/change",
  "Spent at pool position",
  "section_lifetime_received_dash",
  "No funded Dash Core L1 address was found in this section and scanned range.",
  DASH_MARK_CREDIT,
  "wallet-discovery-report",
  "Blocked ",
  "Dash Platform DAPI",
  "DashScan",
  "recovery CSV report export",
  "recovery JSON report export",
  "xlsx",
  "isolated-network-worker-v1",
  "core.address-info",
  "core.transaction",
  "platform.address-history",
  "platform.identity-by-public-key-hash",
  "platform.identity-history",
  "shielded.page",
  "utxo.addresses",
  "evm.accounts",
  "ckd-recovery-export-request-v1",
]) {
  // The vault's page is a script string, where the bundler writes "·" and "©" as \xB7 and \xA9.
  const escapedMarker = escapeLatin1(marker, "\\");
  const srcdocEscapedMarker = escapeLatin1(marker, "\\\\");
  if (
    !html.includes(marker) &&
    !html.includes(escapedMarker) &&
    !html.includes(srcdocEscapedMarker)
  ) {
    throw new Error(`Discovery Scanner artifact is missing required marker: ${marker}`);
  }
}
if (profile.id === "dash-community" && !html.includes('class="profile-brand-mark"')) {
  throw new Error(
    "Dash Community Discovery Scanner artifact is missing the official Dash brand mark.",
  );
}
if (profile.id === "multi-chain" && html.includes('class="profile-brand-mark"')) {
  throw new Error(
    "Multi-Chain Discovery Scanner artifact must not display the Dash-only brand mark.",
  );
}
assertTopBarTitle(html, profile, tool, "Discovery Scanner artifact");
for (const marker of [profile.editionName, profile.id, tool.documentTitle]) {
  if (!html.includes(marker))
    throw new Error(`Discovery Scanner artifact is missing profile marker: ${marker}`);
}

if (occurrences(html, "Embedded dependency versions and licenses") !== 1) {
  throw new Error(
    "Recovery dependency versions must appear exactly once inside the Release passport.",
  );
}
if (html.includes('<span class="recovery-brand-mark">D</span>'))
  throw new Error("Recovery still contains the old homemade Dash letter mark.");
if (html.includes("Spent / not spendable"))
  throw new Error(
    "Recovery exposes spent Orchard notes in the default spendable-only presentation.",
  );

for (const id of ["core-receive-count", "core-change-count", "platform-address-count"]) {
  const tag = new RegExp(`<input[^>]+id="${id}"[^>]*>`, "u").exec(vaultTemplate)?.[0];
  if (tag === undefined) throw new Error(`Recovery count input #${id} is missing.`);
  if (/\bmax=/u.test(tag))
    throw new Error(`Recovery count input #${id} has an artificial HTML maximum.`);
}
const startButtonTag = /<button[^>]+id="start-recovery-scan"[^>]*>/u.exec(vaultTemplate)?.[0];
if (startButtonTag === undefined || !/\btype="button"/u.test(startButtonTag)) {
  throw new Error(
    "Recovery start control must be a non-submit button because the Secret Vault intentionally lacks allow-forms.",
  );
}
for (const [pattern, label] of [
  [/\blocalStorage\b/u, "localStorage"],
  [/\bsessionStorage\b/u, "sessionStorage"],
  [/\bindexedDB\b/u, "IndexedDB"],
  [/\bdocument\.cookie\b/u, "cookie access"],
  [/\bdata-(?:copy-value|value)\s*=/iu, "secret-bearing data attribute"],
  [/sourceMappingURL/u, "source map reference"],
  [/<script\b[^>]+src=/iu, "external script"],
  [/<link\b[^>]+href=/iu, "external stylesheet"],
]) {
  if (pattern.test(html))
    throw new Error(`Discovery Scanner artifact contains forbidden ${label}.`);
}
if (!html.includes("AGFzbQ") && !html.includes("AGFzbQE"))
  throw new Error("Embedded WebAssembly was not found in the Discovery Scanner artifact.");
const expectedOrchardWasm = readFileSync(orchardWasmPath).toString("base64");
if (occurrences(html, expectedOrchardWasm) !== 1) {
  throw new Error("Recovery does not embed exactly one byte-identical pinned Orchard WASM module.");
}

const allRecoverySources = sourceFiles(sourceRoot);
const vaultSources = allRecoverySources
  .filter(
    ({ path }) =>
      !/(?:network-service|network-worker|recovery-http|platform-explorer-values|network-validation|dash-core-network|dash-platform-network|shell)\.ts$/u.test(
        path,
      ),
  )
  .map(({ text }) => text)
  .join("\n");
// The vault's bundle names no transport outside its removal's list (the build script checks it);
// its own sources name none at all.
for (const [pattern, label] of [
  [/@dashevo\/evo-sdk/u, "Evo SDK import"],
  [/\bEvoSDK\b/u, "Evo SDK reference"],
  [/\bglobalThis\.fetch\b/u, "global fetch"],
  [/(?:^|[^.\w])fetch\s*\(/mu, "direct fetch call"],
  ...transportNamePatterns(),
  [/URL\.createObjectURL/u, "direct object-URL creation"],
  [/\.download\s*=/u, "direct download initiation"],
]) {
  if (pattern.test(vaultSources))
    throw new Error(`Recovery Secret Vault source contains forbidden ${label}.`);
}

const reviewedProtocolPaths = [
  resolve(root, "packages/network-boundary/src/recovery-protocol.ts"),
  resolve(root, "packages/network-boundary/src/dash-recovery-protocol.ts"),
  resolve(root, "packages/network-boundary/src/public-recovery-protocol.ts"),
];
const networkSources = [
  ...reviewedProtocolPaths,
  resolve(sourceRoot, "network-service.ts"),
  resolve(sourceRoot, "network-validation.ts"),
  resolve(sourceRoot, "dash-core-network.ts"),
  resolve(sourceRoot, "dash-platform-network.ts"),
  resolve(sourceRoot, "recovery-http.ts"),
  resolve(sourceRoot, "platform-explorer-values.ts"),
  resolve(root, "packages/network-boundary/src/request-validation.ts"),
  resolve(root, "packages/network-boundary/src/worker-runtime.ts"),
]
  .map((path) => readFileSync(path, "utf8"))
  .join("\n");
for (const [pattern, label] of [
  [
    /mnemonicToSeed|assertValidMnemonic|\bmnemonic\b|\bpassphrase\b/iu,
    "mnemonic/passphrase handling",
  ],
  [/deriveDash|rootFromSeed|fullViewingKey|spendingKey/iu, "secret derivation"],
  [/secret-guard|SecretEgressGuard/iu, "Secret Vault guard import"],
]) {
  if (pattern.test(networkSources))
    throw new Error(`Recovery Network Worker source contains forbidden ${label}.`);
}
// The compatibility facade only re-exports these focused contracts. Inspect the
// contracts themselves so moving an operation out of the former monolith cannot
// silently weaken the reviewed-operation allowlist.
const protocolSource = reviewedProtocolPaths.map((path) => readFileSync(path, "utf8")).join("\n");
if (/\burl\s*:/iu.test(protocolSource))
  throw new Error("Recovery Network RPC must not accept an arbitrary URL.");
for (const operation of [
  "ping",
  "core.status",
  "core.tip",
  "core.address-info",
  "core.address-history",
  "platform.addresses",
  "platform.address-history",
  "platform.identity-by-public-key-hash",
  "platform.identity-history",
  "shielded.page",
  "cardano.stake-accounts",
  "cardano.stake-account-detail",
]) {
  // Either quote: the check reads source code, whose formatting may change.
  if (
    ![`operation: "${operation}"`, `operation: '${operation}'`].some((form) =>
      protocolSource.includes(form),
    )
  )
    throw new Error(`Recovery RPC is missing reviewed operation ${operation}.`);
}

assertEvoSdkReadOnly(evoSdkCheckedSources(root, "discovery-scanner"), "Recovery source", root);

const actual = assertRecordedChecksum(html, pagePath, tool.artifactName, "Recovery");
console.log(`Verified sandboxed Discovery Scanner artifact: ${actual}`);
