import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { carriedFindings, newFindings, REVIEWED_COMMIT } from "./findings.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const evidence = resolve(root, "docs/audits/AUD-037-evidence");
const markdownPath = resolve(root, "docs/audits/0.2.0.md");
const jsonPath = resolve(root, "docs/audits/json/0.2.0.json");
const indexPath = resolve(root, "docs/audits/README.md");
const snapshot = JSON.parse(readFileSync(resolve(evidence, "snapshot.json"), "utf8"));
const procedureHashes = JSON.parse(readFileSync(resolve(evidence, "procedure-hashes.json"), "utf8"));
const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const short = REVIEWED_COMMIT.slice(0, 7);
const verificationCommit = REVIEWED_COMMIT;

const outcomes = {
  coverage: "not accepted for the reviewed commit: concurrent timeouts, then single-worker failed after later source edits",
  browserRegressions: "passed",
};
if (process.argv.includes("--write") && Object.values(outcomes).some((value) => value === "PENDING"))
  throw new Error("Set final coverage and extended-browser outcomes before publication.");

const check = (id, category, outcome, evidenceText) => ({ id, category, outcome, evidence: evidenceText });
const checks = [
  check("CHECK-SEC-001", "Secret ownership", "failed", "SEC003/004/005; retained native actions and WASM memory"),
  check("CHECK-SEC-002", "Vault, CSP, sandbox, transport", "passed", "Artifact gates and real file execution; no new boundary bypass"),
  check("CHECK-SEC-003", "Network egress and secret guards", "passed", "No new network bypass; API004 is stale guard registration"),
  check("CHECK-SEC-004", "Randomness, encryption, authentication", "passed", "Official vectors, self-tests and independent oracles"),
  check("CHECK-SEC-005", "Secret lifecycle and exceptional paths", "failed", "SEC001–005 and API004/005"),
  check("CHECK-SEC-006", "Browser injection, persistence, sensitive APIs", "failed", "SEC001/002 accessibility and IME exposure"),
  check("CHECK-SEC-007", "Read-only and availability bounds", "passed", "Bounded parsers, scans, fuzzing and read-only graphs"),
  check("CHECK-SEC-008", "Grants and mechanisms", "passed", "No excessive new grant; previous CSP/vault clipboard fixes hold"),
  check("CHECK-SEC-009", "Rust soundness per target", "failed", "BLD001 MSRV failures; non-host runtime evidence unavailable"),
  check("CHECK-SEC-010", "Processes, IPC, same-user attacker", "passed", "Native launcher and acceptance passed; binding and headers reviewed"),
  check("CHECK-FUN-001", "BIP39, entropy, seed interpretation", "passed", "Full official vector and independent oracle suites"),
  check("CHECK-FUN-002", "HD derivation and every coin/profile", "passed", "Full derivation suites and real browser derivations"),
  check("CHECK-FUN-003", "BIP85, BIP38, messages, Silent Payments", "failed", "SEC001/002 concealed BIP38 material"),
  check("CHECK-FUN-004", "Scripts, descriptors, Miniscript, multisig", "failed", "API001/006/007 and FUN001"),
  check("CHECK-FUN-005", "Transactions, PSBT, commitments", "failed", "FUN001 false verification detail; protocol vectors otherwise passed"),
  check("CHECK-FUN-006", "Recovery and backup formats", "failed", "SEC005 and API001; SLIP-39 conflict fix verified"),
  check("CHECK-FUN-007", "Discovery, providers, proofs, accounting", "failed", "FUN002, carried negative DAPI/404 findings and API003/004"),
  check("CHECK-API-001", "Dependency call contracts", "failed", "API001/002/006/007"),
  check("CHECK-API-002", "Async state, cancellation, revisions", "failed", "API003/004/005"),
  check("CHECK-API-003", "Export schema and monetary fidelity", "failed", "Carried negative DAPI/404 and API006/007"),
  check("CHECK-API-004", "Encoding and interoperability", "passed", "Official codec vectors and independent implementations"),
  check("CHECK-API-005", "Platform fallbacks and boundary inputs", "blocked", "Non-host runs and Envelope wasm32 Clippy unavailable"),
  check("CHECK-BLD-001", "Manifest and feature composition", "failed", "BLD001/002; full matrix itself compiled"),
  check("CHECK-BLD-002", "Matrix depth and runtime sampling", "passed", "141,659 planned; 127/127 built; selective browser 28/28"),
  check("CHECK-BLD-003", "Lockfiles, provenance, licenses", "passed", "187 pnpm and 810 Cargo packages; 10 Rust lockfiles; advisory scans"),
  check("CHECK-BLD-004", "Canonical WASM and Docker bytes", "blocked", "Local producer/freshness passed; Docker socket permission denied"),
  check("CHECK-BLD-005", "Artifacts, CI, release workflows", "failed", "BLD002/003 and carried linked-parent writer defect"),
  check("CHECK-BLD-006", "Every target linked and run", "failed", "BLD001; non-host link/run rows unavailable"),
  check("CHECK-BLD-007", "Dynamic analysis minimum", "passed", "Six locked fuzz targets for 120 seconds each and Codex32 Miri"),
  check("CHECK-UI-001", "Real files and viewports", "passed", "16/16 direct-file cases after scoped rerun; layout clean at 1280/768/390"),
  check("CHECK-UI-002", "Navigation, inputs and state", "failed", "API003/004/005 lifecycle defects"),
  check("CHECK-UI-003", "Visibility, help, QR, accessibility", "failed", "SEC001/002 and API005; physical IME/screen reader not tested"),
  check("CHECK-ARC-001", "Ownership and composition seams", "passed", "Resolved graph/stub composition and 127 builds"),
  check("CHECK-ARC-002", "Dead code and duplication", "passed", "No additional concrete defect"),
  check("CHECK-ARC-003", "Comments, tests and production fidelity", "failed", "FUN001 misleading detail and targeted Scanner test-timing gap"),
  check("CHECK-ARC-004", "Workspace coding rules", "failed", "Carried ARC001 and secret-lifecycle findings"),
  check("CHECK-DOC-001", "Capability and safety descriptions", "failed", "BLD001 false MSRV declarations and FUN001 verification text"),
  check("CHECK-DOC-002", "Commands, metadata, links and legal", "failed", "BLD002 command admission; metadata/link checks otherwise passed"),
  check("CHECK-DOC-003", "Audit records and evidence consistency", "passed", "Three-round Markdown/JSON and historical collection validated"),
  check("CHECK-DOC-004", "Claims per target", "failed", "BLD001 and non-host execution gaps"),
];
if (checks.length !== 40) throw new Error(`Expected 40 checks, got ${checks.length}`);

