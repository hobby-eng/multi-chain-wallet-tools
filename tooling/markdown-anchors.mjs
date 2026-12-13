// The headings of a Markdown document and the anchors GitHub gives them, and the checks of the
// links inside one document. GitHub turns a heading into an anchor by lower-casing its text,
// removing punctuation and symbols, and turning each space into a hyphen; a heading whose anchor is
// taken already gets "-1", "-2" and so on. Plain Markdown previewers (VS Code, markdown-it with a
// GitHub slugger) do the same, so a link to a heading anchor works in both. A raw `<a id>` works on
// GitHub too, but not in every previewer.

/** The anchor GitHub gives a heading whose rendered text is `text`, before any "-1" suffix. */
export function githubSlug(text) {
  return text
    .replaceAll(/<[^>]*>/gu, "")
    .replaceAll(/!?\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replaceAll(/[`*]/gu, "")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replaceAll(" ", "-");
}

/** The lines of `markdown` with whether each one sits inside a fenced code block. */
function linesOutsideFences(markdown) {
  let fence;
  return markdown.split("\n").map((line, index) => {
    const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/u)?.[1];
    const inside = fence !== undefined;
    if (marker !== undefined && fence === undefined) fence = marker[0];
    else if (marker !== undefined && marker[0] === fence) fence = undefined;
    return { line, number: index + 1, code: inside || marker !== undefined };
  });
}

/**
 * The ATX headings of `markdown` (`#` to `######`) outside code blocks, in order, each with its
 * level, text, line number and the anchor GitHub gives it, suffix included.
 */
export function markdownHeadings(markdown) {
  // GitHub's slugger: a taken anchor gets the next number of its first form.
  const occurrences = new Map();
  const headings = [];
  for (const { line, number, code } of linesOutsideFences(markdown)) {
    const match = code ? null : line.match(/^(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/u);
    if (match === null) continue;
    const base = githubSlug(match[2]);
    let slug = base;
    while (occurrences.has(slug)) {
      occurrences.set(base, occurrences.get(base) + 1);
      slug = `${base}-${occurrences.get(base)}`;
    }
    occurrences.set(slug, 0);
    headings.push(Object.freeze({ level: match[1].length, text: match[2], line: number, slug }));
  }
  return headings;
}

/** The internal links `[text](#target)` of `markdown` outside code, with their line numbers. */
export function internalLinks(markdown) {
  const links = [];
  for (const { line, number, code } of linesOutsideFences(markdown)) {
    if (code) continue;
    const prose = line.replaceAll(/`[^`]*`/gu, "");
    for (const [, target] of prose.matchAll(/\]\(#([^)\s]*)\)/gu))
      links.push({ target, line: number });
  }
  return links;
}

/**
 * What is wrong with the internal links of `markdown`: one line for each link whose target is
 * neither the anchor of one of its headings nor one of `ids` (the `<a id>` anchors that may be
 * linked), and one for each heading whose anchor another heading already has, since GitHub then
 * numbers it and a link to it breaks when the order changes.
 */
export function internalLinkProblems(markdown, ids = []) {
  const headings = markdownHeadings(markdown);
  const targets = new Set([...headings.map(({ slug }) => slug), ...ids]);
  const problems = [];
  const first = new Map();
  for (const { text, line, slug } of headings) {
    const base = githubSlug(text);
    if (first.has(base))
      problems.push(
        `Line ${line}: the heading "${text}" has the anchor #${base} of line ${first.get(base)}.`,
      );
    else first.set(base, line);
    if (slug === "") problems.push(`Line ${line}: the heading "${text}" has an empty anchor.`);
  }
  for (const { target, line } of internalLinks(markdown))
    if (!targets.has(target))
      problems.push(`Line ${line}: the link to #${target} leads to no heading or listed anchor.`);
  return problems;
}
