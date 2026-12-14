import { WASM_MODULES } from "./wasm-modules.mjs";
import { verifyToolchainProjections } from "./toolchain-pins.mjs";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILD_PROFILES, getToolBuild, profileToolIds } from "./build-profiles.mjs";
import { formatEnglishList, PRODUCT_FACTS, readReleaseMetadata } from "./project-metadata.mjs";
import { renderDashDistributionDocs } from "./sync-dash-distribution-docs.mjs";
import { checkMnemoCodeWasm } from "./sync-mnemocode-wasm.mjs";
import { UNICODE_VERSION as NFKD_UNICODE_VERSION } from "./generate-unicode-nfkd.mjs";
import { ACCOUNT_COINS, accountProviderHost } from "./account-coins.mjs";
import { EVM_NETWORKS } from "./evm-networks.mjs";
import { ACTIVITY_VIEWER_COINS } from "./profile-template.mjs";
import { discoveryRegistrySource } from "./discovery-composition.mjs";
import { parseToolFeatureOptions } from "./tool-feature-options.mjs";
import { assertDashPlatformRecords } from "./dash-platform-records.mjs";
import { RELEASE_PASSPORT_PARTS } from "./release-passports.mjs";
import { assertJavaScriptLicenses } from "./javascript-licenses.mjs";
import { assertDashWasmSdkLicenses } from "./dash-wasm-sdk-licenses.mjs";
import { CARDANO_PROVIDER } from "./cardano-provider.mjs";
import { CARDANO_TEXTS } from "../packages/public-data-providers/src/cardano/cardano-facts.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Formatting a producer's licence would break its reviewed byte identity. Verify those bytes first.
const MNEMOCODE_VERSION = checkMnemoCodeWasm(root).version;
verifyToolchainProjections(root);
const release = readReleaseMetadata(root);
renderDashDistributionDocs(root, "0".repeat(40));
const read = (path) => readFileSync(resolve(root, path), "utf8");
const requireText = (text, expected, label) => {
  if (!text.includes(expected)) throw new Error(`${label} is out of sync; expected: ${expected}`);
};
const integerConstant = (text, name) => {
  const match = text.match(new RegExp(`export const ${name} = (\\d+);`, "u"));
  if (match === null) throw new Error(`Missing canonical constant ${name}.`);
  return Number(match[1]);
};

const dashProtocol = read("packages/network-boundary/src/dash-recovery-protocol.ts");
const publicProtocol = read("packages/network-boundary/src/public-recovery-protocol.ts");
const recoveryProtocol = read("packages/network-boundary/src/recovery-protocol.ts");
const identity = read("apps/discovery-scanner/src/coins/dash/identity-scanner.ts");
const requestProtocols = `${recoveryProtocol}\n${dashProtocol}\n${publicProtocol}`;
const networkOperationCount = new Set(
  [...requestProtocols.matchAll(/operation:\s*["']([^"']+)["']/gu)].map((match) => match[1]),
).size;
const coreBatch = integerConstant(dashProtocol, "RECOVERY_CORE_ADDRESS_BATCH");
const platformBatch = integerConstant(dashProtocol, "RECOVERY_PLATFORM_ADDRESS_BATCH");
const identityConcurrency = Number(
  identity.match(/^const IDENTITY_QUERY_CONCURRENCY = (\d+);/mu)?.[1],
);
if (!Number.isSafeInteger(identityConcurrency))
  throw new Error("Missing canonical Identity concurrency.");

const rootReadme = read("README.md");
const audit = read("SECURITY_AUDIT.md");
const architecture = read("docs/ARCHITECTURE.md");
const dashReport = read("docs/reference/DASH_IMPLEMENTATION.md");
const scannerSecurity = read("apps/discovery-scanner/SECURITY.md");
const notices = read("THIRD_PARTY_NOTICES.md");
const scannerEstimate = read("apps/discovery-scanner/src/scan-estimate.ts");
// The Scanner's coin registry as the canonical Multi-Chain build composes it, the one it ships.
const scannerRegistry = discoveryRegistrySource(
  root,
  parseToolFeatureOptions("discovery-scanner", BUILD_PROFILES["multi-chain"], []),
);
/** Whether the composed registry holds the coin `id`: its own adapter, or a factory of its row. */
const composesCoin = (id) =>
  scannerRegistry.includes(`${id.toUpperCase()}_RECOVERY_ADAPTER`) ||
  new RegExp(String.raw`\bcreate\w+RecoveryAdapter\(\{"id":${JSON.stringify(id)},`, "u").test(
    scannerRegistry,
  );