const hostCounts = {
  "dash-shielded-wasm": "13 passed, 1 intentionally ignored per profile",
  "recovery-codex32-wasm": "4 passed per profile",
  "recovery-envelope-wasm": "8 passed per profile",
  "zcash-orchard-wasm": "22 passed per profile",
};
const targetMatrix = [];
for (const profile of ["debug", "release"]) {
  targetMatrix.push({
    package: "key-derivation-launcher",
    target: "x86_64-unknown-linux-gnu",
    profile,
    features: "default with embedded reviewed page",
    environment: "Linux x86-64 and pinned Chromium",
    required: true,
    clippy: "passed",
    link: "passed",
    run: "passed",
    checks: `10 ${profile} tests${profile === "release" ? "; complete native acceptance" : ""}`,
    evidence: "verify-single-worker.log, rust-release-tests.log and launcher-runtime.log",
  });
}
for (const [target, environment] of [
  ["aarch64-unknown-linux-gnu", "no native ARM runner"],
  ["x86_64-pc-windows-gnu", "no Windows runner"],
  ["aarch64-apple-darwin", "no Apple-silicon runner"],
  ["x86_64-apple-darwin", "no Intel macOS runner"],
]) {
  targetMatrix.push({
    package: "key-derivation-launcher",
    target,
    profile: "release",
    features: "default with embedded reviewed page",
    environment,
    required: true,
    clippy: "passed",
    link: "not-run",
    run: "not-run",
    evidence: "check-rust.log; native runner and Docker unavailable",
  });
}
for (const [packageName, checksText] of Object.entries(hostCounts)) {
  for (const profile of ["debug", "release"]) {
    targetMatrix.push({
      package: packageName,
      target: "x86_64-unknown-linux-gnu",
      profile,
      features: "manifest defaults and dev dependencies",
      environment: "Linux x86-64, Rust 1.100.1",
      required: true,
      clippy: "passed",
      link: "passed",
      run: "passed",
      checks: checksText,
      evidence: "verify-single-worker.log and rust-release-tests.log; BLD001 records separate MSRV failure where applicable",
    });
  }
}
for (const packageName of Object.keys(hostCounts)) {
  targetMatrix.push({
    package: packageName,
    target: "wasm32-unknown-unknown",
    profile: "release",
    features: "manifest defaults, panic=abort and LTO",
    environment: "committed generated bytes in Node, Chromium and Firefox; fresh Docker link blocked",
    required: true,
    clippy: packageName === "recovery-envelope-wasm" ? "blocked" : "passed",
    link: "not-run",
    run: "passed",
    checks: "Committed generated module passed its Node and browser suites; no fresh byte comparison",
    evidence: packageName === "recovery-envelope-wasm" ? "TARGETS.md WASI-header gap and canonical-docker.log" : "check-rust.log, verify-single-worker.log and browser suites; canonical-docker.log",
  });
}
for (const [packageName, targets] of [
  ["zcash-orchard-wasm-fuzz", ["receivers"]],
  ["dash-shielded-wasm-fuzz", ["scan_page"]],
  ["recovery-codex32-wasm-fuzz", ["decode", "interpolate"]],
  ["recovery-envelope-wasm-fuzz", ["open"]],
  ["key-derivation-launcher-fuzz", ["request_head"]],
]) {
  for (const targetName of targets) {
    targetMatrix.push({
      package: packageName,
      target: "x86_64-unknown-linux-gnu",
      profile: `cargo-fuzz ${targetName}, nightly-2026-11-13`,
      features: packageName === "recovery-envelope-wasm-fuzz" ? "curve25519-dalek serial backend" : "target defaults",
      environment: "Linux x86-64, locked/offline cargo-fuzz and AddressSanitizer",
      required: true,
      clippy: "passed",
      link: "passed",
      run: "passed",
      checks: "120 seconds, instrumented non-zero runs, no finding; documented corpus reachability limits",
      evidence: "fuzz-rust.log and TARGETS.md",
    });
  }
}
if (targetMatrix.length !== 24) throw new Error(`Expected 24 target rows, got ${targetMatrix.length}`);

