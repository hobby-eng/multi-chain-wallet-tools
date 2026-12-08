/**
 * The rules of the version records, in one place: where a collected report stands in its version's
 * Markdown and JSON, how the bytes of its former files AUD-NNN-<date>.md and .json come back, and
 * how an edit of a file is recorded and undone. The collection applies them; anything that needs a
 * former file, such as retained_evidence.py for the historical validators, gets it through
 * `collect.mjs recover`, which uses them.
 */
import { createHash } from "node:crypto";

export const AUDITS = "docs/audits";
/** The folder of the versions' JSON twins, docs/audits/json/<version>.json. */
export const JSON_FOLDER = `${AUDITS}/json`;
/** The folder of the harnesses, docs/audits/harnesses/<version>/AUD-NNN/. */
export const HARNESS_FOLDER = `${AUDITS}/harnesses`;
/** The indentation a round's lines take in its version's JSON. */
export const INDENT = "    ";
/** The line that opens a collected report's section: its anchor. */
export const SECTION = /^<a id="aud-(\d{3,})"><\/a>$/u;
export const SCHEME = /^[a-z][a-z0-9+.-]*:/iu;
const FENCE = /^ {0,3}(`{3,}|~{3,})/u;
const HEADING = /^( {0,3})(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/u;
const LINK = /(\]\()(<[^>]*>|[^)\s]+)((?:\s+"[^"]*")?\))/gu;
const REFERENCE = /^( {0,3}\[[^\]]+\]:[ \t]*)(\S+)(.*)$/u;

export const sha256 = (data) => createHash("sha256").update(data).digest("hex");
export const anchorOf = (auditId) => auditId.toLowerCase();

/** Whether records may bind the file by hash: everything under docs/audits but the index. */
export const bindable = (path) => path.startsWith(`${AUDITS}/`) && path !== `${AUDITS}/README.md`;

/** For each line, whether it belongs to a fenced code block. */
export function fenceMask(lines) {
  const mask = [];
  let fence = null;
  for (const line of lines) {
    const match = FENCE.exec(line);
    if (fence !== null) {
      mask.push(true);
      const closing = match !== null && match[1][0] === fence[0] && match[1].length >= fence.length;
      if (closing && line.trim().replaceAll(fence[0], "") === "") fence = null;
    } else {
      mask.push(match !== null);
      if (match !== null) fence = match[1];
    }
  }
  return mask;
}

/** The level of an ATX heading line, or 0; the caller leaves out lines of code blocks. */
export const headingLevel = (line) => HEADING.exec(line)?.[2].length ?? 0;
export const deeper = (line) => line.replace(/^( {0,3})#/u, "$1##");
const shallower = (line) => line.replace(/^( {0,3})##/u, "$1#");

/** The text GitHub makes a heading's anchor from: inline markup removed. */
function headingText(text) {
  return text
    .replace(/[ \t]+#+$/u, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/\[([^\]]*)\]\[[^\]]*\]/gu, "$1")
    .replace(/<[^>]+>/gu, "")
    .replaceAll("`", "")
    .replace(/(\*\*|__)(.+?)\1/gu, "$2")
    .replace(/(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])/gu, "$1")
    .replace(/(?<!\w)_(?!\s)(.+?)(?<!\s)_(?!\w)/gu, "$1")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .trim();
}

/** GitHub's heading anchors of a document: line index to anchor, repeats numbered -1, -2. */
export function headingAnchors(lines) {
  const mask = fenceMask(lines);
  const seen = new Map();
  const anchors = new Map();
  lines.forEach((line, index) => {
    const match = mask[index] ? null : HEADING.exec(line);
    if (match === null) return;
    const base = headingText(match[3] ?? "")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
      .replaceAll(" ", "-");
    let anchor = base;
    while (seen.has(anchor)) {
      seen.set(base, seen.get(base) + 1);
      anchor = `${base}-${seen.get(base)}`;
    }
    seen.set(anchor, 0);
    anchors.set(index, anchor);
  });
  return anchors;
}

