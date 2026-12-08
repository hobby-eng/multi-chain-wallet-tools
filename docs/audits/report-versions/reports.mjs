/**
 * The reports filed as pairs AUD-NNN-<date>.md and .json before the collection, and the facts the
 * collection adds to them: the version each belongs to, its verdict as the report states it, and
 * where its harness folder goes.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { AUDITS, HARNESS_FOLDER, JSON_FOLDER, SECTION } from "./version-records.mjs";
import { ROOT, git, isFile, read } from "./repository.mjs";

export const PRODUCT = "Multi-Chain Wallet Tools";

/**
 * Each version, the tag that released it (null until it is released) and its audit numbers: each
 * report goes to the first release at or after the commit it reviewed.
 */
export const VERSIONS = [
  {
    version: "0.1.4",
    tag: "v0.1.4",
    first: 1,
    last: 9,
    note: "AUD-001 to AUD-009 reviewed commits after v0.1.3 that v0.1.4 released.",
  },
  {
    version: "0.1.5",
    tag: null,
    first: 10,
    last: 34,
    note:
      "AUD-010 to AUD-034 reviewed development after v0.1.4; 0.1.5 is not released yet, and its " +
      "release audit is added to this record at the release.",
  },
];

/**
 * Each report's verdict: its own stated conclusion, in its own words, shortened only by leaving
 * words out, and where it stands in the former report. A report that states none has `not stated`.
 */
export const VERDICTS = {
  "AUD-001": ["not a clean bill of health", "Assessment, line 36"],
  "AUD-002": [
    "fixes committed; release verification pending",
    "Scope and evidence boundary, line 41; Remaining limitations and release gates, line 83",
  ],
  "AUD-003": ["not stated", null],
  "AUD-004": ["not ready for real-fund use", "Assessment, line 56"],
  "AUD-005": ["not stated", null],
  "AUD-006": ["edge cases survive the first remediation", "Assessment, line 42"],
  "AUD-007": ["defects block a release", "Assessment, line 43"],
  "AUD-008": ["suitable for release-candidate review", "Release assessment, line 122"],
  "AUD-009": ["release-candidate quality", "Assessment, line 49"],
  "AUD-010": ["defects block the release process", "Assessment, line 46"],
  "AUD-011": ["finding blocks the canonical release path", "Assessment, line 46"],
  "AUD-012": ["not stated", null],
  "AUD-013": ["defects block release", "Assessment, line 43"],
  "AUD-014": ["release-blocking defect remains", "Assessment, line 44"],
  "AUD-015": ["not stated", null],
  "AUD-016": [
    "full Bitcoin Core compatibility not yet achieved",
    "Review evidence, Result, line 38",
  ],
  "AUD-017": ["four defects reproduced", "Assessment, line 39"],
  "AUD-018": [
    "in the reviewed parts no secret leaves the page",
    "Assessment and limitations, line 344",
  ],
  "AUD-019": ["no high or critical finding", "Outcome under the title, line 3"],
  "AUD-020": ["no critical, high, or medium finding", "Outcome under the title, line 3"],
  "AUD-021": [
    "fix the availability defect before publishing",
    "Assessment and limitations, line 307",
  ],
  "AUD-022": ["release acceptance not granted", "Assessment and limitations, line 468"],
  "AUD-023": ["no critical or high finding", "Assessment and limitations, line 749"],
  "AUD-024": ["issues block release of affected features", "Review result, line 14"],
  "AUD-025": ["no newly confirmed mapping/sampling defect", "Assessment and limitations, line 163"],
  "AUD-026": ["not releasable as reviewed", "Assessment and limitations, line 735"],
  "AUD-027": ["seven findings pass, six remain open", "Scope and methodology, line 28"],
  "AUD-028": ["incomplete baseline", "Assessment and limitations, line 744"],
  "AUD-029": [
    "28 original roots passed targeted verification",
    "Assessment and limitations, line 541",
  ],
  "AUD-030": ["gaps block full release", "Assessment and limitations, line 200"],
  "AUD-031": [
    "browser/feature-matrix and release approval remain open",
    "Assessment and limitations, line 203",
  ],
  "AUD-032": ["Docker comparison required before release", "Assessment and limitations, line 226"],
  "AUD-033": ["migration is partial", "Assessment and limitations, line 211"],
  "AUD-034": ["baseline, not release acceptance", "Assessment and limitations, line 1027"],
};

