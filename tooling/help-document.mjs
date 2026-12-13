// docs/HELP.md and the tags that name its sections. The long help lives only in the document; the
// code names a section with a short tag:
// - data-help="<anchor>" on a help mark (a "?" or "More details" popover), whose "More" link the
//   build adds (help-links.mjs);
// - data-doc="<anchor>" on a field, control, result or column without a help mark;
// - a one-line `@help <anchor>` in the doc comment of a module that implements a concept, a
//   standard or a format with no control of its own;
// - every feature and coin of TOOL_MANIFESTS: `feature-<id>` and `coin-<id>`, and for each Deriver
//   feature but `derive` its method in "Backup and recovery methods", `method-<id>`.
// Every tag needs a written section, and every section a tag. A chapter heading (`##`) is the
// document's structure and needs no tag of its own.

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { TOOL_MANIFESTS } from "./tool-manifests.mjs";

/** The help document, relative to the repository root. */
export const HELP_DOCUMENT_PATH = "docs/HELP.md";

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
 * The sections of the help document, in order: each runs from its anchor line to the next one,
 * and its heading is the first line after the anchor.
 */
export function helpSections(markdown) {
  const sections = [];
  let current;
  for (const line of markdown.split("\n")) {
    const anchor = line.match(ANY_ANCHOR_LINE);
    if (anchor !== null) {
      current = { anchor: anchor[1], heading: undefined, level: 0, body: [] };
      sections.push(current);
    } else if (current !== undefined && current.heading === undefined && line.trim() !== "") {
      const heading = line.match(/^(#{1,6}) (.+)$/u);
      current.heading = heading?.[2] ?? "";
      current.level = heading?.[1].length ?? 0;
      if (heading === null) current.body.push(line);
    } else if (current !== undefined) current.body.push(line);
  }
  return sections.map(({ anchor, heading, level, body }) => {
    const text = body.join("\n").trim();
    return Object.freeze({ anchor, heading, level, text, words: countWords(text) });
  });
}

/** The anchors of the help document, in order. */
export function helpAnchors(markdown) {
  return helpSections(markdown).map(({ anchor }) => anchor);
}

/** The tags of TOOL_MANIFESTS: each feature and coin, and the method of each Deriver feature. */
export function manifestTags() {
  const tags = [];
  for (const [tool, { coins, features }] of Object.entries(TOOL_MANIFESTS)) {
    for (const feature of features) {
      tags.push({ anchor: `feature-${feature}`, kind: "feature", source: tool });
      if (tool === "key-derivation" && feature !== "derive")
        tags.push({ anchor: `method-${feature}`, kind: "feature", source: tool });
    }
    for (const coin of coins) tags.push({ anchor: `coin-${coin}`, kind: "coin", source: tool });
  }
  return tags;
}

/**
 * The tags of a source file: data-help and data-doc in markup (a page template, a partial, or the
 * markup a build script writes), the anchor that a build script's help mark takes as its first
 * argument (`optionHelp("<anchor>", …)`, `moreDetailsHelp` and `noteWithHelp`, help-markup.mjs), the data-help and data-doc that
 * page code sets (`dataset.doc = "<anchor>"`), and the `@help <anchor>` of a doc comment.
 */
export function tagsInSource(text, source) {
  const patterns = [
    [new RegExp(`\\bdata-(help|doc)="(${ANCHOR})"`, "gu"), (kind) => `data-${kind}`],
    [
      new RegExp(`\\b(?:optionHelp|moreDetailsHelp|noteWithHelp)\\(\\s*"()(${ANCHOR})"`, "gu"),
      () => "data-help",
    ],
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
  const problems = [];
  const sections = helpSections(markdown);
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
  for (const [, anchor] of markdown.matchAll(/\]\(#([^)\s]+)\)/gu))
    if (!byAnchor.has(anchor)) problems.push(`A link leads to #${anchor}, which no section has.`);
  const table = byAnchor.get(CURVE_TABLE)?.text ?? "";
  for (const coin of allCoins())
    if (!table.includes(`(#coin-${coin})`))
      problems.push(`The table #${CURVE_TABLE} has no row linking #coin-${coin}.`);
  return [...new Set(problems)];
}

/**
 * The help document with a stub section for every tag that has none: an anchor, a heading and the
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
  const { missing, markdown } = withStubs(readFileSync(path, "utf8"), readHelpTags(root));
  if (missing.length > 0) writeFileSync(path, markdown);
  return missing;
}