const grants = [
  ["Hash-locked scripts/styles and default-src none", "Execute reviewed inline code", "Changed artifacts need new hashes", "Exact hashes before application code; no defect", null],
  ["Offline connect-src none and transport removal", "Keep Deriver/Inspector offline", "Another realm created by running code has separate capabilities", "Current realm plus CSP is the available narrow boundary", null],
  ["Conditional wasm-unsafe-eval", "Compile selected embedded modules", "Approved script can compile arbitrary bytes", "Removed in actual no-WASM selective builds; 28/28", null],
  ["worker-src blob:", "Disposable derivation/network/MHFE workers", "Approved code can start substituted Blob source", "Reviewed fixed source and lifecycle checks", null],
  ["Viewer fixed origins / Dash connect-src https:", "Public queries and dynamic evonodes", "Scheme grant admits arbitrary HTTPS if allowlist is bypassed", "Fixed origins where possible; allowlist before SDK, no redirects", null],
  ["Orchard and Scanner sandbox=allow-scripts", "Isolate viewing keys/phrases/seeds", "Scripts execute in secret-bearing opaque documents", "No same-origin/downloads/workers/frames; fixed transferred ports", null],
  ["Scanner vault clipboard", "Copy public findings", "Arbitrary secret clipboard writes would be excessive", "Grant removed; shell-mediated public copy verified", null],
  ["Opaque-origin postMessage(*)", "Bootstrap isolated documents", "Current frame document receives message", "Source/frame/token checks and one-time MessagePorts", null],
  ["Fixed MessagePort operations", "Public RPC, exports, cancellation", "Holder can invoke admitted operations with valid fields", "Exact keys, allowlists, size/range limits and guards", null],
  ["Clipboard and Blob downloads", "Intentional user exports", "OS clipboard/history and downloaded files persist", "Disclosure/revision checks; API004/005 record remaining lifecycle defects", "AUD-037-API005"],
  ["Image headers and canvas", "Local QR import", "Decoder allocations and malicious dimensions", "Header admission before createImageBitmap for all accepted formats", null],
  ["Launcher loopback listener", "Serve public embedded page with isolation", "Same-user clients can fetch or occupy 16 connections", "Exact Host, GET/HEAD /, 16 KiB head, deadlines and headers", null],
  ["Launcher child process", "Open browser", "Platform opener executes with user rights", "Fixed command/argument array; no secret URL; cleanup owner on every path", null],
  ["CI read scopes", "Ordinary jobs", "Repository read only", "Already least privilege", null],
  ["Release write/OIDC/attestations", "Publish and attest assets", "Publish token can change releases/create attestations", "Isolated job without checkout/source execution; exact listed files", null],
  ["Actions caches/artifacts", "Dependency/build transfer", "Jobs can replace branch cache/run artifacts", "Release restores no cache and downloads by artifact ID", null],
  ["Docker bridge/network stages", "Fetch and canonical build", "Networked steps reach internet/LAN", "Final verification uses network=none; no host network/privileged mount", null],
  ["Storage APIs", "Persistent state would outlive Clear", "No application storage grant", "No local/session storage, IndexedDB or cookies", null],
].map(([grant, purpose, admits, narrowest, findingId]) => ({ grant, purpose, admits, narrowest, findingId }));

const evidenceLabels = [
  "check",
  "build-html",
  "verify",
  "verify-single-worker",
  "coverage",
  "coverage-single-worker",
  "check-rust",
  "rust-release-tests",
  "fuzz-rust",
  "miri-codex32",
  "browser-files",
  "browser-files-firefox-rerun",
  "browser-selective",
  "browser-regressions",
  "matrix-smoke-build",
  "layout-check",
  "canonical-docker",
  "pnpm-audit",
  "rustsec",
  "cargo-package-lists",
  "cargo-semver",
  "msrv-185",
  "msrv-188",
  "launcher-host-build",
  "launcher-runtime",
  "viewer-probes-v2",
  "build-probes",
  "deriver-inspector-probes-final",
  "scanner-probes-v2",
  "security-browser-probes-v3",
  "prior-browser-probes",
  "release-option-typo",
  "later-production-diff-final",
  "later-status",
];
const executionEvidence = process.argv.includes("--write") ? evidenceLabels.map((label) => {
  const commandRecord = `docs/audits/AUD-037-evidence/${label}.command.json`;
  const record = JSON.parse(readFileSync(resolve(root, commandRecord), "utf8"));
  return {
    label,
    command: record.command.map((argument) => argument.replaceAll("/home/user/", "/home/user/")),
    exitCode: record.exitCode,
    resourceStop: record.resourceStop,
    log: record.log,
    logSha256: record.logSha256,
    commandRecord,
    commandRecordSha256: sha256(resolve(root, commandRecord)),
  };
}) : [];

const commands = [
  ["pnpm check", "passed", "Metadata, types, lint, copies, workflow and audit-record checks"],
  ["pnpm build:html", "passed", "Four applications in two editions; eight fresh HTML files"],
  ["pnpm verify", "passed after single-worker rerun", "Initial concurrent run: 28 timeout failures and 8,362 passes. Rerun: 669 files, 8,411 passed, 1 skipped; complete release assets verified"],
  ["pnpm test:coverage", outcomes.coverage, "Initial concurrent run had 62 timing failures and no accepted measurement; single-worker result is reported separately"],
  ["pnpm check:rust", "passed", "rustfmt and Clippy for all production/fuzz crates and launcher targets; wasm32 exceptions remain"],
  ["pnpm test:rust and release-profile tests", "passed", "57 passed and 1 intentionally ignored in each profile"],
  ["pnpm fuzz:rust", "passed", "Locked/offline runs of all six targets for 120 seconds each, no finding"],
  ["Miri, Codex32 host tests", "passed", "Strict provenance; four tests; no first-party unsafe in the ledger"],
  ["pnpm build:matrix:smoke", "passed", "127/127 representative variants compiled"],
  ["pnpm test:browser:files plus scoped rerun", "passed after rerun", "12/16 initial; four Firefox page.goto timeouts passed 4/4 on rerun, yielding all 16 cases"],
  ["pnpm test:browser:selective", "passed", "28/28 including no-WASM variants"],
  ["pnpm test:browser:regressions", outcomes.browserRegressions, "410/410 passed across both engines and editions; the child matrix completed after the supervisor timeout"],
  ["pnpm check:layout", "passed", "No findings in eight pages at 1280, 768 and 390 pixels"],
  ["Native launcher build and acceptance", "passed", "Embedded-page hash, headers, refusals, isolation, MHFE worker, no requests/storage"],
  ["pnpm audit --audit-level high", "passed", "No known npm vulnerability"],
  ["RustSec audit, 10 lockfiles", "passed", "No unaccepted vulnerability; three allowed yanked warnings"],
  ["cargo package --list, five crates", "passed", "Source files only; no build outputs"],
  ["cargo semver-checks", "not applicable", "Private unpublished crates; launcher has no library target"],
  ["MSRV 1.85.1 / 1.88.0", "failed", "BLD001: Envelope and Zcash dependency graphs require later Rust"],
  ["./tooling/build-reproducible.sh", "blocked", "Docker socket permission denied"],
  ["New production unit probes", "failed as intended", "Viewer 8/8, build 3/4, Deriver/Inspector 11/11 and Scanner 2/2 expected safe-contract assertions failed"],
  ["Real Chromium security probes", "failed as intended", "Accessibility/IME plaintext, retained WIF, detached Copy/Use and Codex32 memory all reproduced"],
  ["Prior remediation browser probes", "passed", "Original concealed-field, pagehide, SeedQR and detached-MHFE contracts"],
  ["Later production diff and status", "excluded", "Later tracked/untracked source changes after the baseline checks; local later-production-diff-final.log and later-status.log retain them"],
];

