import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const evidence = resolve(root, "docs/audits/AUD-036-evidence");
const markdownPath = resolve(root, "docs/audits/0.2.0.md");
const jsonPath = resolve(root, "docs/audits/json/0.2.0.json");
const snapshot = JSON.parse(readFileSync(resolve(evidence, "snapshot.json"), "utf8"));
const procedureHashes = JSON.parse(readFileSync(resolve(evidence, "procedure-hashes.json"), "utf8"));
const commit = snapshot.commit;
const dispositions = {
  SEC001: ["verified", "44ee9065", "Concealed output placeholders and browser checks"],
  SEC002: ["verified", "3b581be4", "Concealed preimage, Copy and pagehide probes"],
  SEC003: ["verified", "3b581be4", "Pagehide clears phrase/preimage"],
  SEC004: ["verified", "4bb03573", "Header admission before bitmap decode"],
  SEC005: ["verified", "6afabd6f", "Parsed entropy array is wiped"],
  SEC006: ["verified", "3b581be4", "Preimage temporary buffers wiped in finally"],
  SEC007: ["verified", "78779bec", "Shell-mediated public copy, no vault grant"],
  SEC008: ["verified", "cabc4072", "Actual no-WASM selective variants passed"],
  SEC009: ["verified", "baf404c7", "Launcher cleanup failure tests"],
  FUN001: ["verified", "6afabd6f", "Independent Envelope permits recover"],
  FUN002: ["verified", "2f2140ba", "Excessive input total/fee rejected"],
  FUN003: ["verified", "6c5c5850", "Only endpoint-specific not-found becomes empty"],
  FUN004: ["verified", "1041ef56", "Coin-specific displayVersion"],
  FUN005: ["verified", "730b3e03", "rawtr unknown-script-tree warning"],
  FUN006: ["verified", "70ec768f", "Original truncated-gap paths return partial"],
  API001: ["verified", "f2fbf478", "Exact policy admission rejects invalid choices"],
  API002: ["verified", "e5b69d5c", "Clear suppresses late input-read outcome"],
  API003: ["verified", "cd3b6773", "Clipboard refusal is handled"],
  BLD001: ["fixed", "437fd03f", "Local freshness passed; canonical Docker blocked"],
  BLD002: ["verified", "e27f4995", "Real-path and atomic artifact writes"],
  BLD003: ["verified", "e27f4995", "HTML builder unknown arguments rejected"],
  BLD004: ["fixed", "445bcae3", "Pre-tag workflow implemented but not executed"],
  BLD005: ["verified", "76582738", "Dirty-tree documentation sync refused"],
  BLD006: ["verified", "af8665dc", "Script-only Inspector and all 127 variants compile"],
  BLD007: ["open", "437fd03f", "Catalog expanded; locked-fetch and post-run identity missing"],
  BLD008: ["verified", "af8665dc", "Dash/Bitcoin direct-file assertions pass"],
  BLD009: ["verified", "af8665dc", "Final-header and missing-header controls"],
  BLD010: ["verified", "e27f4995", "Recoverable artifact replacement tests"],
  ARC001: ["open", "437fd03f", "Host/all-target Clippy passed; cross-target tests/examples omitted"],
  ARC002: ["verified", "437fd03f", "All six fuzz targets completed 120-second budgets"],
  UI001: ["verified", "c23c4106", "Keyboard/tabpanel semantics in both editions"],
  UI002: ["verified", "c23c4106", "Every Scanner aria-controls resolves"],
  UI003: ["verified", "198343d4", "Cardano overflow resolved at 390px"],
  UI004: ["verified", "198343d4", "BIP38 caption and row spacing fixed"],
  UI005: ["verified", "198343d4", "Top-mode buttons use 12px"],
  DOC001: ["open", "437fd03f", "Matrix exists but required row properties are incomplete"],
  DOC002: ["verified", "153422be", "Original four-WASM/lockfile topology corrected"],
  DOC003: ["verified", "153422be", "Playwright and browser versions corrected"],
  DOC004: ["fixed", "445bcae3", "Signed UTC tag instructions implemented; no new tag"],
};
for (const [id, [, fixCommit]] of Object.entries(dispositions)) {
  if (!/^[0-9a-f]{8}$/u.test(fixCommit)) throw new Error(`Bad fix ${id}`);
}
const child = await import("node:child_process");
const resolved = Object.fromEntries(
  Object.entries(dispositions).map(([id, row]) => [
    id,
    [row[0], child.execFileSync("git", ["rev-parse", row[1]], { cwd: root, encoding: "utf8" }).trim(), row[2]],
  ]),
);
const markdown = readFileSync(markdownPath, "utf8");
let updatedMarkdown = markdown.replace(
  /^\| (AUD-035-(?:SEC|FUN|API|BLD|ARC|UI|DOC)\d{3}) \| (\w+) \| (\w+) \| (.*?) \| (.*?) \| (.*?) \| (.*?) \| (.*?) \|$/gmu,
  (line, id, oldSeverity, oldStatus, title, foundIn, oldFix, oldVerification, oldEvidence) => {
    const [status, fix, evidence] = resolved[id.slice(8)];
    const verification = status === "verified" ? commit : "not yet";
    return `| ${id} | ${oldSeverity} | ${status} | ${title} | ${foundIn} | ${fix.slice(0, 8)} | ${verification} | ${evidence}; [AUD-036](#aud-036) |`;
  },
);
writeFileSync(markdownPath, updatedMarkdown);
const section = updatedMarkdown.split('<a id="aud-036"></a>')[1];
const headings = [...section.matchAll(/^##### (AUD-036-[A-Z]+\d+) — (\w+) — (.+)$/gmu)];
const findings = headings.map((heading, index) => {
  const start = heading.index;
  const end = index + 1 < headings.length ? headings[index + 1].index : section.indexOf("### Remediation", start);
  const part = section.slice(start, end);
  const bullets = {};
  for (const match of part.matchAll(/^- \*\*([^*]+):\*\* (.+)$/gmu)) bullets[match[1]] = match[2];
  const id = heading[1];
  const reproduction = bullets["Reproduction"] ?? bullets["Reproduction / observed"] ?? part;
  const expected = bullets["Expected"] ?? bullets["Expected / observed"] ?? bullets["Expected / impact"] ?? part;
  const observed = bullets["Observed"] ?? bullets["Reproduction / observed"] ?? bullets["Expected / observed"] ?? part;
  const impact = bullets["Impact"] ?? bullets["Expected / impact"] ?? bullets["Observed / impact"] ?? part;
  return {
    id,
    category: id.split("-")[2].replace(/\d+$/u, ""),
    kind: "finding",
    title: heading[3],
    severity: heading[2].toLowerCase(),
    status: "open",
    releaseBlocking: /;\s*true\b/u.test(bullets["Status / release blocking"] ?? ""),
    affected: bullets["Affected"] ?? "See paired Markdown",
    locations: [...(bullets["Affected"] ?? "").matchAll(/`([^`]+)`/gu)].map((match) => match[1]),
    reproduction,
    expected,
    observed,
    impact,
    evidence: bullets["Evidence"] ?? "Paired Markdown and local AUD-036 evidence",
    recommendedFix: bullets["Recommended fix"],
    requiredVerification: bullets["Required verification"],
  };
});
for (const finding of findings) {
  for (const field of ["recommendedFix", "requiredVerification"])
    if (typeof finding[field] !== "string") throw new Error(`${finding.id} lacks ${field}`);
}
const ledgerText = section.split("### Coverage ledger")[1].split("### Target matrix")[0];
const checks = [...ledgerText.matchAll(/^\| (CHECK-[A-Z]+-\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gmu)].map((match) => ({
  id: match[1],
  category: match[2].trim(),
  outcome: match[3].trim(),
  evidence: match[4].trim(),
}));
if (checks.length !== 40) throw new Error(`Expected 40 checks, got ${checks.length}`);
const targetMatrix = [
  ...["debug", "release"].map((profile) => ({
    package: "key-derivation-launcher",
    target: "x86_64-unknown-linux-gnu",
    profile,
    features: "default with embedded page",
    environment: "Linux x86-64 and Chromium",
    required: true,
    clippy: "passed",
    link: "passed",
    run: profile === "debug" ? "passed" : "failed",
    checks: "8 tests per profile; native acceptance hit BLD004",
    evidence: "local Rust tests and launcher-runtime.log",
  })),
  ...["aarch64-unknown-linux-gnu", "x86_64-pc-windows-gnu", "aarch64-apple-darwin", "x86_64-apple-darwin"].map((target) => ({
    package: "key-derivation-launcher",
    target,
    profile: "release",
    features: "default with embedded page",
    environment: "no native runner",
    required: true,
    clippy: "passed",
    link: "not-run",
    run: "not-run",
    evidence: "local launcher-clippy-targets.log; no runner/Docker",
  })),
  ...["dash-shielded-wasm", "recovery-codex32-wasm", "recovery-envelope-wasm", "zcash-orchard-wasm"].flatMap((name) => {
    const counts = { "dash-shielded-wasm": "13 passed, 1 ignored", "recovery-codex32-wasm": "4 passed", "recovery-envelope-wasm": "8 passed", "zcash-orchard-wasm": "22 passed" };
    return ["debug", "release"].map((profile) => ({
      package: name,
      target: "x86_64-unknown-linux-gnu",
      profile,
      features: "manifest defaults",
      environment: "Linux x86-64 Cargo",
      required: true,
      clippy: "passed",
      link: "passed",
      run: "passed",
      checks: counts[name],
      evidence: `local Rust ${profile} tests`,
    }));
  }),
  ...["dash-shielded-wasm", "recovery-codex32-wasm", "zcash-orchard-wasm"].map((name) => ({
    package: name,
    target: "wasm32-unknown-unknown",
    profile: "release",
    features: "manifest defaults",
    environment: "committed WASM in Node and pinned browsers",
    required: true,
    clippy: "passed",
    link: "not-run",
    run: "passed",
    checks: "generated module tests",
    evidence: "local generated-WASM tests; fresh Docker link blocked",
  })),
  {
    package: "recovery-envelope-wasm",
    target: "wasm32-unknown-unknown",
    profile: "release",
    features: "manifest defaults",
    environment: "committed WASM in Node and pinned browsers",
    required: true,
    clippy: "blocked",
    link: "not-run",
    run: "passed",
    checks: "generated module tests",
    evidence: "local generated-WASM tests; host WASI headers and Docker unavailable",
  },
  {
    package: "six Rust fuzz targets",
    target: "x86_64-unknown-linux-gnu",
    profile: "cargo-fuzz nightly-2026-11-13",
    features: "manifest defaults",
    environment: "libFuzzer on Linux x86-64",
    required: true,
    clippy: "passed",
    link: "passed",
    run: "passed",
    checks: "120 seconds per target, no finding",
    evidence: "local fuzz-rust.log; lock identity not enforced",
  },
];
if (targetMatrix.length !== 19) throw new Error(`Expected 19 rows, got ${targetMatrix.length}`);
const grantsText = section.split("### Grants and mechanisms")[1].split("No additional isolation-window")[0];
const grants = [...grantsText.matchAll(/^\| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gmu)]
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
    findingId: null,
  }));
const executionEvidence = readdirSync(evidence)
  .filter((name) => name.endsWith(".command.json"))
  .sort()
  .map((name) => {
    const record = JSON.parse(readFileSync(resolve(evidence, name), "utf8"));
    return {
      label: record.label ?? record.name,
      command: (record.command ?? record.args).map((value) => value.replaceAll(/\/home\/[^/\s]+/gu, "/home/user")),
      startedUtc: record.startedUtc ?? record.start,
      endedUtc: record.endedUtc ?? record.end,
      exitCode: record.exitCode ?? record.code,
      signal: record.signal,
      resourceStop: record.resourceStop ?? record.stopReason ?? null,
      log: `docs/audits/AUD-036-evidence/${record.label ?? record.name}.log`,
      logSha256: record.logSha256 ?? record.sha256,
      commandRecord: `docs/audits/AUD-036-evidence/${name}`,
      commandRecordSha256: createHash("sha256").update(readFileSync(resolve(evidence, name))).digest("hex"),
      localOnly: true,
    };
  });
const round = {
  schemaVersion: 1,
  auditId: "AUD-036",
  auditNumber: 36,
  date: "2026-12-16",
  title: "Full-scope audit of the AUD-035 remediation snapshot",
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
      { scope: "Coordinator reproduction and disposition", model: null, reasoningEffort: null },
    ],
  },
  snapshot: {
    commit,
    commitComplete: true,
    workingTree: {
      baseline: snapshot.baselineWorkingTree,
      postValidationChanges: "Later tracked edits from a parallel session are excluded from this commit and fingerprint",
    },
    sourceFingerprint: snapshot.sourceFingerprint,
    trackedFiles: snapshot.trackedFileCount,
    remediationRange: "46fee8e178d6a90fb43888df5750097384eaa7bb..a829285d744f8547d8c1eeed1cc87a4db4df6c53 (24 commits, 263 files)",
  },
  scope: {
    applications: ["key-derivation", "activity-viewer", "discovery-scanner", "psbt-inspector"],
    editions: ["multi-chain", "dash-community"],
    included: "Complete current snapshot and all AUD-035 fixes, four independent application sessions and one build/Rust/docs session",
    upstream: "Integration seams only; no exhaustive transitive dependency audit",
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
  limitations: [
    "Docker socket permission denied; no canonical Docker/WASM comparison.",
    "Non-host launcher link/run and live pre-tag workflow were unavailable; Envelope wasm32 Clippy remains a gap.",
    "Extended browser matrix timed out after four hours with 464 passing cases; remaining cases unknown.",
    "Live providers, real regtest nodes and manual screen-reader testing were not performed.",
    "Later tracked edits from a parallel session were excluded from the reviewed commit and source fingerprint",
  ],
};
let previous = readFileSync(jsonPath, "utf8");
const registerStart = previous.indexOf('\n  "register": [');
if (registerStart < 0) throw new Error("Cannot locate register start");
const roundPrefix = previous.slice(0, registerStart);
let register = previous.slice(registerStart);
for (const [id, [status, fix, evidence]] of Object.entries(resolved)) {
  const idPattern = new RegExp(`\\{\\n\\s+"id": "AUD-035-${id}",[\\s\\S]*?\\n    \\}(?=,\\n    \\{\\n      "id": "AUD-|\\n  \\])`, "u");
  const match = previous.match(idPattern);
  if (!match) throw new Error(`Register entry not found ${id}`);
  const entry = {
    id: `AUD-035-${id}`,
    severity: match[0].match(/"severity": "(\w+)"/u)[1],
    status,
    title: match[0].match(/"title": "([^"]+)"/u)[1],
    foundIn: { auditId: "AUD-035", commit: "46fee8e178d6a90fb43888df5750097384eaa7bb" },
    fixCommits: [fix],
    verificationCommit: status === "verified" ? commit : null,
    evidence: `${evidence}; AUD-036`,
  };
  register = register.replace(idPattern, JSON.stringify(entry, null, 4));
}
previous = roundPrefix + register;
const insertion = previous.indexOf('\n  ],\n  "register": [');
if (previous.includes('"auditId": "AUD-036"')) {
  const oldRoundStart = previous.indexOf(',\n{\n    "schemaVersion": 1,\n    "auditId": "AUD-036"');
  if (oldRoundStart < 0) throw new Error("Cannot locate prior AUD-036 round");
  previous = previous.slice(0, oldRoundStart) + previous.slice(insertion);
}
const finalInsertion = previous.indexOf('\n  ],\n  "register": [');
if (finalInsertion < 0) throw new Error("Cannot locate rounds/register boundary");
const withRound = `${previous.slice(0, finalInsertion)},\n${JSON.stringify(round, null, 4)}${previous.slice(finalInsertion)}`;
writeFileSync(jsonPath, withRound);
const summary = {
  newFindings: findings.length,
  bySeverity: Object.fromEntries(["critical", "high", "medium", "low"].map((severity) => [severity, findings.filter((finding) => finding.severity === severity).length])),
  checks: checks.length,
  targets: targetMatrix.length,
  grants: grants.length,
  commands: executionEvidence.length,
  markdownSha256: createHash("sha256").update(readFileSync(markdownPath)).digest("hex"),
  jsonSha256: createHash("sha256").update(readFileSync(jsonPath)).digest("hex"),
};
writeFileSync(resolve(evidence, "report-data-summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary));
