/**
 * The two files of a version's record: its Markdown, which opens with the audits and the register
 * and holds each report as a section, and its JSON twin, which holds each report's record as a
 * round, its lines as filed, and the register.
 */
import { INDENT, anchorOf, deeper, fenceMask, headingLevel } from "./version-records.mjs";
import { PRODUCT, VERSIONS, reviewedCommit } from "./reports.mjs";
import { REGISTER_NOTE, jsonEntry } from "./register.mjs";
import { cell, evidenceCell } from "./references.mjs";
import { git } from "./repository.mjs";

const short = (commit) => (/^[0-9a-f]{7,40}$/u.test(commit) ? commit.slice(0, 7) : commit);
const code = (commit) => `\`${short(commit)}\``;
const namesList = (names) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** Whether a reviewed commit is in this repository's history. */
function known(commit) {
  try {
    git("rev-parse", "--verify", "--quiet", `${commit}^{commit}`);
    return true;
  } catch {
    return false;
  }
}

/** The opening paragraph of a version's Markdown. */
function intro(version, audits) {
  const { note } = VERSIONS.find((entry) => entry.version === version);
  const missing = audits.filter(
    (report) => reviewedCommit(report) !== null && !known(reviewedCommit(report)),
  );
  const unrecorded = audits.filter((report) => reviewedCommit(report) === null);
  const parts = [];
  if (missing.length > 0)
    parts.push(
      `the commits that ${namesList(missing.map(({ auditId }) => auditId))} reviewed are not in this repository's history`,
    );
  if (unrecorded.length > 0)
    parts.push(`${namesList(unrecorded.map(({ auditId }) => auditId))} recorded none`);
  const placed =
    parts.length === 0
      ? ""
      : ` ${parts.join(", and ").replace(/^t/u, "T")}; their dates place them here.`;
  const harnesses = audits.some(({ harness }) => harness !== null)
    ? `The harnesses of its audits are in \`harnesses/${version}/AUD-NNN/\`, one folder for each audit that kept one.`
    : "None of its audits kept a harness folder.";
  return (
    `Every audit of version ${version} in one record: the audits in order, then the register of ` +
    "every finding with its last recorded status, then each audit's report as it was filed, its " +
    `headings one level down and its links pointing into these records. ${note}${placed} ` +
    `Its JSON twin, [json/${version}.json](json/${version}.json), holds each report's record as a ` +
    `round and the register. ${harnesses} [report-versions](report-versions/README.md) records ` +
    "where each report and harness was filed before and recovers it for a script that reads it " +
    "there. A later audit adds its section and round, and the register its entries, as text: " +
    "neither file is parsed and written out again, since that would change the bytes of the " +
    "collected reports that `collect.mjs check` holds."
  );
}

/** A link to an audit's section from the Markdown of `version`. */
function auditLink(report, version) {
  const file = report.version === version ? "" : `${report.version}.md`;
  return `[${report.auditId}](${file}#${anchorOf(report.auditId)})`;
}

/** The verification commit of a register entry, as the register note states it. */
function verificationCell(entry) {
  if (entry.verificationCommit) return code(entry.verificationCommit);
  if (entry.earlierVerification === undefined) return "not recorded";
  const { auditId, commit } = entry.earlierVerification;
  return `none in ${entry.disposedIn.auditId}; ${auditId}: ${code(commit)}`;
}

function registerRow(entry, reports, version) {
  const { foundIn, disposedIn } = entry;
  const found =
    foundIn.commit === "not recorded"
      ? `${foundIn.auditId}, commit not recorded`
      : `${foundIn.auditId} at ${code(foundIn.commit)}`;
  const evidence =
    entry.rawEvidence === null
      ? `As recorded in ${auditLink(disposedIn, version)}; no later disposition.`
      : `${auditLink(disposedIn, version)}: ${evidenceCell(entry.rawEvidence, reports, version)}`;
  const stop = /[.!?)]$/u.test(evidence) ? "" : ".";
  const related = entry.relatedIds
    ? `${stop} Related: ${entry.relatedIds.map(cell).join(", ")}.`
    : "";
  const fixes = entry.fixCommits.map(code).join(", ") || "not recorded";
  return (
    `| ${entry.id} | ${entry.severity} | ${cell(entry.title)} | ${found} | ${entry.status} | ` +
    `${fixes} | ${verificationCell(entry)} | ${evidence}${related} |`
  );
}

/** An audit's section heading: number, UTC completion date, reviewed commit and verdict. */
export function sectionHeading(report) {
  const commit = reviewedCommit(report);
  const reviewed = commit === null ? "commit not recorded" : code(commit);
  return `## ${[report.auditId, report.record.date, reviewed, report.verdict].join(" — ")}`;
}

/** A version's Markdown lines: its opening, then one section per report. */
export function versionMarkdownLines(version, audits, reports, register) {
  const lines = [
    `# ${PRODUCT} ${version} — audits`,
    "",
    intro(version, audits),
    "",
    "## Audits",
    "",
  ];
  lines.push(
    "| Audit | Completed (UTC) | Reviewed commit | Verdict |",
    "| --- | --- | --- | --- |",
  );
  for (const report of audits) {
    const commit = reviewedCommit(report);
    const reviewed = commit === null ? "not recorded" : code(commit);
    lines.push(
      `| ${auditLink(report, version)} | ${report.record.date} | ${reviewed} | ${cell(report.verdict)} |`,
    );
  }
  lines.push("", "## Findings register", "", REGISTER_NOTE, "");
  const columns = [
    "Finding ID",
    "Severity",
    "Title",
    "Found in",
    "Status",
    "Fix commit",
    "Verification commit",
    "Evidence",
  ];
  lines.push(`| ${columns.join(" | ")} |`, `|${" --- |".repeat(columns.length)}`);
  lines.push(...register.map((entry) => registerRow(entry, reports, version)), "");
  const sections = [];
  for (const report of audits) {
    const original = report.markdown.split("\n");
    const mask = fenceMask(original);
    sections.push({ report, start: lines.length, original });
    lines.push(`<a id="${anchorOf(report.auditId)}"></a>`, "", sectionHeading(report), "");
    lines.push(
      ...original.map((line, index) => {
        if (index === 0) return `**${report.title}**`;
        return !mask[index] && headingLevel(line) > 0 ? deeper(line) : line;
      }),
    );
  }
  return { lines, sections };
}

/** A version's JSON: each round as its lines were filed, indented, then the register. */
export function versionJsonText(version, releaseCommit, audits, register) {
  const rounds = audits.map(({ json }, index) => {
    const lines = json
      .slice(0, -1)
      .split("\n")
      .map((line) => INDENT + line);
    if (index < audits.length - 1) lines[lines.length - 1] += ",";
    return lines.join("\n");
  });
  const text =
    `{\n  "schemaVersion": 1,\n  "version": ${JSON.stringify(version)},\n` +
    `  "releaseCommit": ${JSON.stringify(releaseCommit)},\n` +
    `  "rounds": [\n${rounds.join("\n")}\n  ],\n` +
    `  "register": ${JSON.stringify(register.map(jsonEntry), null, 2).replaceAll("\n", "\n  ")}\n}\n`;
  const parsed = JSON.parse(text);
  audits.forEach(({ json, auditId }, index) => {
    if (JSON.stringify(parsed.rounds[index]) !== JSON.stringify(JSON.parse(json)))
      throw new Error(`${auditId}: its round differs from its record.`);
  });
  return text;
}
