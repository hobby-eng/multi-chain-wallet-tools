import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const evidence = resolve(root, "docs/audits/AUD-036-evidence");
const markdownPath = resolve(root, "docs/audits/0.2.0.md");
const jsonPath = resolve(root, "docs/audits/json/0.2.0.json");
const markdown = readFileSync(markdownPath, "utf8");
const version = JSON.parse(readFileSync(jsonPath, "utf8"));
const report = version.rounds[1];
const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const headings = [...markdown.matchAll(/^##### (AUD-036-[A-Z]+\d+) — (\w+) — (.+)$/gmu)].map((match) => ({
  id: match[1],
  severity: match[2].toLowerCase(),
  title: match[3],
}));
assert.equal(headings.length, report.findings.length);
assert.deepEqual(
  headings,
  report.findings.map(({ id, severity, title }) => ({ id, severity, title })),
);
assert.equal(new Set(headings.map(({ id }) => id)).size, headings.length);
assert.deepEqual(
  new Set(report.remediation.map(({ id }) => id)),
  new Set(headings.map(({ id }) => id)),
);
assert.equal(report.checks.length, 40);
assert.equal(report.targetMatrix.length, 19);
for (const grant of report.grants) {
  if (grant.findingId !== null) assert.ok(headings.some(({ id }) => id === grant.findingId));
}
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
}
const identity = JSON.parse(readFileSync(resolve(evidence, "final-source-identity.json"), "utf8"));
const concurrentChangesExcluded = report.snapshot.workingTree.postValidationChanges;
assert.ok(identity.matches || (identity.unexpected.length > 0 && concurrentChangesExcluded));
const staged = execFileSync("git", ["diff", "--cached", "--name-only"], { cwd: root, encoding: "utf8" });
assert.ok(!staged.includes("AUD-036-evidence"));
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
  markdownJsonIdsTitlesSeverities: "passed",
  uniqueIdsAndRemediation: "passed",
  sharedRustVersionSchemas: "passed in schema-validation-scope.log",
  checks: report.checks.length,
  targets: report.targetMatrix.length,
  findings: report.findings.length,
  commands: report.executionEvidence.length,
  commandAndLogHashes: "passed",
  sourceIdentity: identity.matches ? "passed" : "baseline fingerprint confirmed; later tracked edits excluded",
  committedLinks: "passed",
  publicationPrivacyAndEnglish: "passed",
  evidenceStaged: false,
  markdownSha256: sha256(markdownPath),
  jsonSha256: sha256(jsonPath),
  limitation: "Publication consistency only; product verdict remains FAIL.",
};
writeFileSync(resolve(evidence, "report-validation.json"), `${JSON.stringify(validation, null, 2)}\n`);
console.log(JSON.stringify(validation));