const multiChainDerivationRegistry = read(
  "packages/coin-protocols/src/coins/multi-chain-registry-profile.ts",
);
const reproducibleBuildWrapper = read("tooling/build-reproducible.sh");

requireText(
  rootReadme,
  formatEnglishList(PRODUCT_FACTS.multiChainCoins),
  "README Multi-Chain coin list",
);
for (const capability of PRODUCT_FACTS.dashCommunityCapabilities) {
  requireText(audit, capability, "Dash Community capability list");
}
for (const [index, coinId] of PRODUCT_FACTS.multiChainCoinIds.entries()) {
  if (!composesCoin(coinId))
    throw new Error(
      `Multi-Chain discovery registry coin ${index + 1} is out of sync; expected: ${coinId}`,
    );
  requireText(
    multiChainDerivationRegistry,
    `${coinId.toUpperCase()}_COIN_ADAPTERS`,
    `Multi-Chain derivation registry coin ${index + 1}`,
  );
  if (!ACTIVITY_VIEWER_COINS.some(({ id }) => id === coinId))
    throw new Error(
      `Multi-Chain Activity Viewer coin ${index + 1} is out of sync; expected: ${coinId}`,
    );
}
// Every EVM network of the EVM network table and every account coin of the account coin table, by
// name and endpoint, where a reader looks for it.
for (const [path, text] of [
  ["README.md", rootReadme],
  ["apps/discovery-scanner/README.md", read("apps/discovery-scanner/README.md")],
  ["THIRD_PARTY_NOTICES.md", notices],
]) {
  for (const { label, networks } of EVM_NETWORKS) {
    requireText(text, label, `${path} EVM network`);
    for (const { rpc } of Object.values(networks))
      requireText(text, new URL(rpc).host, `${path} EVM network endpoint`);
  }
  // Every account coin of the account coin table, by name and endpoint, likewise.
  for (const row of ACCOUNT_COINS) {
    requireText(text, row.label, `${path} account coin`);
    requireText(text, accountProviderHost(row), `${path} account coin endpoint`);
  }
}
// Cardano's provider notice, which the pages show from CARDANO_TEXTS, quoted word for word where a
// reader learns what a Cardano lookup needs, with the provider's host.
for (const path of [
  "apps/activity-viewer/README.md",
  "apps/discovery-scanner/README.md",
  `docs/releases/${release.tag}.md`,
  "SECURITY_AUDIT.md",
]) {
  const text = read(path);
  requireText(text, CARDANO_TEXTS.keyNotice, `${path} Cardano provider notice`);
  requireText(text, CARDANO_PROVIDER.host, `${path} Cardano provider host`);
}
for (const tool of PRODUCT_FACTS.tools) requireText(audit, tool, "Security audit tool list");
requireText(
  scannerSecurity,
  `only ${networkOperationCount} fixed read operations`,
  "Discovery network-operation count",
);
requireText(dashReport, `batches of ${coreBatch}`, "Dash Core batch size");
requireText(dashReport, `batches of ${platformBatch}`, "Dash Platform batch size");
requireText(
  dashReport,
  `At most ${identityConcurrency} Identity proof requests`,
  "Identity concurrency",
);
// The records that cite the reviewed Platform release and the pinned Dash SDK tarballs.
assertDashPlatformRecords({ reference: dashReport, notices });
requireText(
  scannerEstimate,
  "about ${identities.toLocaleString()} identity proof calls per seed phrase",
  "Identity request estimate",
);

requireText(
  reproducibleBuildWrapper,
  'exec node "$root/tooling/build-reproducible.mjs" "$@"',
  "Canonical build wrapper dispatch",
);

