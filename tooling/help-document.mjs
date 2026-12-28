// The shared and per-tool field references own the help text. The
// code names a section with a short tag:
// - data-help="<anchor>" on a help mark (a "?" or "What is this?" popover), whose "More" link the
//   build adds (help-links.mjs);
// - data-doc="<anchor>" on a field, control, result or column without a help mark;
// - a one-line `@help <anchor>` in the doc comment of a module that implements a concept, a
//   standard or a format with no control of its own;
// - every feature and coin of TOOL_MANIFESTS: `feature-<id>` and `coin-<id>`.
// Every tag needs a written section, and every section a tag. A section is an anchor line
// `<a id="…"></a>` before its heading; several anchor lines in a row name the same section, so that
// two tags can share one text. A chapter heading (`##`) is the document's structure and needs no tag
// of its own. Links inside the document lead to the anchors GitHub gives the headings
// (markdown-anchors.mjs), which every Markdown previewer understands; the anchor lines are for the
// tools' "More" links.

import { replaceFile } from "./replace-file.mjs";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { githubSlug, internalLinkProblems, markdownHeadings } from "./markdown-anchors.mjs";
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";

/** The shared reference, relative to the repository root. */
export const HELP_DOCUMENT_PATH = "docs/HELP.md";

/** The folder readers use for a tool's guides and field reference. */
export function toolDocs(id) {
  return "docs/" + (id === "key-derivation" ? "derivation-tool" : id);
}

/** The shared reference and the field reference of each application. */
export const HELP_PATHS = Object.freeze([
  HELP_DOCUMENT_PATH,
  ...Object.keys(TOOL_MANIFESTS).map((id) => toolDocs(id) + "/HELP.md"),
]);

/** Load each reference with its repository path for release links and validation. */
export function readHelpDocuments(root) {
  return HELP_PATHS.map((path) => ({ path, markdown: readFileSync(resolve(root, path), "utf8") }));
}

/** An anchor: lower-case words of letters and digits, joined by single hyphens. */
const ANCHOR = "[a-z0-9]+(?:-[a-z0-9]+)*";
const ANY_ANCHOR_LINE = /^<a id="([^"]*)"><\/a>$/u;

/**
 * The fewest words a written section has, by the kind of its tags. A help mark, a feature, a
 * method, a coin and a concept explain how something works and what it risks, which takes at
 * least a paragraph; a plain field or column (data-doc) says what it holds in two sentences.
 */
export const MINIMUM_WORDS = Object.freeze({ explained: 60, field: 25 });

/** The anchors of a tool's fields, controls and results, which name their tool first. */
const TOOL_FIELD = /^(?:deriver|scanner|viewer|inspector)-/u;

/**
 * Whether a section explains a plain field: one of a tool's fields that no help mark links to,
 * tagged in the markup (data-doc) or, for a field the page code makes, in that code (`@help`).
 */
function isPlainField(anchor, kinds = new Set()) {
  return TOOL_FIELD.test(anchor) && !kinds.has("data-help");
}

/** Markers of a section that is not written yet. */
const STUB = "<!-- help-stub -->";
const UNFINISHED = /<!-- help-stub -->|\b(?:TODO|TBD|FIXME)\b/u;

