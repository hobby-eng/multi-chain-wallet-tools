import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const evidence = resolve(root, "docs/audits/AUD-035-evidence");
const markdown = readFileSync(resolve(root, "docs/audits/AUD-035-evidence/report-aud035.md"), "utf8");
const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const snapshot = JSON.parse(readFileSync(resolve(evidence, "snapshot.json"), "utf8"));
const procedureHashes = Object.fromEntries(
  Object.entries(JSON.parse(readFileSync(resolve(evidence, "procedure-hashes.json"), "utf8"))).filter(
    ([, value]) => value !== null,
  ),
);
const headings = [...markdown.matchAll(/^##### (AUD-035-[A-Z]+\d+) — (\w+) — (.+)$/gmu)];
const findings = headings.map((heading, index) => {
  const start = heading.index;
  const end = index + 1 < headings.length ? headings[index + 1].index : markdown.indexOf("### Remediation", start);
  const section = markdown.slice(start, end);
  const bullets = {};
  for (const match of section.matchAll(/^- \*\*([^*]+):\*\* (.+)$/gmu)) bullets[match[1]] = match[2];
  const id = heading[1];
  const category = id.split("-")[2].replace(/\d+$/u, "");
  const reproduction = bullets["Reproduction"] ?? bullets["Reproduction / observed"] ?? section;
  const expected = bullets["Expected"] ?? bullets["Expected / observed"] ?? bullets["Expected / impact"] ?? "The supported contract in the paired Markdown finding.";
  const observed = bullets["Observed"] ?? bullets["Reproduction / observed"] ?? bullets["Expected / observed"] ?? section;
  const impact = bullets["Impact"] ?? bullets["Expected / impact"] ?? bullets["Observed / impact"] ?? section;
  const statusText = bullets["Status / release blocking"] ?? "open; false";
  return {
    id,
    category,
    kind: "finding",
    title: heading[3],
    severity: heading[2].toLowerCase(),
    status: "open",
    releaseBlocking: /;\s*true\b/u.test(statusText),
    affected: bullets["Affected"] ?? "See paired Markdown.",
    locations: [...(bullets["Affected"] ?? "").matchAll(/`([^`]+)`/gu)].map((match) => match[1]),
    reproduction,
    expected,
    observed,
    impact,
    evidence: bullets["Evidence"] ?? "Paired Markdown and local AUD-035 evidence.",
    recommendedFix: bullets["Recommended fix"],
    requiredVerification: bullets["Required verification"],
  };
});
for (const finding of findings) {
  for (const field of ["recommendedFix", "requiredVerification"])
    if (typeof finding[field] !== "string") throw new Error(`${finding.id} lacks ${field}`);
}
const ledgerText = markdown.split("### Coverage ledger")[1].split("### Target matrix")[0];
const checks = [...ledgerText.matchAll(/^\| (CHECK-[A-Z]+-\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gmu)].map(
  (match) => ({
    id: match[1],
    category: match[2].trim(),
    outcome: match[3].trim(),
    evidence: match[4].trim(),
  }),
);
if (checks.length !== 40) throw new Error(`Expected 40 checks, found ${checks.length}`);
const wasm = (name, target, profile, clippy, link, run, evidenceText, required = true) => ({
  package: name,
  target,
  profile,
  features: "manifest defaults",
  environment: target === "wasm32-unknown-unknown" ? "committed WASM in Node and pinned browsers" : "Linux x86-64 Cargo",
  required,
  clippy,
  link,
  run,
  evidence: evidenceText,
});
const targetMatrix = [
  {
    package: "key-derivation-launcher",
    target: "x86_64-unknown-linux-gnu",
    profile: "debug",
    features: "default",
    environment: "Linux x86-64 Cargo",
    required: true,
    clippy: "passed",
    link: "passed",
    run: "passed",
    checks: "8 tests",
    evidence: "local rust-tests.log and rust-clippy-host-all.log",
  },
  {
    package: "key-derivation-launcher",
    target: "x86_64-unknown-linux-gnu",
    profile: "release",
    features: "default with embedded page",
    environment: "Linux x86-64 and Chromium",
    required: true,
    clippy: "passed",
    link: "passed",
    run: "failed",
    checks: "8 Rust tests passed; acceptance stopped at BLD009",
    evidence: "local launcher-release-tests-corrected.log and launcher-runtime.log",
  },
  ...["aarch64-unknown-linux-gnu", "x86_64-pc-windows-gnu", "aarch64-apple-darwin", "x86_64-apple-darwin"].map((target) => ({
    package: "key-derivation-launcher",
    target,
    profile: "release",
    features: "default with embedded page",
    environment: "no native runner available",
    required: true,
    clippy: "passed",
    link: "not-run",
    run: "not-run",
    evidence: "local launcher-clippy-targets.log; Docker/native runner unavailable",
  })),
  ...["dash-shielded-wasm", "recovery-codex32-wasm", "recovery-envelope-wasm", "zcash-orchard-wasm"].flatMap((name) => {
    const clippy = name === "dash-shielded-wasm" || name === "recovery-envelope-wasm" ? "failed" : "passed";
    const counts = { "dash-shielded-wasm": "13 passed, 1 ignored", "recovery-codex32-wasm": "4 passed", "recovery-envelope-wasm": "8 passed", "zcash-orchard-wasm": "22 passed" };
    return ["debug", "release"].map((profile) => wasm(name, "x86_64-unknown-linux-gnu", profile, clippy, "passed", "passed", `local Rust ${profile} tests; ${counts[name]}`));
  }),
  wasm("dash-shielded-wasm", "wasm32-unknown-unknown", "release", "failed", "not-run", "passed", "committed generated WASM passed Node/browser suites; fresh Docker link blocked"),
  wasm("recovery-codex32-wasm", "wasm32-unknown-unknown", "release", "passed", "not-run", "passed", "committed generated WASM passed unit/browser suites"),
  wasm("recovery-envelope-wasm", "wasm32-unknown-unknown", "release", "blocked", "not-run", "passed", "committed generated WASM passed; host WASI headers and Docker unavailable"),
  wasm("zcash-orchard-wasm", "wasm32-unknown-unknown", "release", "passed", "not-run", "passed", "committed generated WASM passed Node/browser suites"),
  {
    package: "zcash-orchard-wasm-fuzz/receivers",
    target: "x86_64-unknown-linux-gnu",
    profile: "cargo-fuzz nightly-2026-11-13",
    features: "default",
    environment: "libFuzzer on Linux x86-64",
    required: true,
    clippy: "failed",
    link: "passed",
    run: "passed",
    revision: "46fee8e178d6a90fb43888df5750097384eaa7bb plus the automatically updated fuzz lock for the campaign only",
    checks: "162197 runs, 301 seconds, no crash",
    evidence: "local fuzz-receivers.log; baseline lock restored after retaining diff",
  },
];
if (targetMatrix.length !== 19) throw new Error(`Expected 19 target rows, found ${targetMatrix.length}`);
const grantsText = markdown.split("### Grants and mechanisms")[1].split("The isolation-step review")[0];
const grants = [...grantsText.matchAll(/^\| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gmu)]
  .map((match) => match.slice(1).map((value) => value.trim()))
  .filter((row) => !row[0].startsWith("---") && row[0] !== "Grant or mechanism")
  .map((row) => ({
    grant: row[0],
    location: row[1],
    purpose: row[1],
    admits: row[2],
    narrowestForm: row[3],
    whyNoNarrower: row[3],
    order: null,
    findingId: row[4] === "none" ? null : `AUD-035-${row[4].split("/")[0]}`,
  }));
const executionEvidence = readdirSync(evidence)
  .filter((name) => name.endsWith(".command.json") && name !== "environment.command.json")
  .sort()
  .map((name) => {
    const record = JSON.parse(readFileSync(resolve(evidence, name), "utf8"));
    const label = record.label ?? record.name;
    return {
      label,
      command: (record.command ?? record.args).map((value) => value.replaceAll(/\/home\/[^/\s]+/gu, "/home/user")),
      startedUtc: record.startedUtc ?? record.start,
      endedUtc: record.endedUtc ?? record.end,
      exitCode: record.exitCode ?? record.code,
      signal: record.signal,
      resourceStop: record.resourceStop ?? record.stopReason ?? null,
      log: `docs/audits/AUD-035-evidence/${label}.log`,
      logSha256: record.logSha256 ?? record.sha256,
      commandRecord: `docs/audits/AUD-035-evidence/${name}`,
      commandRecordSha256: sha256(resolve(evidence, name)),
      localOnly: true,
    };
  });
const report = {
  schemaVersion: 1,
  auditId: "AUD-035",
  auditNumber: 35,
  date: "2026-12-15",
  title: "Full-scope security and correctness audit of 0.2.0 development snapshot",
  reviewer: {
    name: "Kimi Code coordinator with five scoped read-only review agents",
    model: null,
    reasoningEffort: null,
    phases: ["crypto/backups", "PSBT/descriptors", "network/discovery", "browser/UI", "build/CI/docs", "coordinator reproduction and challenge"],
  },
  snapshot: {
    commit: snapshot.commit,
    commitComplete: true,
    workingTree: {
      baseline: "clean",
      later: "audit reports and harnesses only; one automatic fuzz lock update was reverted",
      tree: snapshot.tree,
    },
    sourceFingerprint: snapshot.sourceFingerprint,
    trackedFiles: snapshot.trackedFileCount,
    artifacts: "Eight HTML files freshly built from reviewed product source with committed generated WASM",
  },
  scope: {
    applications: ["key-derivation", "activity-viewer", "discovery-scanner", "psbt-inspector"],
    editions: ["multi-chain", "dash-community"],
    included: "All shared packages, tooling, workflows, documentation, Rust/WASM crates and public operations",
    upstream: "Security-sensitive integration seams inspected; no complete line-by-line transitive dependency audit",
    liveProviders: false,
    realSecrets: false,
  },
  procedureHashes,
  verdict: "FAIL",
  auditKind: "ordinary",
  releasePhase: null,
  checks,
  targetMatrix,
  grants,
  findings,
  observations: [],
  remediation: findings.map((finding) => ({
    id: finding.id,
    status: "open",
    fixCommit: null,
    verificationCommit: null,
    evidence: finding.evidence,
  })),
  executionEvidence,
  evidenceNotes: ["The reviewer environment.command.json record was superseded by capture.mjs environment.log and is retained locally without an executed-log hash binding."],
  limitations: [
    "Docker socket permission denied; no canonical Docker/WASM byte comparison.",
    "Non-host launcher link/run rows were unavailable; Envelope wasm32 Clippy lacked host WASI headers.",
    "The extended browser matrix was stopped after 57 passing Chromium Multi-Chain cases; remaining cases were not run.",
    "Live providers, real Core regtest, hardware wallets and MuSig signing were not exercised.",
    "Screen readers, manual keyboard-only interaction and OS clipboard history were not tested.",
    "Full-scope audit with incomplete execution; no exhaustive proof or security certification.",
  ],
};
const version = {
  schemaVersion: 1,
  version: "0.2.0",
  releaseCommit: null,
  rounds: [report],
  register: findings.map((finding) => ({
    id: finding.id,
    severity: finding.severity,
    status: "open",
    title: finding.title,
    foundIn: { auditId: "AUD-035", commit: snapshot.commit },
    fixCommits: [],
    verificationCommit: null,
    evidence: finding.evidence,
  })),
};
writeFileSync(resolve(root, "docs/audits/json/0.2.0.json"), `${JSON.stringify(version, null, 2)}\n`);
const summary = {
  findings: findings.length,
  bySeverity: Object.fromEntries(["critical", "high", "medium", "low"].map((severity) => [severity, findings.filter((finding) => finding.severity === severity).length])),
  checks: checks.length,
  targets: targetMatrix.length,
  grants: grants.length,
  commands: executionEvidence.length,
  reportSha256: sha256(resolve(root, "docs/audits/0.2.0.md")),
  jsonSha256: sha256(resolve(root, "docs/audits/json/0.2.0.json")),
};
writeFileSync(resolve(evidence, "report-data-summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary));
