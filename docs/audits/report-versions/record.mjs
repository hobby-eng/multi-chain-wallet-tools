/**
 * record.json, beside this module: what the collection moved and changed, and the stages of later
 * edits of the files it holds. `check` proves from it that every former file comes back byte for
 * byte; `recover` gives them back; `recordStage` adds a later edit.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import {
  AUDITS,
  bindable,
  formerJson,
  formerMarkdown,
  lineEdits,
  linkTargets,
  sha256,
  undo,
} from "./version-records.mjs";
import { ROOT, isFile, read, visibleFiles } from "./repository.mjs";

export const RECORD = `${AUDITS}/report-versions/record.json`;
const EVIDENCE_FOLDER = /(^|\/)AUD-\d+-evidence\//u;

export function recordText(record) {
  const description =
    "Reports and harnesses collected by version: a documentation-only migration. No audit was " +
    "replayed; findings, verdicts, statuses, counts, commands, reviewed commits, source manifests " +
    "and artifact hashes keep their meaning, and every hash a record binds to a moved file can be " +
    "checked against the bytes recovered from this record. versions names each version's two " +
    "files. moved names each former report file, its place in the version records and its SHA-256 " +
    "before and after (after: its section or round as it stands there), with the edits that " +
    "recover its bytes. harnesses names each harness folder before and after its move, with the " +
    "SHA-256 of each file as filed. files lists every edited file by stage, at its path after the " +
    "collection; under docs/audits, with the edits that recover its bytes before the stage.";
  return `${JSON.stringify({ description, appliedAtUtc: new Date().toISOString(), ...record }, null, 2)}\n`;
}

export const loadRecord = () => JSON.parse(read(RECORD));

/** A file's bytes before every recorded stage, and the problems met undoing them. */
function beforeStages(record, path, text) {
  const problems = [];
  let current = text(path);
  for (const entry of record.files.filter((candidate) => candidate.path === path).reverse()) {
    if (sha256(current) !== entry.sha256After) {
      problems.push(`${path}: not as stage ${entry.stage} left it.`);
      break;
    }
    try {
      current = undo(current, entry.edits);
    } catch (error) {
      problems.push(`${path}: ${error.message}`);
      break;
    }
    if (sha256(current) !== entry.sha256Before)
      problems.push(`${path}: does not come back as it was before stage ${entry.stage}.`);
  }
  return { bytes: current, problems };
}

/** A moved report's former Markdown and JSON, from the version files before any later stage. */
function formerPair(record, moved, text) {
  const version = record.versions.find((entry) => entry.version === moved.version);
  const collected = (path) => beforeStages(record, path, text).bytes;
  return {
    markdown: formerMarkdown(collected(version.markdown), moved),
    json: formerJson(collected(version.json), moved),
  };
}

/** Problems of the moved reports: their recovery, their sections and rounds, and their IDs. */
function movedProblems(record, text) {
  const problems = [];
  const registers = new Map(
    record.versions.map(({ version, json }) => [
      version,
      new Set(JSON.parse(text(json)).register.map(({ id }) => id)),
    ]),
  );
  for (const moved of record.moved) {
    try {
      const back = formerPair(record, moved, text);
      for (const kind of ["markdown", "json"]) {
        if (sha256(back[kind].text) !== moved[kind].sha256Before)
          problems.push(`${moved[kind].from}: does not come back with its SHA-256.`);
        if (sha256(back[kind].section) !== moved[kind].sha256After)
          problems.push(`${moved[kind].to}: changed since the collection.`);
      }
      const found = JSON.parse(back.json.text);
      for (const { id } of found.findings ?? [])
        if (id.startsWith(`${moved.auditId}-`) && !registers.get(moved.version).has(id))
          problems.push(`${id}: not in the register of ${moved.version}.`);
      for (const { id } of [...(found.findings ?? []), ...(found.observations ?? [])])
        if (!back.markdown.section.includes(id)) problems.push(`${id}: not in its section.`);
    } catch (error) {
      problems.push(`${moved.auditId}: ${error.message}`);
    }
  }
  return problems;
}

/** Problems of the edited files under docs/audits: each stage undone gives its bytes before. */
function stageProblems(record, text) {
  const paths = [...new Set(record.files.map(({ path }) => path))].filter(bindable);
  return paths.flatMap((path) =>
    isFile(path) ? beforeStages(record, path, text).problems : [`${path}: missing.`],
  );
}

/** Problems of the moved harness folders: every file at its new path comes back as filed. */
function harnessProblems(record, text) {
  const problems = [];
  for (const { from, to, files } of record.harnesses)
    for (const { path, sha256: filed } of files) {
      if (isFile(`${from}/${path}`)) problems.push(`${from}/${path}: still at its former path.`);
      if (!isFile(`${to}/${path}`)) {
        problems.push(`${to}/${path}: missing.`);
        continue;
      }
      if (sha256(beforeStages(record, `${to}/${path}`, text).bytes) !== filed)
        problems.push(`${to}/${path}: does not come back as filed at ${from}/${path}.`);
    }
  return problems;
}

