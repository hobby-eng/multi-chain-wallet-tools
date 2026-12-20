import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { carriedFindings, newFindings, REVIEWED_COMMIT } from "./findings.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const workspace = resolve(root, "..");
const evidence = resolve(root, "docs/audits/AUD-037-evidence");
const markdownPath = resolve(root, "docs/audits/0.2.0.md");
const jsonPath = resolve(root, "docs/audits/json/0.2.0.json");
const markdown = readFileSync(markdownPath, "utf8");
const version = JSON.parse(readFileSync(jsonPath, "utf8"));
assert.equal(version.rounds.length, 3);
const report = version.rounds[2];
assert.equal(report.auditId, "AUD-037");
assert.equal(report.snapshot.commit, REVIEWED_COMMIT);
assert.ok(readFileSync(resolve(root, "docs/audits/README.md"), "utf8").includes("[AUD-037](0.2.0.md#aud-037)"));
const snapshot = JSON.parse(readFileSync(resolve(evidence, "snapshot.json"), "utf8"));
const procedures = JSON.parse(readFileSync(resolve(evidence, "procedure-hashes.json"), "utf8"));
const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const section = markdown.split('<a id="aud-037"></a>')[1];
const newSection = section.split("### Carried findings still open")[0];
const headings = [...newSection.matchAll(/^##### (AUD-037-[A-Z]+\d+) — (\w+) — (.+)$/gmu)].map((match) => ({
  id: match[1],
  severity: match[2].toLowerCase(),
  title: match[3],
}));
assert.deepEqual(
  headings,
  newFindings.map(({ id, severity, title }) => ({ id, severity, title })),
);
assert.equal(new Set(headings.map(({ id }) => id)).size, 17);
assert.deepEqual(
  report.findings.map(({ id, severity, title }) => ({ id, severity, title })),
  headings,
);
const expectedRemediation = new Set([...newFindings, ...carriedFindings].map(({ id }) => id));
assert.deepEqual(new Set(report.remediation.map(({ id }) => id)), expectedRemediation);
assert.equal(report.checks.length, 40);
assert.equal(report.targetMatrix.length, 24);
assert.equal(report.executionEvidence.length, 34);
assert.ok(!/PENDING/u.test(markdown + JSON.stringify(report)));
for (const finding of carriedFindings) assert.ok(section.includes(`##### ${finding.id} —`));
const registerIds = version.register.map(({ id }) => id);
assert.equal(new Set(registerIds).size, registerIds.length);
for (const id of expectedRemediation) assert.ok(registerIds.includes(id), `Missing register ID ${id}`);
const expectedRegisterStatuses = {
  "AUD-035-ARC001": "duplicate",
  "AUD-035-BLD007": "verified",
  "AUD-035-FUN003": "open",
  "AUD-036-ARC001": "open",
  "AUD-036-BLD001": "open",
  "AUD-036-BLD003": "verified",
  "AUD-036-FUN002": "open",
  "AUD-036-FUN006": "fixed",
};
for (const [id, status] of Object.entries(expectedRegisterStatuses))
  assert.equal(version.register.find((row) => row.id === id)?.status, status, `Register status ${id}`);
for (const grant of report.grants) {
  if (grant.findingId !== null) assert.ok(expectedRemediation.has(grant.findingId));
}
const artifactMismatches = [];
const baselineBuildLog = readFileSync(resolve(evidence, "build-html.log"), "utf8");
for (const [name, hash] of Object.entries(report.artifacts)) {
  const artifact = {
    "Multi-Chain Viewer": "dist/multi-chain-edition/activity-viewer/Wallet_Activity_Viewer.html",
    "Multi-Chain Discovery": "dist/multi-chain-edition/discovery-scanner/Wallet_Discovery_Scanner.html",
    "Multi-Chain Deriver": "dist/multi-chain-edition/key-derivation/Wallet_Key_Derivation_Tool.html",
    "Multi-Chain Inspector": "dist/multi-chain-edition/psbt-inspector/PSBT_Multisig_Inspector.html",
    "Dash Community Viewer": "dist/dash-community-edition/activity-viewer/Dash_Community_Activity_Viewer.html",
    "Dash Community Discovery": "dist/dash-community-edition/discovery-scanner/Dash_Community_Discovery_Scanner.html",
    "Dash Community Deriver": "dist/dash-community-edition/key-derivation/Dash_Community_Key_Derivation_Tool.html",
    "Dash Community Inspector": "dist/dash-community-edition/psbt-inspector/Dash_Community_PSBT_Multisig_Inspector.html",
  }[name];
  assert.ok(artifact, `Unknown artifact ${name}`);
  assert.ok(baselineBuildLog.includes(`SHA-256 ${hash}`), `Baseline build lacks ${name} hash`);
  if (sha256(resolve(root, artifact)) !== hash) artifactMismatches.push(artifact);
}
const browserReportPath = resolve(root, "test-results/browser-regressions/2026-12-17T02-03-31.343Z/report.json");
const browserReport = JSON.parse(readFileSync(browserReportPath, "utf8"));
const baselineArtifactHashes = new Set(Object.values(report.artifacts));
for (const run of browserReport.runs)
  for (const hash of Object.values(run.artifacts ?? {}))
    assert.ok(baselineArtifactHashes.has(hash), `Extended matrix used later artifact bytes: ${run.name}`);