const artifacts = [
  ["Multi-Chain Viewer", "8e0787d03582bddb118823bcf57542de52ef83d0d3258b83ca4a35e09e194ba3"],
  ["Multi-Chain Discovery", "d5dff2c9b62e2f5f82a523a21a5d60efda3d53f2f2a45fcff23e376509beddc7"],
  ["Multi-Chain Deriver", "3757a91ca2c6b12ecfa845e7e54e7dabad70a2dd38fa668e1ffe5c046456f09f"],
  ["Multi-Chain Inspector", "23933afed0543717fd5adafbab78f2f2ff179825274d54d727e12de0693af23c"],
  ["Dash Community Viewer", "99b1b6d3b97cc6c34726c2ca28d9a68681ba92cef36401fb0e8d4c50746c810b"],
  ["Dash Community Discovery", "ef5f77a723ef917c623f31598ca4f0102c01420fea6acbe54b99bca6706cc54f"],
  ["Dash Community Deriver", "6d934380d6f693a1b02724aa8a3d1d1ac22cbc75b8094b04fed8f02fa504ded0"],
  ["Dash Community Inspector", "51b03e345fc7ae7416cfe1219f8682b41db89fe66062a222fda0ac6908f304d5"],
];

const registerUpdates = {
  "AUD-035-BLD001": { status: "fixed", evidence: "Local freshness passed; canonical Docker remains blocked; AUD-037", fixCommit: "437fd03ff2394586e25e89bf48adb4e221c3e790" },
  "AUD-035-BLD004": { status: "fixed", evidence: "Pre-tag workflow implemented but no live run; AUD-037", fixCommit: "647f0547757c72c81379a7a7193255a24d51352c" },
  "AUD-035-BLD007": { status: "verified", verificationCommit, evidence: "Locked fetch, offline execution and post-run identity passed all six fuzz targets; AUD-037", fixCommit: "0a7fcec874a2be77cc798989705ff60524717cd4" },
  "AUD-035-ARC001": { status: "duplicate", evidence: "Host and launcher Clippy pass; the remaining wasm32 tests/examples issue is tracked as AUD-036-ARC001; AUD-037", fixCommit: "0a7fcec874a2be77cc798989705ff60524717cd4" },
  "AUD-035-DOC001": { status: "verified", verificationCommit, evidence: "Complete target rows and platform properties with explicit gaps; AUD-037", fixCommit: "0a7fcec874a2be77cc798989705ff60524717cd4" },
  "AUD-035-DOC004": { status: "fixed", evidence: "Signed UTC tag instructions implemented; no new tag; AUD-037", fixCommit: "647f0547757c72c81379a7a7193255a24d51352c" },
  "AUD-035-FUN003": { status: "open", evidence: "Contradictory recognised not-found fields plus route metadata still return zero; AUD-037", fixCommit: "d58ee86c700066180d3e24ee4c45c730514c3737" },
  "AUD-036-SEC001": { status: "verified", verificationCommit, evidence: "Original private-key textarea uses dots and no accessibility plaintext; new fields are AUD-037-SEC001/002", fixCommit: "361efe39c97c1a289f3eac1b9eed665ede6742b4" },
  "AUD-036-SEC002": { status: "verified", verificationCommit, evidence: "Original detached MHFE password is empty after Clear; new variants are AUD-037-SEC003/004", fixCommit: "361efe39c97c1a289f3eac1b9eed665ede6742b4" },
  "AUD-036-FUN001": { status: "verified", verificationCommit, evidence: "Only the documented Blockfrost not-found message becomes empty; AUD-037", fixCommit: "d58ee86c700066180d3e24ee4c45c730514c3737" },
  "AUD-036-FUN003": { status: "verified", verificationCommit, evidence: "Repeated token event identities reject; AUD-037", fixCommit: "b02b459d5671001a2dce1722f13f4da176c45024" },
  "AUD-036-FUN004": { status: "verified", verificationCommit, evidence: "Conflicting SLIP-39 member indices reject; AUD-037", fixCommit: "7a21905ae5dac0ac10db445c7a14b75ddb70e5d5" },
  "AUD-036-FUN005": { status: "verified", verificationCommit, evidence: "Unknown spending context no longer claims committed data; AUD-037", fixCommit: "55903baa026603d420ab1ff29d508722a23d51d6" },
  "AUD-036-FUN006": { status: "fixed", evidence: "Tracker records the final stake-key boundary and section is partial; full high-index end-to-end scan not run; AUD-037", fixCommit: "d9306ca9e978fdf4261110606df023ad7fca303b" },
  "AUD-036-FUN007": { status: "verified", verificationCommit, evidence: "Recovered address derives from the recovered key; AUD-037", fixCommit: "fbde544ec9b9dec0fccdb4e4ac514971db7023c1" },
  "AUD-036-API001": { status: "verified", verificationCommit, evidence: "Mismatched staged descriptor keys reject; AUD-037", fixCommit: "56dc730f29b312e76c3261283aadadc21196603b" },
  "AUD-036-API002": { status: "verified", verificationCommit, evidence: "Original custom context/network/order cases reject; new variants are AUD-037-API006/007", fixCommit: "537386dcb681d30acc712f0a6c50dbcc4aeab647" },
  "AUD-036-API003": { status: "verified", verificationCommit, evidence: "Original late results/exports and cancellation detachment are guarded; new startup/registration variant is AUD-037-API004", fixCommit: "d9306ca9e978fdf4261110606df023ad7fca303b" },
  "AUD-036-API004": { status: "verified", verificationCommit, evidence: "Final Identity history checks cancellation before publication; AUD-037", fixCommit: "b3d7f485cae9fbbd8320a1d42b48c5cee3b86a46" },
  "AUD-036-BLD002": { status: "verified", verificationCommit, evidence: "Original integrity/launcher/artifact commands reject unknown arguments; shared profile parser residual is AUD-037-BLD002", fixCommit: "4302adbd5580fe7cd1be782a31902bd6d878edc1" },
  "AUD-036-BLD003": { status: "verified", verificationCommit, evidence: "Locked/offline fuzz runs and post-run lock identity passed; AUD-037", fixCommit: "0a7fcec874a2be77cc798989705ff60524717cd4" },
  "AUD-036-BLD004": { status: "verified", verificationCommit, evidence: "Complete native launcher acceptance passed including final stdout comparison; AUD-037", fixCommit: "c1524f41f148e9da8b4d883789f458b625d1d641" },
  "AUD-036-UI001": { status: "verified", verificationCommit, evidence: "BIP38 result fields and wallet checkboxes have distinct accessible names; AUD-037", fixCommit: "3ac75a129da70e87da4f7c7a70f8c8a756ecb06a" },
  "AUD-036-DOC001": { status: "verified", verificationCommit, evidence: "Target matrix includes complete row and platform properties; AUD-037", fixCommit: "0a7fcec874a2be77cc798989705ff60524717cd4" },
  "AUD-036-DOC002": { status: "verified", verificationCommit, evidence: "Inspector coins, HyperEVM, Cardano, operation count, MnemoCode and MHFE QR descriptions corrected; AUD-037", fixCommit: "3f1033af5ef2410646f0c3748ddbfccca1df86d5" },
};
for (const finding of carriedFindings) {
  registerUpdates[finding.id] = {
    status: finding.status,
    evidence: `${finding.evidence}; AUD-037`,
    fixCommit: finding.fixCommit,
  };
}