for (const profile of Object.values(BUILD_PROFILES)) {
  for (const toolId of profileToolIds(profile)) {
    const relative = `dist/${getToolBuild(profile, toolId).artifactRelativePath}`;
    const documentation = `${rootReadme}\n${architecture}\n${read(`apps/${toolId}/README.md`)}`;
    requireText(documentation, relative, `${profile.editionName} ${toolId} artifact path`);
  }
}

const forbiddenCurrentText = [
  "Taproot_Key_Deriver.html",
  "Historical Bitcoin-only baseline",
  "Mnemonic recovery scanner",
  "currently its only adapter",
  "batches of 50",
  "only ten fixed read operations",
  "prior Recovery artifact",
];
for (const [path, text] of [
  ["README.md", rootReadme],
  ["SECURITY_AUDIT.md", audit],
  ["docs/reference/DASH_IMPLEMENTATION.md", dashReport],
  ["docs/ARCHITECTURE.md", architecture],
  ["apps/activity-viewer/README.md", read("apps/activity-viewer/README.md")],
  ["apps/discovery-scanner/README.md", read("apps/discovery-scanner/README.md")],
]) {
  for (const forbidden of forbiddenCurrentText) {
    if (text.includes(forbidden))
      throw new Error(`${path} contains stale current-release text: ${forbidden}`);
  }
}

function markdownFiles(directory, output = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if ([".git", ".pnpm-store", "dist", "node_modules", "target"].includes(entry.name)) continue;
    // Ignored, frozen audit evidence contains machine-local links from its own historical run.
    // Each audit validates those bindings separately; they are not current project documents.
    if (directory === resolve(root, "docs/audits") && /^AUD-\d+-evidence$/u.test(entry.name))
      continue;
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) markdownFiles(path, output);
    else if (entry.name.endsWith(".md")) output.push(path);
  }
  return output;
}
// Upstream files vendored byte for byte keep their links, which are relative to their own repository.
const VENDORED_UPSTREAM_MARKDOWN = new Set([
  resolve(root, "packages/recovery-mnemocode-wasm/THIRD_PARTY_NOTICES.md"),
]);
/**
 * Links of hash-bound audit records whose targets are gone, each named here and kept as it was:
 * the reports collected in the 0.1.5 record link source files that later changes removed, and the
 * draft notes of v0.1.5, renamed when that version became v0.2.0; the AUD-030 parity matrix, whose
 * bytes AUD-030 and AUD-034 record, links a sibling repository's file that the sibling's current
 * history no longer holds (MnemoCode's AUD-021 harness notes; MnemoCode's audits now run from
 * AUD-001 again). Every other link is checked, the version records' included.
 */
const FROZEN_LINKS = new Map([
  [
    resolve(root, "docs/audits/0.1.5.md"),
    new Set([
      "../../apps/discovery-scanner/src/coins/ethereum/shared.ts",
      "../../packages/coin-protocols/src/coins/bitcoin/legacy.ts",
      // The SSKR module's build script, gone with the module when MnemoCode took SSKR over.
      "../../tooling/build-recovery-sskr-wasm.mjs",
      // The footers' protocol lists, gone when the footers stopped listing protocols.
      "../../tooling/tool-protocol-footer.mjs",
      // The draft notes of v0.1.5, now docs/releases/v0.2.0.md.
      "../../docs/releases/v0.1.5.md",
    ]),
  ],
  [
    resolve(root, "docs/audits/harnesses/0.1.5/AUD-030/parity-matrix.md"),
    new Set(["../../../../../../mnemocode/docs/audits/AUD-021-harnesses/parity-notes.md"]),
  ],
]);
for (const path of markdownFiles(root)) {
  if (VENDORED_UPSTREAM_MARKDOWN.has(path)) continue;
  const text = readFileSync(path, "utf8");
  for (const match of text.matchAll(/\[[^\]]+\]\(([^)]+)\)/gu)) {
    const target = match[1].split("#")[0];
    if (target === "" || /^[a-z]+:/iu.test(target)) continue;
    if (FROZEN_LINKS.get(path)?.has(target)) continue;
    if (!existsSync(resolve(dirname(path), target)))
      throw new Error(`Broken relative Markdown link in ${path}: ${target}`);
  }
}

