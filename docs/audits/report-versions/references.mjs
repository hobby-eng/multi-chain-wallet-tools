/**
 * Where the files the collection moves stand now, and the links that name them: a former report
 * file is a section or round of its version's records, a harness file is in its audit's folder
 * under docs/audits/harnesses/<version>/. A link keeps its target; only the path to it changes.
 */
import { posix } from "node:path";
import { AUDITS, SCHEME, anchorOf, fenceMask, headingAnchors, relink } from "./version-records.mjs";
import { REPORT_NAME, versionJson, versionMarkdown } from "./reports.mjs";

const FORMER_FILE = /^docs\/audits\/(AUD-\d{3,}-\d{4}-\d{2}-\d{2})\.(md|json)$/u;

/** A former report's place in the version records: its file and, for Markdown, its anchor. */
export function placeOf(reports, stem, extension) {
  const report = reports.find((candidate) => candidate.stem === stem);
  if (report === undefined) return null;
  const file = extension === "md" ? versionMarkdown(report.version) : versionJson(report.version);
  return { file, anchor: extension === "md" ? anchorOf(report.auditId) : null, report };
}

/** A place written relative to docs/audits, where the former reports were filed. */
export const location = (place) =>
  `${posix.relative(AUDITS, place.file)}${place.anchor === null ? "" : `#${place.anchor}`}`;

/** The path a repository path has after the collection: a harness file moves with its folder. */
export function movedPath(path, reports) {
  for (const { harness } of reports)
    if (harness !== null && (path === harness.from || path.startsWith(`${harness.from}/`)))
      return harness.to + path.slice(harness.from.length);
  return path;
}

/** A record's evidence as one text, a former report named by its place in the version records. */
export function evidenceText(evidence, reports) {
  const text = Array.isArray(evidence)
    ? evidence.join("; ")
    : typeof evidence === "string"
      ? evidence
      : JSON.stringify(evidence);
  return text.replace(REPORT_NAME, (name, prefix, stem, extension) => {
    const place = placeOf(reports, stem, extension);
    return place === null ? name : prefix + location(place);
  });
}

/** Text for a table cell, on one line, its backslashes, pipes and angle brackets escaped. */
export const escaped = (text) =>
  String(text)
    .replace(/\s+/gu, " ")
    .replaceAll("\\", "\\\\")
    .replaceAll("|", "\\|")
    .replaceAll("<", "&lt;");
export const cell = (text) => escaped(text).trim();

/** Evidence for a cell of the version record `version`, each former report a link to its place. */
export function evidenceCell(evidence, reports, version) {
  const text = evidenceText(evidence, []).replace(/\s+/gu, " ").trim();
  let result = "";
  let position = 0;
  for (const match of text.matchAll(REPORT_NAME)) {
    const place = placeOf(reports, match[2], match[3]);
    if (place === null) continue;
    const own = place.file === versionMarkdown(version) && place.anchor !== null;
    const href = own ? `#${place.anchor}` : location(place);
    result += `${escaped(text.slice(position, match.index))}[${match[1]}${location(place)}](${href})`;
    position = match.index + match[0].length;
  }
  return result + escaped(text.slice(position));
}

/** A fragment of a former report: its heading's anchor in the version's Markdown. */
function fragmentOf(place, fragment, sections, target) {
  if (fragment === "") return place.anchor;
  const anchor = sections.find(({ report }) => report === place.report)?.anchors.get(fragment);
  if (anchor === undefined || place.anchor === null) throw new Error(`No place for ${target}.`);
  return anchor;
}

/**
 * The target a link of `document` has once the collection is applied: `before` is the document's
 * path before it, `after` its path then. A link to a former report goes to its version record and
 * section, a link into a harness folder follows the folder, and a link of a moved document keeps
 * its target. In a collected report (`section`), a link to one of its own headings follows the
 * heading to its anchor in the version's Markdown. Any other target stays as written.
 */
export function newTarget(target, { before, after, reports, sections = [], section = null }) {
  const angle = target.startsWith("<") && target.endsWith(">");
  const bare = angle ? target.slice(1, -1) : target;
  if (SCHEME.test(bare)) return target;
  const wrap = (result) => (angle ? `<${result}>` : result);
  const hash = bare.indexOf("#");
  const path = hash < 0 ? bare : bare.slice(0, hash);
  const fragment = hash < 0 ? "" : bare.slice(hash + 1);
  if (path === "") {
    if (section === null) return target;
    const anchor = section.anchors.get(fragment);
    if (anchor !== undefined) return wrap(`#${anchor}`);
    // An explicit <a id> of the report stays in its section as it was.
    if (section.report.markdown.includes(`<a id="${fragment}"></a>`)) return target;
    throw new Error(`${section.report.auditId}: no heading for #${fragment}.`);
  }
  const resolved = posix.normalize(posix.join(posix.dirname(before), path));
  const former = FORMER_FILE.exec(resolved);
  const place = former === null ? null : placeOf(reports, former[1], former[2]);
  const moved = place === null ? movedPath(resolved, reports) : place.file;
  // A target the link still reaches as written keeps its text.
  if (place === null && posix.normalize(posix.join(posix.dirname(after), path)) === moved)
    return target;
  const anchor = place === null ? fragment : fragmentOf(place, fragment, sections, target);
  const relative = moved === after ? "" : posix.relative(posix.dirname(after), moved);
  const slash = path.endsWith("/") && relative !== "" ? "/" : "";
  return wrap(`${relative}${slash}${anchor ? `#${anchor}` : ""}`);
}

/**
 * Relinks the sections of a version's Markdown in place and gives each section its line edits:
 * `line` counts from the report's first line, as formerMarkdown undoes them.
 */
export function relinkSections(lines, sections, reports, document) {
  // Each report's own heading anchors and where they went in the version's Markdown.
  const anchors = headingAnchors(lines);
  for (const section of sections) {
    const own = headingAnchors(section.original);
    section.anchors = new Map([[own.get(0), anchorOf(section.report.auditId)]]);
    for (const [index, anchor] of own)
      if (index > 0) section.anchors.set(anchor, anchors.get(section.start + 4 + index));
  }
  const mask = fenceMask(lines);
  for (const section of sections) {
    section.edits = [];
    const before = `${AUDITS}/${section.report.stem}.md`;
    section.original.forEach((original, index) => {
      const at = section.start + 4 + index;
      if (mask[at]) return;
      const context = { before, after: document, reports, sections, section };
      const line = relink(lines[at], (target) => newTarget(target, context));
      if (line === lines[at]) return;
      section.edits.push({ line: index, before: original, after: line });
      lines[at] = line;
    });
  }
}

/** A Markdown document's text with its links relinked; code blocks and code spans stay. */
export function relinkDocument(text, context) {
  const lines = text.split("\n");
  const mask = fenceMask(lines);
  return lines
    .map((line, index) =>
      mask[index] ? line : relink(line, (target) => newTarget(target, context)),
    )
    .join("\n");
}