const report = {
  schemaVersion: 1,
  auditId: "AUD-037",
  auditNumber: 37,
  date: "2026-12-17",
  title: "Pre-release security and correctness audit of the 0.2.0 release candidate",
  reviewer: {
    name: "Kimi Code coordinator with five independent review sessions",
    model: null,
    reasoningEffort: null,
    phases: [
      { scope: "Key Derivation and both HTML artifacts", model: "kimi-code/k3.1-pro", reasoningEffort: "high" },
      { scope: "Activity Viewer and both HTML artifacts", model: "kimi-code/k3.1-pro", reasoningEffort: "high" },
      { scope: "Discovery Scanner and both HTML artifacts", model: "kimi-code/k3.1-pro", reasoningEffort: "high" },
      { scope: "PSBT Inspector and both HTML artifacts", model: "kimi-code/k3.1-pro", reasoningEffort: "high" },
      { scope: "Build, Rust, CI and documentation", model: "kimi-code/k3.1-pro", reasoningEffort: "high" },
      { scope: "Coordinator reproduction, release checks and disposition", model: null, reasoningEffort: null },
    ],
  },
  snapshot: {
    commit: REVIEWED_COMMIT,
    commitComplete: true,
    workingTree: {
      baseline: "clean product source; only prior audit records differ",
      final: "later tracked and untracked production edits appeared after baseline checks; excluded from this commit, fingerprint and findings",
      tree: snapshot.tree,
    },
    sourceFingerprint: snapshot.sourceFingerprint,
    trackedFiles: snapshot.trackedFileCount,
    artifacts: "Eight freshly built and re-verified HTML artifacts from the reviewed source with committed generated WASM",
  },
  scope: {
    applications: ["key-derivation", "activity-viewer", "discovery-scanner", "psbt-inspector"],
    editions: ["multi-chain", "dash-community"],
    included: "Complete snapshot, all shared packages, tooling, workflows, documentation, Rust/WASM/fuzz crates and public operations; AUD-035/036 remediation dispositions",
    upstream: "Security-sensitive integration seams only; no complete line-by-line transitive dependency audit",
    liveProviders: false,
    realSecrets: false,
  },
  procedureHashes,
  verdict: "FAIL",
  auditKind: "release",
  releasePhase: "candidate",
  checks,
  targetMatrix,
  grants,
  artifacts: Object.fromEntries(artifacts),
  executionEvidence,
  findings: newFindings,
  observations: [],
  remediation: [...newFindings, ...carriedFindings].map((finding) => ({
    id: finding.id,
    status: finding.status,
    fixCommit: finding.fixCommit ?? null,
    verificationCommit: finding.verificationCommit ?? null,
    evidence: finding.evidence,
  })),
  limitations: [
    "Docker socket permission prevented canonical WASM and launcher rebuild/byte comparison.",
    "Non-host launcher link/run rows were unavailable on this Linux x86-64 host; Clippy passed those targets.",
    "Envelope wasm32 Clippy lacks the canonical WASI-header environment; other wasm32 rows omit tests/examples.",
    "Live public providers, real Core regtest nodes, hardware wallets, interactive MuSig and a live pre-tag CI workflow were not exercised.",
    "Manual screen-reader, keyboard-only and physical IME testing was not performed; browser accessibility and synthetic composition probes were executed.",
    "axe-core and HTML_CodeSniffer were absent from the pinned manifest and lockfile, so no automated WCAG-engine result is claimed; accessibility snapshots and layout checks are not conformance proof.",
    "Upstream dependency internals were reviewed at integration seams, not exhaustively. cargo-deny was unavailable and was not run.",
    "The Scanner controller targeted suite retained three timing-sensitive failures while direct production-seam controls behaved as expected; this remains a test-fidelity gap.",
    "No valid coverage percentage was recorded for the reviewed commit: the concurrent run timed out and the single-worker run was invalidated by later production edits.",
  ],
};