// Every version a release passport names must be the locked one, so that a dependency update cannot
// leave a stale number on screen (AUD-021-DOC001). A version the table does not know fails too.
const rootPackage = JSON.parse(read("package.json"));
function npmVersion(name) {
  const version = rootPackage.dependencies?.[name] ?? rootPackage.devDependencies?.[name];
  if (version === undefined) throw new Error(`package.json does not pin ${name}.`);
  return version;
}
/** The one version pnpm-lock.yaml holds of `name`, a package that only another one pulls in. */
function lockedNpmVersion(name) {
  const entry = new RegExp(`^ {2}'?${name}@(\\d+\\.\\d+\\.\\d+)'?:$`, "gmu");
  const versions = new Set([...read("pnpm-lock.yaml").matchAll(entry)].map((match) => match[1]));
  if (versions.size !== 1)
    throw new Error(`pnpm-lock.yaml holds ${versions.size} versions of ${name}, not one.`);
  return [...versions][0];
}
function cargoVersion(lockPath, name) {
  const match = read(lockPath).match(new RegExp(`name = "${name}"\\nversion = "([^"]+)"`, "u"));
  if (match === null) throw new Error(`${lockPath} does not lock ${name}.`);
  return match[1];
}
function oneVersion(label, versions) {
  if (new Set(versions).size !== 1)
    throw new Error(
      `The passport names one version for ${label}, but the locks differ: ${versions.join(", ")}.`,
    );
  return versions[0];
}
const SHIELDED_LOCK = "packages/dash-shielded-wasm/rust/Cargo.lock";
const ENVELOPE_LOCK = "packages/recovery-envelope-wasm/rust/Cargo.lock";
const ZCASH_ORCHARD_LOCK = "packages/zcash-orchard-wasm/rust/Cargo.lock";
const CODEX32_LOCK = "packages/recovery-codex32-wasm/rust/Cargo.lock";
const WASM_LOCKS = WASM_MODULES.map(({ lockPath }) => lockPath);
const orchardTag = read(SHIELDED_LOCK).match(/orchard\.git\?tag=dashified-(\d+\.\d+\.\d+)#/u)?.[1];
const mhfeRelease = JSON.parse(read("packages/recovery-mhfe-wasm/generated/modules.json")).version;
if (orchardTag === undefined || typeof mhfeRelease !== "string")
  throw new Error("Missing the Orchard tag or the MHFE version in their records.");
/** Text right before a version in a passport, and the version it must name. */
const PASSPORT_VERSIONS = [
  ["Dash Evo SDK/WASM SDK ", npmVersion("@dashevo/evo-sdk")],
  [
    "Noble Curves/Hashes ",
    oneVersion("Noble", [npmVersion("@noble/curves"), npmVersion("@noble/hashes")]),
  ],
  [
    "Scure BIP32/BIP39 ",
    oneVersion("Scure BIP32/BIP39", ["@scure/bip32", "@scure/bip39"].map(npmVersion)),
  ],
  ["Scure Base ", npmVersion("@scure/base")],
  // The libraries that the Inspector and the Viewer name one by one (R66 M-1, M-3).
  ["Noble Curves ", npmVersion("@noble/curves")],
  ["Noble Hashes ", npmVersion("@noble/hashes")],
  ["Scure BIP32 ", npmVersion("@scure/bip32")],
  ["Scure BIP39 ", npmVersion("@scure/bip39")],
  ["BitcoinerLab Miniscript ", npmVersion("@bitcoinerlab/miniscript")],
  ["bip68 ", lockedNpmVersion("bip68")],
  // The Deriver's parts that only some builds have (R65 M-2).
  ["Noble Ciphers ", npmVersion("@noble/ciphers")],
  ["Scure BTC Signer ", npmVersion("@scure/btc-signer")],
  ["micro-packed ", lockedNpmVersion("micro-packed")],
  ["Zcash orchard ", cargoVersion(ZCASH_ORCHARD_LOCK, "orchard")],
  // Zcash's zip32, in lower case: "ZIP32 " is Dash Orchard's.
  ["zip32 ", cargoVersion(ZCASH_ORCHARD_LOCK, "zip32")],
  ["codex32 ", cargoVersion(CODEX32_LOCK, "codex32")],
  ["write-excel-file ", npmVersion("write-excel-file")],
  ["fflate ", npmVersion("fflate")],
  ["uqr ", npmVersion("uqr")],
  ["qr ", npmVersion("qr")],
  ["Dash Orchard ", cargoVersion(SHIELDED_LOCK, "orchard")],
  ["dashified-", orchardTag],
  [
    "wasm-bindgen ",
    oneVersion(
      "wasm-bindgen",
      WASM_LOCKS.map((lock) => cargoVersion(lock, "wasm-bindgen")),
    ),
  ],
  ["ZIP32 ", cargoVersion(SHIELDED_LOCK, "zip32")],
  ["sskr ", cargoVersion(ENVELOPE_LOCK, "sskr")],
  ["bc-envelope ", cargoVersion(ENVELOPE_LOCK, "bc-envelope")],
  ["bc-components ", cargoVersion(ENVELOPE_LOCK, "bc-components")],
  ["MHFE ", mhfeRelease],
  // The Deriver's own NFKD tables (packages/crypto-core/src/unicode-nfkd-data.ts).
  ["Unicode ", NFKD_UNICODE_VERSION],
  ["MnemoCode ", MNEMOCODE_VERSION],
];
const VERSION = /\d+\.\d+\.\d+/gu;
for (const app of Object.keys(RELEASE_PASSPORT_PARTS)) {
  const path = `apps/${app}/src/index.html`;
  const paragraph = read(path).match(
    /<p class="field-note passport-dependencies">([\s\S]*?)<\/p>/u,
  )?.[1];
  if (paragraph === undefined) throw new Error(`${path} has no dependency passport.`);
  const text = paragraph.replace(/<[^>]+>/gu, " ").replace(/\s+/gu, " ");
  const checked = new Set();
  for (const [prefix, expected] of PASSPORT_VERSIONS) {
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\/]/gu, "\\$&");
    for (const match of text.matchAll(
      new RegExp(`(?<![\\w@/.-])${escaped}(\\d+\\.\\d+\\.\\d+)`, "gu"),
    )) {
      if (match[1] !== expected)
        throw new Error(
          `${path} passport names ${prefix}${match[1]}; the locked version is ${expected}.`,
        );
      checked.add(match.index + match[0].length - match[1].length);
    }
  }
  for (const match of text.matchAll(VERSION)) {
    if (!checked.has(match.index))
      throw new Error(
        `${path} passport names version ${match[0]}, which this check does not know.`,
      );
  }
}