/** The line with each link target outside inline code replaced by map(target). */
export function relink(line, map) {
  const reference = REFERENCE.exec(line);
  if (reference !== null) return reference[1] + map(reference[2]) + reference[3];
  const links = (text) =>
    text.replace(LINK, (_, open, target, close) => open + map(target) + close);
  let result = "";
  let position = 0;
  for (const code of line.matchAll(/(`+)(.+?)\1/gu)) {
    result += links(line.slice(position, code.index)) + code[0];
    position = code.index + code[0].length;
  }
  return result + links(line.slice(position));
}

/** The relative link targets of a Markdown text outside code, each with its line index. */
export function linkTargets(text) {
  const lines = text.split("\n");
  const mask = fenceMask(lines);
  const targets = [];
  lines.forEach((line, index) => {
    if (!mask[index]) relink(line, (target) => (targets.push({ index, target }), target));
  });
  return targets.filter(({ target }) => !SCHEME.test(target.replace(/^<|>$/gu, "")));
}

/** The line range of a collected section, without the blank lines that end it. */
function sectionRange(lines, auditId) {
  const start = lines.indexOf(`<a id="${anchorOf(auditId)}"></a>`);
  if (start < 0) throw new Error(`No section ${auditId}.`);
  let end = lines.findIndex((line, index) => index > start && SECTION.test(line));
  if (end < 0) end = lines.length;
  while (end > start && lines[end - 1] === "") end -= 1;
  return [start, end];
}

/**
 * A former report's Markdown from its section: the bold title back to its heading, the headings
 * one level up again and the recorded line edits undone. `section` is the section as it stands.
 */
export function formerMarkdown(versionText, moved) {
  const lines = versionText.split("\n");
  const [start, end] = sectionRange(lines, moved.auditId);
  // The anchor, a blank line, the section's heading and a blank line come before the report.
  const body = lines.slice(start + 4, end);
  const title = /^\*\*(.+)\*\*$/u.exec(body[0] ?? "");
  if (title === null) throw new Error(`${moved.auditId}: the section has no title line.`);
  const edited = new Map(moved.markdown.edits.map((edit) => [edit.line, edit]));
  const mask = fenceMask(body);
  const former = body.map((line, index) => {
    if (index === 0) return `# ${title[1]}`;
    const edit = edited.get(index);
    if (edit === undefined) return !mask[index] && headingLevel(line) > 1 ? shallower(line) : line;
    if (line !== edit.after) throw new Error(`${moved.auditId}: line ${index} changed again.`);
    return edit.before;
  });
  return {
    text: `${former.join("\n")}\n`,
    section: `${lines.slice(start, end).join("\n")}\n`,
  };
}

/** The line ranges of the rounds of a version's JSON. */
function roundRanges(lines) {
  const start = lines.indexOf('  "rounds": [');
  if (start < 0) throw new Error('A version JSON without "rounds".');
  const ranges = [];
  for (let index = start + 1; lines[index] === `${INDENT}{`;) {
    const end = lines.findIndex((line, k) => k > index && /^ {4}\},?$/u.test(line));
    ranges.push([index, end + 1]);
    index = end + 1;
  }
  return ranges;
}

/** A former report's JSON from its round: the indentation and the separating comma removed. */
export function formerJson(versionText, moved) {
  const lines = versionText.split("\n");
  const index = Number(/#\/rounds\/(\d+)$/u.exec(moved.json.to)[1]);
  const range = roundRanges(lines)[index];
  if (range === undefined) throw new Error(`${moved.auditId}: no round ${index}.`);
  const round = lines.slice(...range);
  round[round.length - 1] = round.at(-1).replace(/,$/u, "");
  if (round.some((line) => !line.startsWith(INDENT)))
    throw new Error(`${moved.auditId}: a line of its round lost its indentation.`);
  return {
    text: `${round.map((line) => line.slice(INDENT.length)).join("\n")}\n`,
    section: `${round.join("\n")}\n`,
  };
}

/** The bytes of a file before a stage, from its bytes after it and the stage's line edits. */
export function undo(text, edits) {
  const lines = text.split("\n");
  for (const edit of [...edits].sort((a, b) => b.line - a.line)) {
    const after = edit.after.split("\n");
    if (lines.slice(edit.line, edit.line + after.length).join("\n") !== edit.after)
      throw new Error(`the edit at line ${edit.line + 1} is not where it was made.`);
    lines.splice(edit.line, after.length, ...edit.before.split("\n"));
  }
  return lines.join("\n");
}

/** The most line pairs the diff compares; beyond it the changed middle is one block. */
const DIFF_CELLS = 16_000_000;

/** The changed blocks [i1, i2, j1, j2] between two line lists, by their longest common lines. */
function changedBlocks(a, b) {
  if (a.length * b.length > DIFF_CELLS) return [[0, a.length, 0, b.length]];
  const width = b.length + 1;
  const common = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i -= 1)
    for (let j = b.length - 1; j >= 0; j -= 1)
      common[i * width + j] =
        a[i] === b[j]
          ? common[(i + 1) * width + j + 1] + 1
          : Math.max(common[(i + 1) * width + j], common[i * width + j + 1]);
  const blocks = [];
  let [i, j, i1, j1] = [0, 0, 0, 0];
  const close = () => {
    if (i > i1 || j > j1) blocks.push([i1, i, j1, j]);
  };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      close();
      [i, j] = [i + 1, j + 1];
      [i1, j1] = [i, j];
    } else if (
      j < b.length &&
      (i === a.length || common[i * width + j + 1] >= common[(i + 1) * width + j])
    ) {
      j += 1;
    } else {
      i += 1;
    }
  }
  close();
  return blocks;
}

/**
 * Line edits from one text to another, one per changed block: `line` is where the block starts in
 * the later text. A block that only adds or only removes lines takes in the unchanged line before
 * it (after it at the start), so that `undo` always has lines on both sides to exchange.
 */
export function lineEdits(before, after) {
  const old = before.split("\n");
  const now = after.split("\n");
  const blocks = [];
  for (let [i1, i2, j1, j2] of changedBlocks(old, now)) {
    if (i1 === i2 || j1 === j2) {
      if (i1 > 0) [i1, j1] = [i1 - 1, j1 - 1];
      else [i2, j2] = [i2 + 1, j2 + 1];
    }
    const last = blocks.at(-1);
    if (last !== undefined && i1 <= last[1])
      last.splice(1, 3, Math.max(last[1], i2), last[2], Math.max(last[3], j2));
    else blocks.push([i1, i2, j1, j2]);
  }
  return blocks.map(([i1, i2, j1, j2]) => ({
    line: j1,
    before: old.slice(i1, i2).join("\n"),
    after: now.slice(j1, j2).join("\n"),
  }));
}