if (outcomes.browserRegressions !== "passed")
  report.limitations.push(`The extended browser matrix was incomplete: ${outcomes.browserRegressions}.`);

const table = (headers, rows) =>
  `| ${headers.join(" | ")} |\n| ${headers.map(() => "---").join(" | ")} |\n${rows
    .map((row) => `| ${row.join(" | ")} |`)
    .join("\n")}`;
const findingMarkdown = (finding) => `##### ${finding.id} — ${finding.severity[0].toUpperCase()}${finding.severity.slice(1)} — ${finding.title}

- **Status / release blocking:** ${finding.status}; ${finding.releaseBlocking}.
- **Affected:** ${finding.affected.map((path) => `\`${path}\``).join("; ")}.
- **Reproduction:** ${finding.reproduction}
- **Expected:** ${finding.expected}
- **Observed:** ${finding.observed}
- **Impact:** ${finding.impact}
- **Evidence:** ${finding.evidence}.
- **Recommended fix:** ${finding.recommendedFix}
- **Required verification:** ${finding.requiredVerification}
`;
const categories = ["SEC", "FUN", "API", "BLD"];
const categoryNames = {
  SEC: "Secret exposure and lifecycle",
  FUN: "Functional and protocol correctness",
  API: "Runtime, asynchronous and export contracts",
  BLD: "Build, dependency and release correctness",
};
const findingsText = categories
  .filter((category) => newFindings.some((finding) => finding.category === category))
  .map(
    (category) => `#### ${category} — ${categoryNames[category]}\n\n${newFindings
      .filter((finding) => finding.category === category)
      .map(findingMarkdown)
      .join("\n")}`,
  )
  .join("\n\n");
const carriedText = carriedFindings.map(findingMarkdown).join("\n");
const roundMarkdown = `<a id="aud-037"></a>
## AUD-037 — 2026-12-17 — \`${short}\` — FAIL

### Release decision

**FAIL** for the 0.2.0 release candidate. The audit records **17 new findings: 9 medium and 8 low**, plus four unresolved findings carried from AUD-035/036. No critical or high finding was confirmed. Release-blocking defects include accessibility/IME disclosure, Scanner work after pagehide, negative DAPI proof state, contradictory 404 accounting and two crates that do not compile at their declared MSRV. A green complete \`pnpm verify\` does not override these independently reproduced defects.

Execution limits are explicit: Docker was inaccessible, non-host launcher link/run rows and a live pre-tag workflow were unavailable, Envelope wasm32 Clippy remains blocked, the extended browser matrix completed 410/410 after its child continued past the supervisor timeout, no accepted coverage measurement survived, live providers and real regtest nodes were not used, and manual screen-reader/physical-IME testing was not performed.

### Record metadata

- **Audit number:** 37.
- **Started / completed (UTC):** 2026-12-17T01:53:04Z / 2026-12-17.
- **Reviewer:** Kimi Code coordinator plus four independent application sessions and one build/Rust/docs session; coordinator reproduction and release-level execution.
- **Coordinator model / effort:** unknown / unknown. **Review sessions:** \`kimi-code/k3.1-pro\`, reasoning effort \`high\`.
- **Reviewed commit:** \`${REVIEWED_COMMIT}\`; tree \`${snapshot.tree}\`.
- **Working tree:** clean product source at baseline; only prior/current audit documents differed. Later tracked and untracked production edits appeared after the baseline checks and are excluded from this commit, fingerprint and findings. The audit made no production change.
- **Source fingerprint:** SHA-256 \`${snapshot.sourceFingerprint}\` over ${snapshot.trackedFileCount.toLocaleString("en-US")} tracked path/content records.
- **Environment:** Linux x86-64; Node 26.15.0; pnpm 12.29.0; TypeScript 7.0.2; Vitest 5.1.2; Rust/Cargo 1.100.1; wasm-bindgen 0.2.130; Playwright 1.66.0; Chromium 160.0.8195.19; Firefox 162.0; Docker 29.10.2.
- **Procedure SHA-256:** V2 guide \`${procedureHashes[".github/audits/FULL_AUDIT_GUIDE_V2.md"]}\`; standard \`${procedureHashes[".github/audits/AUDIT_STANDARD.md"]}\`; template \`${procedureHashes[".github/audits/AUDIT_TEMPLATE.md"]}\`; shared schema \`${procedureHashes[".github/audits/audit-report.schema.json"]}\`; Rust profile \`${procedureHashes[".github/audits/audit-report-rust.schema.json"]}\`; version schema \`${procedureHashes[".github/audits/audit-version.schema.json"]}\`; TARGETS.md \`${procedureHashes["docs/audits/TARGETS.md"]}\`.
- **Local evidence:** ignored \`docs/audits/AUD-037-evidence/\`; rerun harnesses are in [harnesses/0.2.0/AUD-037](harnesses/0.2.0/AUD-037/README.md).

### Scope and methodology

The review covered the complete snapshot, all four applications in both editions, all shared packages, generated WASM, Rust/fuzz crates, workflows, build/release tooling, documentation and grants. Each application had an independent session reviewing its source and both final HTML files; a fifth session reviewed build, Rust, CI and documents. The coordinator reproduced defects through production APIs and real Chromium, reviewed prior-fix dispositions, and ran complete verification, source/vector/build/browser checks, dependency audits, MSRV builds, fuzzing and Miri. Upstream internals were examined only at integration seams.

Only public fixtures and synthetic inputs were used. No real secret, live provider request, transaction broadcast, release, remote CI dispatch or tag was created.

### Coverage ledger

${table(["Check ID", "Category / group", "Outcome", "Evidence or gap"], checks.map((row) => [row.id, row.category, row.outcome, row.evidence]))}

### Target matrix

The repository-owned \`docs/audits/TARGETS.md\` supplied the target contract. The JSON twin expands all 24 rows. Fresh non-host link/run evidence and Envelope wasm32 Clippy remain unavailable; declared MSRV failures are separate defects.

${table(
  ["Row key", "Required", "Clippy", "Link", "Run / checks", "Evidence or gap"],
  [
    ["Launcher, x86_64 Linux, debug/release", "yes", "passed", "passed", "10 tests per profile; native acceptance passed", "Real launcher and Chromium"],
    ["Launcher, four non-host release rows", "yes", "passed", "not-run", "not-run", "No native runner/Docker"],
    ["Four WASM crates, x86_64 host, debug/release", "yes", "passed", "passed", "13+1 ignored, 4, 8 and 22 tests per profile", "57 passed per profile"],
    ["Dash/Codex32/Zcash, wasm32 release", "yes", "passed", "not-run", "Committed WASM passed Node/browsers", "Fresh Docker link blocked"],
    ["Envelope, wasm32 release", "yes", "blocked", "not-run", "Committed WASM passed unit/browser suites", "WASI headers and Docker unavailable"],
    ["Six fuzz targets, x86_64 host, nightly", "yes", "passed", "passed", "120 seconds each, no finding", "Locked/offline runs; corpus limits in TARGETS.md"],
  ],
)}

### Commands and artifact evidence

${table(["Command / inspection", "Outcome", "Counts / evidence"], commands)}

Fresh HTML SHA-256:

${artifacts.map(([name, hash]) => `- ${name} \`${hash}\``).join("\n")}