/** The words of a Markdown text, with link targets and markup left out. */
function countWords(markdown) {
  const text = markdown.replaceAll(/\]\([^)]*\)/gu, "]").replaceAll(/<[^>]+>/gu, " ");
  return text.match(/[\p{L}\p{N}][\p{L}\p{N}'’._-]*/gu)?.length ?? 0;
}

/**
 * The sections of the help document, in order, one entry for each anchor. A section starts with
 * one or more anchor lines in a row; its heading is the first line after them, and it runs to the
 * next anchor line or to the next heading of its own level or a higher one, so that a chapter
 * without an anchor ends the section before it. Anchors in a row share the heading and the text.
 */
export function helpSections(markdown) {
  const sections = [];
  let current;
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (/^\s{0,3}(?:```|~~~)/u.test(line)) fenced = !fenced;
    const anchor = fenced ? null : line.match(ANY_ANCHOR_LINE);
    const heading = fenced ? null : line.match(/^(#{1,6}) (.+)$/u);
    if (anchor !== null) {
      if (current === undefined || current.heading !== undefined) {
        /** @type {string[]} */
        const anchors = [];
        sections.push((current = { anchors, heading: undefined, level: 0, body: [] }));
      }
      current.anchors.push(anchor[1]);
    } else if (current !== undefined && current.heading === undefined && line.trim() !== "") {
      current.heading = heading?.[2] ?? "";
      current.level = heading?.[1].length ?? 0;
      if (heading === null) current.body.push(line);
    } else if (heading !== null && current !== undefined && heading[1].length <= current.level)
      current = undefined;
    else if (current !== undefined) current.body.push(line);
  }
  return sections.flatMap(({ anchors, heading, level, body }) => {
    const text = body.join("\n").trim();
    const words = countWords(text);
    return anchors.map((anchor) => Object.freeze({ anchor, heading, level, text, words }));
  });
}

/** The anchors of the help document, in order. */
export function helpAnchors(markdown) {
  return helpSections(markdown).map(({ anchor }) => anchor);
}

/** The tags of TOOL_MANIFESTS: each feature and each coin. */
export function manifestTags() {
  const tags = [];
  for (const [tool, { coins, features }] of Object.entries(TOOL_MANIFESTS)) {
    for (const feature of features)
      tags.push({ anchor: `feature-${feature}`, kind: "feature", source: tool });
    for (const coin of coins) tags.push({ anchor: `coin-${coin}`, kind: "coin", source: tool });
  }
  return tags;
}

/**
 * The tags of a source file: data-help and data-doc in markup (a page template, a partial, or the
 * markup a build script writes), the anchor that a build script's help mark takes as its first
 * argument (`optionHelp("<anchor>", …)`, help-markup.mjs), the data-help and data-doc that
 * page code sets (`dataset.doc = "<anchor>"`), and the `@help <anchor>` of a doc comment.
 */
export function tagsInSource(text, source) {
  const patterns = [
    [new RegExp(`\\bdata-(help|doc)="(${ANCHOR})"`, "gu"), (kind) => `data-${kind}`],
    [new RegExp(`\\boptionHelp\\(\\s*"()(${ANCHOR})"`, "gu"), () => "data-help"],
    [new RegExp(`\\bdataset\\.(help|doc) = "(${ANCHOR})"`, "gu"), (kind) => `data-${kind}`],
    [new RegExp(`@help()\\s+(${ANCHOR})\\b`, "gu"), () => "@help"],
  ];
  return patterns.flatMap(([pattern, kindOf]) =>
    [...text.matchAll(pattern)].map(([, kind, anchor]) => ({ anchor, kind: kindOf(kind), source })),
  );
}

/** The files that may carry tags: page templates, page code, packages and build scripts. */
function sourceFiles(root) {
  const files = [];
  for (const base of ["apps", "packages", "tooling"]) {
    for (const entry of readdirSync(resolve(root, base), { recursive: true })) {
      const path = join(base, entry);
      if (
        /\.(?:ts|mjs|html)$/u.test(path) &&
        !/\.test\.|[/\\](?:tests|node_modules|generated|dist|launcher)[/\\]/u.test(path)
      )
        files.push(path);
    }
  }
  return files;
}

/** Every tag of the repository: its sources and TOOL_MANIFESTS. */
export function readHelpTags(root) {
  const tags = manifestTags();
  const self = relative(root, fileURLToPath(import.meta.url));
  for (const path of sourceFiles(root))
    if (path !== self) tags.push(...tagsInSource(readFileSync(resolve(root, path), "utf8"), path));
  return tags;
}

/** The coin ids of every tool, which the curve table must cover. */
function allCoins() {
  return [...new Set(Object.values(TOOL_MANIFESTS).flatMap(({ coins }) => coins))];
}

/** The section that maps every coin to its curve, signature, key tree and address format. */
const CURVE_TABLE = "concept-curve-table";

/** What is wrong with `markdown` against `tags`: one line for each problem, none when it holds. */
export function helpDocumentProblems(markdown, tags) {
  const documents = Array.isArray(markdown) ? markdown : [markdown];
  const problems = [];
  const sections = documents.flatMap(helpSections);
  const byAnchor = new Map();
  for (const section of sections) {
    if (!new RegExp(`^${ANCHOR}$`, "u").test(section.anchor))
      problems.push(`Anchor "${section.anchor}" is not lower-case words joined by hyphens.`);
    if (byAnchor.has(section.anchor)) problems.push(`Anchor #${section.anchor} appears twice.`);
    byAnchor.set(section.anchor, section);
  }
  const kinds = new Map();
  for (const { anchor, kind, source } of tags) {
    if (!byAnchor.has(anchor)) problems.push(`Tag ${kind} #${anchor} (${source}) has no section.`);
    kinds.set(anchor, new Set([...(kinds.get(anchor) ?? []), kind]));
  }
  for (const section of sections) {
    const tagKinds = kinds.get(section.anchor);
    if (tagKinds === undefined && section.level > 2)
      problems.push(`Section #${section.anchor} has no tag in the code.`);
    if (UNFINISHED.test(section.text))
      problems.push(`Section #${section.anchor} is not written yet (stub, TODO, TBD or FIXME).`);
    const minimum = isPlainField(section.anchor, tagKinds)
      ? MINIMUM_WORDS.field
      : MINIMUM_WORDS.explained;
    if (section.words < minimum)
      problems.push(
        `Section #${section.anchor} has ${section.words} words, fewer than ${minimum}.`,
      );
  }
  for (const text of documents) problems.push(...anchorProblems(text, helpSections(text)));
  const table = byAnchor.get(CURVE_TABLE)?.text ?? "";
  for (const coin of allCoins()) {
    const heading = byAnchor.get(`coin-${coin}`)?.heading;
    const targets = [`coin-${coin}`, ...(heading === undefined ? [] : [githubSlug(heading)])];
    if (!targets.some((target) => table.includes(`(#${target})`)))
      problems.push(`The table #${CURVE_TABLE} has no row linking the section of #coin-${coin}.`);
  }
  return [...new Set(problems)];
}

/**
 * The problems of the document's anchors and links: a link that leads to no heading and no
 * section anchor, a heading whose GitHub anchor another heading has, and an anchor line that names
 * another heading's GitHub anchor, which GitHub would then hold twice.
 */
function anchorProblems(markdown, sections) {
  const problems = internalLinkProblems(
    markdown,
    sections.map(({ anchor }) => anchor),
  );
  const headingOf = new Map(markdownHeadings(markdown).map(({ slug, text }) => [slug, text]));
  for (const { anchor, heading } of sections)
    if (headingOf.has(anchor) && headingOf.get(anchor) !== heading)
      problems.push(`Anchor #${anchor} is also the GitHub anchor of "${headingOf.get(anchor)}".`);
  return problems;
}

/**
 * The shared reference with a stub section for every tag that has none: an anchor, a heading and the
 * stub marker, which the check refuses until the section is written and moved to its place.
 */
export function withStubs(markdown, tags) {
  const anchors = new Set(helpAnchors(markdown));
  const missing = [...new Set(tags.map(({ anchor }) => anchor))].filter((a) => !anchors.has(a));
  const stubs = missing.map((anchor) => `<a id="${anchor}"></a>\n\n#### ${anchor}\n\n${STUB}\n`);
  return {
    missing,
    markdown: stubs.length === 0 ? markdown : `${markdown.trimEnd()}\n\n${stubs.join("\n")}`,
  };
}

/** Appends the stubs of `root`'s missing sections to its help document; returns their anchors. */
export function appendHelpStubs(root) {
  const path = resolve(root, HELP_DOCUMENT_PATH);
  const written = new Set(readHelpDocuments(root).flatMap((doc) => helpAnchors(doc.markdown)));
  const { missing, markdown } = withStubs(
    readFileSync(path, "utf8"),
    readHelpTags(root).filter(({ anchor }) => !written.has(anchor)),
  );
  if (missing.length > 0) replaceFile(path, markdown);
  return missing;
}
