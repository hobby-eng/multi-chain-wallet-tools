/**
 * The findings register of a version: one entry per finding its audits found, with the last
 * disposition any record gives. The rules below, and the note that states them in the version
 * record, are the register's only owner.
 */
import { evidenceText } from "./references.mjs";
import { reviewedCommit } from "./reports.mjs";

export const STATUSES = [
  "open",
  "fixed",
  "verified",
  "deferred",
  "accepted",
  "not-reproduced",
  "withdrawn",
  "duplicate",
];
const FINDING_ID = /^AUD-\d{3,}-[A-Z]+\d{3,}$/u;

export const REGISTER_NOTE =
  "Each finding keeps the ID its audit gave it. `Found in` is the audit and the commit it " +
  "reviewed. The status and the evidence are those of the last disposition any record gives: in " +
  "a record's findings, its remediation, or its `priorFindingDispositions`, the one map of later " +
  "dispositions read, whose text opens with the status. The evidence opens with the " +
  "audit that recorded it. Dispositions count in the order they were recorded: by the UTC time an " +
  "entry gives itself (`verifiedAtUtc`, `recordedAtUtc`), else by its audit's UTC completion " +
  "date; an entry with only a date comes before the timed entries of that date, and audit " +
  "numbers order the rest. `Verification commit` is the one the last disposition names; when it " +
  "names none, the cell says so and gives the last one an earlier record names, with its audit. " +
  "`Fix commit` lists every fix commit the records name for the finding. `not recorded` marks a " +
  "severity or a commit that no record gives. Records of kind observation stay in their audits' " +
  "own registers.";

/** The UTC time an entry gives itself, or null. */
function ownTime(entry) {
  const time = [entry.verifiedAtUtc, entry.recordedAtUtc].find(
    (value) => typeof value === "string",
  );
  return time === undefined ? null : new Date(time).toISOString();
}

/** The order in which a disposition was recorded, as REGISTER_NOTE states it. */
function orderKey(report, entry) {
  const time = ownTime(entry);
  return [
    time === null ? report.record.date : time.slice(0, 10),
    time === null ? 0 : 1,
    time ?? "",
    report.number,
  ];
}

const before = (a, b) => {
  for (let k = 0; k < a.length; k += 1) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  return 0;
};

/** The later dispositions a record keeps apart from its remediation, in the one map read: ID to text. */
function priorDispositions(report) {
  return Object.entries(report.record.priorFindingDispositions ?? {})
    .filter(([id]) => FINDING_ID.test(id))
    .map(([id, text]) => {
      const status = /^\s*([a-z-]+)/iu.exec(text)?.[1].toLowerCase();
      if (!STATUSES.includes(status))
        throw new Error(`${report.auditId}: the disposition of ${id} opens with no status.`);
      return { id, status, evidence: text };
    });
}

/** Every disposition of each finding ID over all reports, in the order they were recorded. */
function dispositions(reports) {
  const trail = new Map();
  const add = (report, entry, kind) =>
    trail.set(entry.id, [
      ...(trail.get(entry.id) ?? []),
      { report, entry, kind, key: orderKey(report, entry) },
    ]);
  for (const report of reports) {
    for (const entry of report.record.findings ?? []) add(report, entry, "finding");
    for (const entry of report.record.remediation ?? []) add(report, entry, "remediation");
    for (const entry of priorDispositions(report)) add(report, entry, "prior");
  }
  for (const items of trail.values()) items.sort((a, b) => before(a.key, b.key));
  return trail;
}

/** One register entry: its fields for the JSON, and the record that gave its disposition. */
function registerEntry(finding, report, items, reports) {
  const last = items.at(-1);
  if (!STATUSES.includes(last.entry.status))
    throw new Error(`${finding.id}: status ${last.entry.status} outside the standard.`);
  const later = items.filter((item) => item.kind !== "finding").map(({ entry }) => entry);
  const fixCommits = [...new Set(later.map(({ fixCommit }) => fixCommit).filter(Boolean))];
  const related = [
    ...new Set(
      items
        .filter((item) => item.kind === "finding")
        .flatMap(({ entry }) => entry.relatedFindings ?? []),
    ),
  ].filter((id) => id !== finding.id);
  const verificationCommit =
    last.kind === "finding" ? null : (last.entry.verificationCommit ?? null);
  const earlier =
    verificationCommit === null
      ? items
          .slice(0, -1)
          .findLast(({ kind, entry }) => kind !== "finding" && entry.verificationCommit)
      : undefined;
  return {
    id: finding.id,
    severity: finding.severity ?? "not recorded",
    status: last.entry.status,
    title: finding.title,
    foundIn: { auditId: report.auditId, commit: reviewedCommit(report) ?? "not recorded" },
    fixCommits,
    verificationCommit,
    ...(earlier
      ? {
          earlierVerification: {
            auditId: earlier.report.auditId,
            commit: earlier.entry.verificationCommit,
          },
        }
      : {}),
    evidence:
      last.kind === "finding"
        ? `As recorded in ${last.report.auditId}; no later disposition.`
        : `${last.report.auditId}: ${evidenceText(last.entry.evidence, reports)}`,
    ...(related.length > 0 ? { relatedIds: related } : {}),
    disposedIn: last.report,
    rawEvidence: last.kind === "finding" ? null : last.entry.evidence,
  };
}

/** The register of one version: one entry per finding its audits found, in audit order. */
export function buildRegister(version, reports) {
  const trail = dispositions(reports);
  const register = [];
  for (const report of reports.filter((candidate) => candidate.version === version)) {
    for (const finding of report.record.findings ?? []) {
      const origin = reports.find(({ auditId }) => finding.id.startsWith(`${auditId}-`));
      if (!(origin?.record.findings ?? []).some(({ id }) => id === finding.id))
        throw new Error(`${finding.id}: no report found it.`);
      if (origin !== report || register.some(({ id }) => id === finding.id)) continue;
      register.push(registerEntry(finding, report, trail.get(finding.id), reports));
    }
  }
  return register;
}

/** A register entry as the version's JSON holds it. */
export const jsonEntry = ({ disposedIn: _d, rawEvidence: _r, ...entry }) => entry;
