/**
 * The collection itself, applied once: the version records written, the former pairs removed, the
 * harness folders moved to docs/audits/harnesses/<version>/AUD-NNN/, every Markdown link that
 * names a moved file relinked, and record.json written with what each step changed.
 */
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  rmdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  AUDITS,
  anchorOf,
  bindable,
  formerJson,
  formerMarkdown,
  lineEdits,
  sha256,
} from "./version-records.mjs";
import { VERSIONS, readReports, versionJson, versionMarkdown } from "./reports.mjs";
import { buildRegister } from "./register.mjs";
import { movedPath, relinkDocument, relinkSections } from "./references.mjs";
import { versionJsonText, versionMarkdownLines } from "./version-files.mjs";
import { ROOT, git, isFile, read, visibleFiles } from "./repository.mjs";
import { RECORD, check, recordText } from "./record.mjs";

const EVIDENCE_FOLDER = /(^|\/)AUD-\d+-evidence\//u;

/** The record entries of a version's collected reports, each checked to come back. */
function movedEntries(version, sections, markdown, json) {
  return sections.map(({ report, edits }, index) => {
    const entry = {
      auditId: report.auditId,
      version,
      markdown: {
        from: `${AUDITS}/${report.stem}.md`,
        to: `${versionMarkdown(version)}#${anchorOf(report.auditId)}`,
        sha256Before: sha256(report.markdown),
        sha256After: null,
        edits,
      },
      json: {
        from: `${AUDITS}/${report.stem}.json`,
        to: `${versionJson(version)}#/rounds/${index}`,
        sha256Before: sha256(report.json),
        sha256After: null,
      },
    };
    const markdownBack = formerMarkdown(markdown, entry);
    const jsonBack = formerJson(json, entry);
    if (markdownBack.text !== report.markdown || jsonBack.text !== report.json)
      throw new Error(`${report.auditId}: its former files do not come back.`);
    entry.markdown.sha256After = sha256(markdownBack.section);
    entry.json.sha256After = sha256(jsonBack.section);
    return entry;
  });
}

/** The version records: their files, their record entries and their collected reports. */
function collectVersions(reports, writes) {
  const versions = [];
  const moved = [];
  for (const { version, tag } of VERSIONS) {
    const audits = reports.filter((report) => report.version === version);
    const releaseCommit = tag === null ? null : git("rev-parse", `${tag}^{commit}`).trim();
    const register = buildRegister(version, reports);
    const document = versionMarkdown(version);
    const { lines, sections } = versionMarkdownLines(version, audits, reports, register);
    relinkSections(lines, sections, reports, document);
    const markdown = lines.join("\n");
    const json = versionJsonText(version, releaseCommit, audits, register);
    writes.set(document, markdown);
    writes.set(versionJson(version), json);
    moved.push(...movedEntries(version, sections, markdown, json));
    versions.push({
      version,
      releaseCommit,
      markdown: document,
      json: versionJson(version),
      audits: audits.map(({ auditId }) => auditId),
      findings: register.length,
      markdownSha256: sha256(markdown),
      jsonSha256: sha256(json),
    });
  }
  return { versions, moved };
}

/** The harness folders: where each file goes and the SHA-256 of its bytes as filed. */
function collectHarnesses(reports) {
  return reports
    .filter(({ harness }) => harness !== null)
    .map(({ auditId, version, harness }) => ({
      auditId,
      version,
      from: harness.from,
      to: harness.to,
      files: harness.files.map((path) => ({
        path,
        sha256: sha256(readFileSync(join(ROOT, harness.from, path))),
      })),
    }));
}

/** Every other Markdown file relinked, at its path after the collection; the index stays. */
function relinkDocuments(reports, writes) {
  const former = new Set(
    reports.flatMap(({ stem }) => [`${AUDITS}/${stem}.md`, `${AUDITS}/${stem}.json`]),
  );
  const files = [];
  for (const path of visibleFiles()) {
    if (!path.endsWith(".md") || former.has(path) || path === `${AUDITS}/README.md`) continue;
    if (EVIDENCE_FOLDER.test(path)) continue;
    const after = movedPath(path, reports);
    const before = read(path);
    const text = relinkDocument(before, { before: path, after, reports });
    if (text === before) continue;
    writes.set(after, text);
    files.push({
      stage: "collection",
      path: after,
      sha256Before: sha256(before),
      sha256After: sha256(text),
      ...(bindable(after) ? { edits: lineEdits(before, text) } : {}),
    });
  }
  return { files, removes: [...former].sort() };
}

/** Collects the reports: every file to write, move and remove, and the record of the change. */
export function collect() {
  const reports = readReports();
  const writes = new Map();
  const { versions, moved } = collectVersions(reports, writes);
  const harnesses = collectHarnesses(reports);
  const { files, removes } = relinkDocuments(reports, writes);
  return { writes, removes, record: { versions, moved, harnesses, files } };
}

const write = (path, text) => {
  mkdirSync(dirname(join(ROOT, path)), { recursive: true });
  writeFileSync(join(ROOT, path), text);
};

/** Writes what apply would change into `directory`, the repository left as it is. */
export function plan(directory) {
  const { writes, removes, record } = collect();
  for (const [path, text] of writes) {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), text);
  }
  writeFileSync(join(directory, "record.json"), recordText(record));
  writeFileSync(join(directory, "removes.txt"), `${removes.join("\n")}\n`);
  console.log(
    `${record.moved.length} reports into ${record.versions.length} versions, ` +
      `${record.harnesses.length} harness folders, ${record.files.length} files relinked.`,
  );
  return 0;
}

/** Moves each harness folder: a relinked file is written at its new path, any other renamed. */
function moveHarnesses(harnesses, writes) {
  for (const { from, to, files } of harnesses) {
    for (const { path } of files) {
      mkdirSync(dirname(join(ROOT, to, path)), { recursive: true });
      if (writes.has(`${to}/${path}`)) rmSync(join(ROOT, from, path));
      else renameSync(join(ROOT, from, path), join(ROOT, to, path));
    }
    removeEmptyFolders(from);
  }
}

/** Removes the folders the move emptied, deepest first; one that keeps ignored files stays. */
function removeEmptyFolders(path) {
  for (const entry of readdirSync(join(ROOT, path), { withFileTypes: true }))
    if (entry.isDirectory()) removeEmptyFolders(`${path}/${entry.name}`);
  if (readdirSync(join(ROOT, path)).length === 0) rmdirSync(join(ROOT, path));
}

/** Applies the collection once and checks it. */
export function apply() {
  if (isFile(RECORD)) throw new Error("record.json exists: the collection was applied already.");
  const { writes, removes, record } = collect();
  moveHarnesses(record.harnesses, writes);
  for (const [path, text] of writes) write(path, text);
  for (const path of removes) rmSync(join(ROOT, path));
  write(RECORD, recordText(record));
  console.log(
    `Collected ${record.moved.length} reports into ${record.versions.length} versions, moved ` +
      `${record.harnesses.length} harness folders, relinked ${record.files.length} files, ` +
      `removed ${removes.length} files.`,
  );
  return check();
}