Exact command arguments, UTC start/end, exit codes, resource-stop state and log hashes are in local \`docs/audits/AUD-037-evidence/*.command.json\` and \`.log\`.

### Grants and mechanisms

${table(["Grant or mechanism", "Purpose", "Admits beyond purpose", "Narrowest form / result"], grants.map((row) => [row.grant, row.purpose, row.admits, row.narrowest]))}

No additional broad grant or isolation-window bypass was confirmed. Findings concern application lifecycle, accessibility, parser/admission and release tooling.

### New findings

${findingsText}

### Carried findings still open

${carriedText}

### Remediation and follow-up

The original AUD-036 cases for concealed private-key textarea edits, detached MHFE passwords, Cardano 404, duplicate token events, SLIP-39 conflicts, unknown signing commitments, staged descriptors, runtime custom contexts/networks, late results, Identity history, fuzz locks, launcher acceptance, accessible names and target/user documents are verified in their stated scopes. AUD-036-FUN006 is source-fixed but lacks a full high-index end-to-end scan. AUD-035's WASM freshness and pre-tag/tag-document items remain implemented but lack canonical/live proof. The new and carried findings above prevent release acceptance.

### Informational observations

- The complete single-worker \`pnpm verify\` passed: 669 files, 8,411 tests passed, 1 skipped; independent oracles, Rust tests, determinism and release assets passed. The initial heavily concurrent run had 28 timeouts and is not treated as 28 application defects.
- All 127 representative builds compiled and selective browser passed 28/28. Direct-file acceptance covers all 16 application/edition/engine cases after the four Firefox timeouts passed on scoped rerun. Layout checks found no issue at 1280, 768 or 390 pixels.
- Six locked fuzz targets completed 120 seconds each without a finding; Codex32 Miri passed. npm and RustSec scans found no unaccepted vulnerability.
- The extended browser matrix completed 410/410. Coverage has no accepted percentage: the concurrent run timed out and the single-worker run was invalidated by later production edits. Infrastructure timeouts are not converted into product findings.

### Assessment and limitations

${report.limitations.map((limitation) => `- ${limitation}`).join("\n")}

This release candidate is **not releasable as reviewed**. Correct the new and carried defects, add the required regressions, then repeat targeted security checks and the release-level canonical/target verification.
`;

const registerAdditions = newFindings.map((finding) => ({
  id: finding.id,
  severity: finding.severity,
  status: finding.status,
  title: finding.title,
  foundIn: { auditId: "AUD-037", commit: REVIEWED_COMMIT },
  fixCommits: [],
  verificationCommit: null,
  evidence: finding.evidence,
}));