// So must every version of the notices' JavaScript table, which names each bundled package
// (R66 L-1); a package that only another one pulls in has its one locked version.
const javascriptNotices = notices
  .split("\n## JavaScript production dependencies\n")[1]
  ?.split("\n## ")[0];
if (javascriptNotices === undefined)
  throw new Error("THIRD_PARTY_NOTICES.md has no JavaScript production dependency table.");
for (const [, name, version] of javascriptNotices.matchAll(/^\| `([^`]+)`\s*\| ([^|]+?)\s*\|/gmu)) {
  const locked = rootPackage.dependencies[name] ?? lockedNpmVersion(name);
  if (version !== locked)
    throw new Error(
      `THIRD_PARTY_NOTICES.md lists ${name} ${version}; the locked version is ${locked}.`,
    );
}

// The licence texts of the bundled npm packages, each package of that table among them, and of the
// crates in the Dash WASM SDK's WebAssembly ship in every release (R68 build-text M-1, M-2).
assertJavaScriptLicenses({ root });
assertDashWasmSdkLicenses({ root });

// ATTRIBUTION.md names one version, that of the MHFE browser package that the Deriver embeds; the
// notices hold every other one (R67 L-5).
const attribution = read("ATTRIBUTION.md");
requireText(
  attribution,
  `The embedded ${mhfeRelease} browser package`,
  "ATTRIBUTION.md MHFE version",
);
for (const line of attribution.split("\n"))
  for (const [version] of line.matchAll(VERSION))
    if (!line.startsWith("- **MHFE**") || version !== mhfeRelease)
      throw new Error(
        `ATTRIBUTION.md names version ${version}; it names only MHFE's, ${mhfeRelease}.`,
      );