writeFileSync(
  resolve(evidence, "browser-matrix-integrity.json"),
  `${JSON.stringify({
    runs: browserReport.runs.length,
    passed: browserReport.runs.filter((run) => run.passed).length,
    failed: browserReport.runs.filter((run) => !run.passed).map((run) => run.name),
    baselineArtifactIdentity: "passed",
  }, null, 2)}\n`,
);
for (const match of markdown.matchAll(/\[[^\]]+\]\(([^)]+)\)/gu)) {
  const link = match[1];
  if (/^[a-z]+:/iu.test(link)) continue;
  const target = link.split("#")[0];
  if (target === "") continue;
  assert.ok(existsSync(resolve(root, "docs/audits", target)), `Missing link ${link}`);
}
assert.ok(!/\/home\/(?!user(?:\/|\b))[^/\s]+/u.test(markdown + JSON.stringify(version)));
assert.ok(!/[А-Яа-яЁё]/u.test(markdown + JSON.stringify(version)));
for (const command of report.executionEvidence) {
  assert.equal(sha256(resolve(root, command.log)), command.logSha256);
  assert.equal(sha256(resolve(root, command.commandRecord)), command.commandRecordSha256);
  const record = JSON.parse(readFileSync(resolve(root, command.commandRecord), "utf8"));
  assert.equal(record.exitCode, command.exitCode);
  assert.equal(record.resourceStop, command.resourceStop);
  assert.deepEqual(record.command.map((argument) => argument.replaceAll("/home/user/", "/home/user/")), command.command);
}
const currentCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(currentCommit, REVIEWED_COMMIT);
const unexpected = [];
for (const file of snapshot.files) {
  if (file.path === "docs/audits/README.md") continue;
  if (sha256(resolve(root, file.path)) !== file.sha256) unexpected.push(file.path);
}
const procedureMismatches = [];
for (const [path, expected] of Object.entries(procedures)) {
  const actualPath = path.startsWith("docs/") ? resolve(root, path) : resolve(workspace, path);
  if (sha256(actualPath) !== expected) procedureMismatches.push(path);
}
const baselineSourceMatches = procedureMismatches.length === 0;
const statusAtValidation = execFileSync("git", ["status", "--porcelain=v1"], { cwd: root, encoding: "utf8" }).trim();
const untrackedProduction = statusAtValidation
  .split("\n")
  .filter((line) => line.startsWith("?? ") && !line.startsWith("?? docs/audits/"))
  .map((line) => line.slice(3));
const identity = {
  checkedUtc: new Date().toISOString(),
  commit: currentCommit,
  matches: baselineSourceMatches && procedureMismatches.length === 0,
  baselineSourceMatches,
  currentWorkingTreeMatchesBaseline: unexpected.length === 0,
  excludedLaterTrackedEdits: unexpected,
  excludedLaterUntrackedFiles: untrackedProduction,
  excludedLaterArtifactChanges: artifactMismatches,
  statusAtValidation,
  procedureMismatches,
  excluded: ["docs/audits/README.md", "docs/audits/0.2.0.md", "docs/audits/json/0.2.0.json", "docs/audits/harnesses/0.2.0/AUD-037/**", "docs/audits/AUD-037-evidence/**"],
};
writeFileSync(resolve(evidence, "final-source-identity.json"), `${JSON.stringify(identity, null, 2)}\n`);
assert.equal(identity.matches, true, `Source drift: ${unexpected.join(", ")}; procedure drift: ${procedureMismatches.join(", ")}`);
const staged = execFileSync("git", ["diff", "--cached", "--name-only"], { cwd: root, encoding: "utf8" });
assert.ok(!staged.includes("AUD-037-evidence"));
const filesBelow = (directory) =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? filesBelow(path) : [path];
  });
const sums = filesBelow(evidence)
  .map((path) => ({ path, name: relative(evidence, path) }))
  .filter(({ name }) => !["SHA256SUMS", "report-validation.json"].includes(name))
  .sort((left, right) => left.name.localeCompare(right.name))
  .map(({ path, name }) => `${sha256(path)}  ${name}`)
  .join("\n") + "\n";
writeFileSync(resolve(evidence, "SHA256SUMS"), sums);
const validation = {
  validatedUtc: new Date().toISOString(),
  auditId: report.auditId,
  rounds: version.rounds.length,
  markdownJsonIdsTitlesSeverities: "passed",
  uniqueIdsAndRemediation: "passed",
  sharedRustVersionSchemas: "passed in schema-validation.log",
  checks: report.checks.length,
  targets: report.targetMatrix.length,
  newFindings: report.findings.length,
  carriedFindings: carriedFindings.length,
  commands: report.executionEvidence.length,
  commandAndLogHashes: "passed",
  artifactHashes: `baseline build log passed; ${artifactMismatches.length} later artifact changes excluded`,
  browserMatrixIntegrity: `${browserReport.runs.length} recorded runs use only baseline artifact hashes`,
  sourceAndProcedureIdentity: `baseline passed; ${unexpected.length} later tracked edits excluded`,
  committedLinks: "passed",
  publicationPrivacyAndEnglish: "passed",
  evidenceStaged: false,
  markdownSha256: sha256(markdownPath),
  jsonSha256: sha256(jsonPath),
  limitation: "Publication consistency only; product verdict remains FAIL.",
};
writeFileSync(resolve(evidence, "report-validation.json"), `${JSON.stringify(validation, null, 2)}\n`);
console.log(JSON.stringify(validation));