function replaceJsonProperty(objectText, name, valueText) {
  const pattern = new RegExp(`("${name}":\\s*)("(?:[^"\\\\]|\\\\.)*"|null)`, "u");
  if (!pattern.test(objectText)) throw new Error(`Missing JSON property ${name}`);
  return objectText.replace(pattern, `$1${valueText}`);
}
function replaceJsonFixCommits(objectText, commit) {
  const pattern = /("fixCommits":\s*)\[[^\]]*\]/u;
  if (!pattern.test(objectText)) throw new Error("Missing fixCommits array");
  return objectText.replace(pattern, `$1[\n        "${commit}"\n    ]`);
}
function objectAt(text, start) {
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const character = text[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (character === "\\") {
      escaped = true;
      continue;
    }
    if (character === '"') quoted = !quoted;
    if (quoted) continue;
    if (character === "{") depth += 1;
    if (character === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  throw new Error("Unclosed register object");
}

function publish() {
  const markdownAlreadyPublished = readFileSync(markdownPath, "utf8").includes('<a id="aud-037"></a>');
  if (readFileSync(jsonPath, "utf8").includes('"auditId": "AUD-037"'))
    throw new Error("AUD-037 is already present in JSON");

  let markdown = readFileSync(markdownPath, "utf8");
  if (!markdownAlreadyPublished) {
  markdown = markdown.replace(
    "This record contains the full-scope version 2 audit of the 0.2.0 development snapshot. Its JSON twin is [json/0.2.0.json](json/0.2.0.json). Audit-only rerun scripts are in [harnesses/0.2.0/AUD-035](harnesses/0.2.0/AUD-035/README.md). Raw command logs and evidence are local only in `docs/audits/AUD-035-evidence/`.",
    "This record contains the full-scope version 2 audits of the 0.2.0 development and release-candidate snapshots. Its JSON twin is [json/0.2.0.json](json/0.2.0.json). Audit-only rerun scripts are linked from each round. Raw command logs and evidence remain local and ignored.",
  );
  markdown = markdown.replace(
    "| [AUD-036](#aud-036) | 2026-12-16 | `a829285` | FAIL |",
    "| [AUD-036](#aud-036) | 2026-12-16 | `a829285` | FAIL |\n| [AUD-037](#aud-037) | 2026-12-17 | `3f1033a` | FAIL |",
  );
  markdown = markdown.replace(
    /^\| (AUD-(?:035|036)-(?:SEC|FUN|API|BLD|ARC|UI|DOC)\d{3}) \| (\w+) \| (\w+) \| (.*?) \| (.*?) \| (.*?) \| (.*?) \| (.*?) \|$/gmu,
    (line, id, severity, oldStatus, title, foundIn, oldFix, oldVerification, oldEvidence) => {
      const update = registerUpdates[id];
      if (update === undefined) return line;
      const verification = update.status === "verified" ? verificationCommit : "not yet";
      return `| ${id} | ${severity} | ${update.status} | ${title} | ${foundIn} | ${update.fixCommit.slice(0, 8)} | ${verification} | ${update.evidence.replaceAll("; AUD-037", "")}; [AUD-037](#aud-037) |`;
    },
  );
  const registerRows = registerAdditions
    .map(
      (finding) =>
        `| ${finding.id} | ${finding.severity} | ${finding.status} | ${finding.title} | AUD-037 at \`${short}\` | none | none | ${finding.evidence} |`,
    )
    .join("\n");
  markdown = markdown.replace('<a id="aud-035"></a>', `${registerRows}\n\n<a id="aud-035"></a>`);
  writeFileSync(markdownPath, `${markdown.trimEnd()}\n\n${roundMarkdown}`);
  }

  let json = readFileSync(jsonPath, "utf8");
  const previousRound = JSON.parse(json).rounds.find((round) => round.auditId === "AUD-036");
  const missingLegacyIds = new Set(
    Object.keys(registerUpdates).filter(
      (id) => id.startsWith("AUD-036-") && !json.includes(`    {\n    "id": "${id}"`),
    ),
  );
  for (const [id, update] of Object.entries(registerUpdates)) {
    const marker = `    {\n    "id": "${id}"`;
    const start = json.indexOf(marker);
    if (start < 0 && missingLegacyIds.has(id)) continue;
    if (start < 0) throw new Error(`Missing register object ${id}`);
    const original = objectAt(json, start);
    let updated = replaceJsonProperty(original, "status", JSON.stringify(update.status));
    updated = replaceJsonFixCommits(updated, update.fixCommit);
    const verification = update.status === "verified" ? verificationCommit : null;
    updated = replaceJsonProperty(updated, "verificationCommit", JSON.stringify(verification));
    updated = replaceJsonProperty(updated, "evidence", JSON.stringify(update.evidence));
    json = json.replace(original, updated);
  }
  const roundJson = JSON.stringify(report, null, 2);
  const roundsEnd = '  ],\n  "register": [';
  if (!json.includes(roundsEnd)) throw new Error("Missing rounds boundary");
  json = json.replace(roundsEnd, `,\n${roundJson}\n${roundsEnd}`);
  const legacyAdditions = [...missingLegacyIds].map((id) => {
    const update = registerUpdates[id];
    const finding = previousRound.findings.find((row) => row.id === id);
    if (finding === undefined) throw new Error(`Missing AUD-036 finding metadata ${id}`);
    return {
      id,
      severity: finding.severity,
      status: update.status,
      title: finding.title,
      foundIn: { auditId: "AUD-036", commit: previousRound.snapshot.commit },
      fixCommits: [update.fixCommit],
      verificationCommit: update.status === "verified" ? verificationCommit : null,
      evidence: update.evidence,
    };
  });
  const additions = [...legacyAdditions, ...registerAdditions].map((entry) => `    ${JSON.stringify(entry, null, 2).replaceAll("\n", "\n    ")}`).join(",\n");
  const registerEnd = json.endsWith("\n  ]\n}\n") ? "\n  ]\n}\n" : "\n  ]\n}";
  if (!json.endsWith(registerEnd)) throw new Error("Missing register end");
  json = `${json.slice(0, -registerEnd.length)},\n${additions}${registerEnd}`;
  writeFileSync(jsonPath, json);

  let index = readFileSync(indexPath, "utf8");
  if (!index.includes("[AUD-037](0.2.0.md#aud-037)")) index = index.replace(
    "| [AUD-036](0.2.0.md#aud-036) | [0.2.0](0.2.0.md) | 2026-12-16      | `a829285`       | FAIL                                                    |",
    "| [AUD-036](0.2.0.md#aud-036) | [0.2.0](0.2.0.md) | 2026-12-16      | `a829285`       | FAIL                                                    |\n| [AUD-037](0.2.0.md#aud-037) | [0.2.0](0.2.0.md) | 2026-12-17      | `3f1033a`       | FAIL                                                    |",
  );
  writeFileSync(indexPath, index);
  console.log(JSON.stringify({ auditId: report.auditId, findings: report.findings.length, carried: carriedFindings.length, checks: checks.length, targets: targetMatrix.length, commands: executionEvidence.length }));
}

if (process.argv.includes("--write")) publish();
else console.log(JSON.stringify({ ready: false, pending: outcomes, findings: newFindings.length, carried: carriedFindings.length }));