/** Problems of the tree: a former file back, or a Markdown link to a former path. */
function treeProblems(record, text) {
  const problems = [];
  const former = new Set(record.moved.flatMap(({ markdown, json }) => [markdown.from, json.from]));
  const folders = record.harnesses.map(({ from }) => `${from}/`);
  const isFormer = (path) =>
    former.has(path) || folders.some((folder) => `${path}/`.startsWith(folder));
  for (const path of visibleFiles()) {
    if (isFormer(path)) problems.push(`${path}: a former file is back.`);
    if (!path.endsWith(".md") || EVIDENCE_FOLDER.test(path)) continue;
    for (const { index, target } of linkTargets(text(path))) {
      const bare = target.replace(/^<|>$/gu, "").split("#")[0];
      if (bare !== "" && isFormer(posix.normalize(posix.join(posix.dirname(path), bare))))
        problems.push(`${path}:${index + 1}: links the former ${bare}.`);
    }
  }
  return problems;
}

/** Problems of the index: a row for each audit, and each former report file named. */
function indexProblems(record, text) {
  const index = text(`${AUDITS}/README.md`);
  const problems = [];
  for (const { auditId, version, markdown } of record.moved) {
    if (!index.includes(`(${version}.md#${auditId.toLowerCase()})`))
      problems.push(`README.md: no row for ${auditId}.`);
    if (!index.includes(posix.basename(markdown.from)))
      problems.push(`README.md: ${posix.basename(markdown.from)} not named.`);
  }
  return problems;
}

/** Checks the whole record; prints its problems and returns the exit status. */
export function check() {
  const record = loadRecord();
  const texts = new Map();
  const text = (path) => texts.get(path) ?? texts.set(path, read(path)).get(path);
  const problems = [
    ...movedProblems(record, text),
    ...stageProblems(record, text),
    ...harnessProblems(record, text),
    ...treeProblems(record, text),
    ...indexProblems(record, text),
  ];
  for (const problem of problems) console.log(problem);
  const files = record.harnesses.reduce((sum, { files: list }) => sum + list.length, 0);
  console.log(
    `${record.moved.length} moved reports, ${files} moved harness files and ` +
      `${new Set(record.files.map(({ path }) => path)).size} edited files checked, ${problems.length} problems.`,
  );
  return problems.length > 0 ? 1 : 0;
}

const writeAt = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

/** Writes an audit's former report pair and, if it had one, its former harness folder. */
export function recover(auditId, directory) {
  const record = loadRecord();
  const moved = record.moved.find((entry) => entry.auditId === auditId);
  if (moved === undefined) throw new Error(`${auditId} was not moved.`);
  const back = formerPair(record, moved, read);
  if (
    sha256(back.markdown.text) !== moved.markdown.sha256Before ||
    sha256(back.json.text) !== moved.json.sha256Before
  )
    throw new Error(`${auditId}: the recovered files do not have their recorded SHA-256.`);
  writeAt(join(directory, posix.basename(moved.markdown.from)), back.markdown.text);
  writeAt(join(directory, posix.basename(moved.json.from)), back.json.text);
  const harness = record.harnesses.find((entry) => entry.auditId === auditId);
  for (const { path, sha256: filed } of harness?.files ?? []) {
    const bytes = beforeStages(record, `${harness.to}/${path}`, read).bytes;
    if (sha256(bytes) !== filed)
      throw new Error(`${harness.to}/${path}: does not come back as filed.`);
    writeAt(join(directory, posix.basename(harness.from), path), bytes);
  }
  const folder = harness ? ` and ${posix.basename(harness.from)}/` : "";
  console.log(
    `${posix.basename(moved.markdown.from)}, its JSON${folder} recovered into ${directory}.`,
  );
  return 0;
}

/** Adds a later edit of `paths` as `stage`, their bytes before it read from `beforeDirectory`. */
export function recordStage(stage, beforeDirectory, paths) {
  const record = loadRecord();
  if (record.files.some((entry) => entry.stage === stage))
    throw new Error(`Stage ${stage} exists.`);
  for (const path of paths) {
    const before = readFileSync(join(beforeDirectory, path), "utf8");
    const after = read(path);
    if (before === after) throw new Error(`${path}: unchanged.`);
    record.files.push({
      stage,
      path,
      sha256Before: sha256(before),
      sha256After: sha256(after),
      ...(bindable(path) ? { edits: lineEdits(before, after) } : {}),
    });
  }
  writeFileSync(join(ROOT, RECORD), `${JSON.stringify(record, null, 2)}\n`);
  console.log(`Stage ${stage}: ${paths.length} files recorded.`);
  return check();
}