// GitHub renders a Markdown list "loose", as separate paragraphs with wider spacing than every other
// list, when a blank line separates two of its items or two blocks of one item. Audit records are
// frozen and vendored notices are upstream text, so both are left out.
const FROZEN_MARKDOWN = [
  "docs/audits/",
  "packages/recovery-mhfe-wasm/notices/",
  "packages/recovery-mnemocode-wasm/",
];
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s/u;
const CODE_FENCE = /^\s*(?:```|~~~)/u;
const INDENTED_TEXT = /^\s{2,}\S/u;

/** The 1-based number of the first blank line that makes a list loose, or undefined. */
function looseListLine(lines) {
  let inFence = false;
  let inList = false;
  let blankInList = false;
  for (const [index, line] of lines.entries()) {
    if (CODE_FENCE.test(line)) {
      const indented = /^\s/u.test(line);
      // A fence opened with indentation right after a blank line is a second block of the item.
      if (!inFence && blankInList && indented) return index;
      // A fence at the left margin belongs to no list item, so it ends the list.
      if (!inFence && !indented) inList = false;
      inFence = !inFence;
      blankInList = false;
      continue;
    }
    if (inFence) continue;
    if (line.trim() === "") {
      if (inList) blankInList = true;
      continue;
    }
    if (LIST_ITEM.test(line) || (blankInList && INDENTED_TEXT.test(line))) {
      if (blankInList) return index;
      inList = true;
      continue;
    }
    if (blankInList || line.startsWith("#")) inList = false;
    blankInList = false;
  }
  return undefined;
}
for (const path of markdownFiles(root)) {
  const relativePath = path.slice(root.length + 1);
  if (FROZEN_MARKDOWN.some((prefix) => relativePath.startsWith(prefix))) continue;
  const line = looseListLine(readFileSync(path, "utf8").split("\n"));
  if (line !== undefined)
    throw new Error(
      `${relativePath}:${line} has a blank line inside a list, so GitHub renders it with wider spacing.`,
    );
}

// Pages that take secrets keep them away from spell-check services, password managers and silent
// truncation: spell checking is off for the whole page (the attribute is inherited), no password
// field asks a password manager to save or fill it, and none has a maxlength, since the libraries
// refuse an overlong value with their own message.
const PAGES_WITH_SECRET_FIELDS = [
  "apps/key-derivation/src/index.html",
  "apps/discovery-scanner/src/index.html",
  "apps/discovery-scanner/src/shell.html",
  "apps/psbt-inspector/src/index.html",
  "apps/activity-viewer/src/index.html",
];
for (const path of [
  ...PAGES_WITH_SECRET_FIELDS,
  "tooling/profile-template.mjs",
  "tooling/mhfe-search-markup.mjs",
]) {
  const page = read(path);
  if (PAGES_WITH_SECRET_FIELDS.includes(path))
    requireText(page, '<body spellcheck="false">', `${path} spell checking`);
  for (const [input] of page.matchAll(/<input\b[^>]*\btype="password"[^>]*>/gu)) {
    if (!/\bautocomplete="off"/u.test(input) || /\bmaxlength=/u.test(input))
      throw new Error(`${path}: ${input} needs autocomplete="off" and no maxlength.`);
  }
}

requireText(
  read(`docs/releases/${release.tag}.md`),
  `# Multi-Chain Wallet Tools ${release.tag}`,
  "Current release notes",
);
console.log(
  `Verified current project facts for ${release.tag}: ${networkOperationCount} network operations, Core/Platform batches ${coreBatch}/${platformBatch}, Identity concurrency ${identityConcurrency}.`,
);