export const REPORT_FILE = /^AUD-(\d{3,})-(\d{4}-\d{2}-\d{2})\.(md|json)$/u;
/** A former report named in text, not inside another repository's path. */
export const REPORT_NAME =
  /(?<![\w/.-])((?:docs\/audits\/)?)(AUD-\d{3,}-\d{4}-\d{2}-\d{2})\.(md|json)(?![\w.-])/gu;

export const reviewedCommit = (report) => report.record.snapshot?.commit ?? null;
export const versionMarkdown = (version) => `${AUDITS}/${version}.md`;
export const versionJson = (version) => `${JSON_FOLDER}/${version}.json`;

export function versionOf(number) {
  const entry = VERSIONS.find(({ first, last }) => number >= first && number <= last);
  if (entry === undefined) throw new Error(`AUD-${number} belongs to no version.`);
  return entry.version;
}

/** A report's harness folder before and after the collection, or null when it has none. */
function harnessOf(auditId, version) {
  const from = `${AUDITS}/${auditId}-harnesses`;
  const files = git("ls-files", "-z", "--", `${from}/`)
    .split("\0")
    .filter((name) => name !== "" && isFile(name))
    .map((name) => name.slice(from.length + 1))
    .sort();
  return files.length === 0 ? null : { from, to: `${HARNESS_FOLDER}/${version}/${auditId}`, files };
}

/** The checks a former pair must pass to be collected and to come back byte for byte. */
function checkPair(name, stem, markdown, json, record, match) {
  if (record.auditId !== `AUD-${match[1]}` || record.auditNumber !== Number(match[1]))
    throw new Error(`${name}: the record names another audit.`);
  if (record.date !== match[2]) throw new Error(`${name}: the record has another date.`);
  const first = markdown.split("\n")[0];
  const title = /^# (.+)$/u.exec(first);
  if (title === null) throw new Error(`${stem}.md: the first line is not its title.`);
  if (!markdown.endsWith("\n") || markdown.endsWith("\n\n") || markdown.includes("\r"))
    throw new Error(`${stem}.md: not one line feed at the end, or a carriage return.`);
  if (!json.startsWith("{\n") || !json.endsWith("\n}\n") || json.includes("\r"))
    throw new Error(`${name}: not an object laid out one key per line.`);
  if (markdown.split("\n").some((line) => SECTION.test(line)))
    throw new Error(`${stem}.md: a line looks like a section anchor.`);
  if (!(record.auditId in VERDICTS)) throw new Error(`${record.auditId}: no verdict entry.`);
  return title[1];
}

/** The former pairs in the working tree, in audit order, with what the collection adds. */
export function readReports() {
  const reports = [];
  for (const name of readdirSync(join(ROOT, AUDITS)).sort()) {
    const match = REPORT_FILE.exec(name);
    if (match === null || match[3] !== "json") continue;
    const stem = name.slice(0, -".json".length);
    const json = read(`${AUDITS}/${name}`);
    const markdown = read(`${AUDITS}/${stem}.md`);
    const record = JSON.parse(json);
    const title = checkPair(name, stem, markdown, json, record, match);
    const number = Number(match[1]);
    const version = versionOf(number);
    const [verdict, verdictSource] = VERDICTS[record.auditId];
    const harness = harnessOf(record.auditId, version);
    reports.push({ stem, number, auditId: record.auditId, title, json, markdown, record, version });
    Object.assign(reports.at(-1), { verdict, verdictSource, harness });
  }
  const expected = VERSIONS.flatMap(({ first, last }) =>
    Array.from({ length: last - first + 1 }, (_, k) => first + k),
  );
  if (reports.map(({ number }) => number).join() !== expected.join())
    throw new Error(`Reports found: ${reports.map(({ auditId }) => auditId).join(", ")}.`);
  return reports;
}
