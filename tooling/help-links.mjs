// The links from a page's help to listed sections of a document. Two documents are linked:
// - MHFE's README, as MHFE's browser package lists its sections for a page (docs/BROWSER-PACKAGE.md
//   of hobby-eng/mhfe, "Help links"): the template writes href="__MHFE_README__#<section>";
// - this repository's docs/HELP.md, pinned to the release tag of the build: every help mark
//   (a "?" or "More details" popover) carries data-help="<anchor>", and the build ends its
//   popover with a "More" link, href="__HELP__#<anchor>".
// The build fills in each document's address and refuses a section that the document does not
// list; the artifact checks admit exactly these links, each opened apart, and no other address.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { HELP_DOCUMENT_PATH, helpSections } from "./help-document.mjs";
import { readReleaseMetadata, releaseSourceUrl } from "./project-metadata.mjs";
import { HELP_CLASSES } from "../packages/shared-ui/src/help-popovers.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** What a help link must carry besides its address: it opens apart and sends no referrer. */
export const OPENED_APART = 'target="_blank" rel="noopener noreferrer"';

const escape = (text) => text.replaceAll(/[.*+?^${}()|[\]\\/]/gu, "\\$&");

/** The opening tag of a help mark's <details>, by the classes the page's popover code opens. */
const HELP_MARK = new RegExp(
  `<details\\b[^>]*\\bclass="[^"]*\\b(?:${HELP_CLASSES.map((name) => name.slice(1)).join("|")})\\b[^"]*"[^>]*>`,
  "gu",
);

/** A document whose sections a page's help links to. */
export class LinkedDocument {
  #url;
  #marker;
  #sections;
  #name;

  /** `sections` is the list a link may name; `name` names the document in errors. */
  constructor({ url, marker, sections, name }) {
    this.#url = url;
    this.#marker = marker;
    this.#sections = Object.freeze([...sections]);
    this.#name = name;
  }

  get url() {
    return this.#url;
  }

  get sections() {
    return this.#sections;
  }

  /** A link to `section` as a template or a build script writes it, before the build fills it in. */
  link(section, text) {
    this.#refuseSection(section, "A help link");
    return `<a href="${this.#marker}#${section}" ${OPENED_APART}>${text}</a>`;
  }

  /** Fills in the address of every link of `template`; refuses an unlisted section or a stray marker. */
  apply(template, context) {
    const pattern = new RegExp(`<a\\s+href="${escape(this.#marker)}#([^"]*)"([^>]*)>`, "gu");
    const rendered = template.replaceAll(pattern, (link, section, rest) => {
      this.#refuseLink(section, rest, context);
      return link.replace(this.#marker, this.#url);
    });
    if (rendered.includes(this.#marker))
      throw new Error(`${context}: ${this.#marker} stands outside a link to a section.`);
    return rendered;
  }

  /**
   * The sections that the links of a built page lead to, in their order, and the page with each
   * of those links replaced by `replacement`, so that a scan for other addresses passes over them.
   * Refuses a link to an unlisted section or one that is not opened apart.
   */
  scan(html, replacement, context) {
    const pattern = new RegExp(`<a\\s+href="${escape(this.#url)}#([^"]*)"([^>]*)>`, "gu");
    const sections = [];
    const scanned = html.replaceAll(pattern, (link, section, rest) => {
      this.#refuseLink(section, rest, context);
      sections.push(section);
      return link.replace(`${this.#url}#${section}`, replacement);
    });
    return { sections, scanned };
  }

  #refuseSection(section, context) {
    if (!this.#sections.includes(section))
      throw new Error(`${context}: no section #${section} of ${this.#name} is listed for a link.`);
  }

  #refuseLink(section, rest, context) {
    this.#refuseSection(section, context);
    // A formatter may break the opening tag over lines.
    if (rest.trim().split(/\s+/u).join(" ") !== OPENED_APART)
      throw new Error(
        `${context}: the link to ${this.#name} #${section} must carry ${OPENED_APART}.`,
      );
  }
}

/** MHFE's README, which GitHub shows on its repository's front page. */
export const MHFE_README = new LinkedDocument({
  url: "https://github.com/hobby-eng/mhfe",
  marker: "__MHFE_README__",
  name: "MHFE's README",
  // The README sections a page links to, by the anchor GitHub gives each heading.
  sections: [
    "getting-started",
    "settings-pim-and-memory-level",
    "24-words-or-the-same-length",
    "mhfe-password",
    "a-check-word",
    "mhfe-encrypt",
    "mhfe-check",
    "mhfe-decrypt",
    "mhfe-rekey",
    "several-passwords-and-hidden-wallets",
    "mhfe-self-test",
    "mhfe-repair",
  ],
});

/**
 * The "More:" sentence of an MHFE help written by a build script, as the template writes it by
 * hand: a link to `section` of the README, named by its heading `title`.
 */
export function mhfeReadmeMore(section, title) {
  return `More: ${MHFE_README.link(section, `“${title}”`)} in the mhfe README.`;
}

/** The address of docs/HELP.md at the tag that releases `version` (releaseSourceUrl). */
export function helpDocumentUrl(version) {
  return releaseSourceUrl(version, HELP_DOCUMENT_PATH);
}

let helpDocument;
let helpHeadings;

/** The sections of docs/HELP.md of `root`. */
function helpSectionsOf(root) {
  return helpSections(readFileSync(resolve(root, HELP_DOCUMENT_PATH), "utf8"));
}

/** docs/HELP.md of this checkout, linked at the tag of the version in package.json. */
export function helpDocumentOf(root = ROOT) {
  if (root === ROOT && helpDocument !== undefined) return helpDocument;
  const { version } = readReleaseMetadata(root);
  const document = new LinkedDocument({
    url: helpDocumentUrl(version),
    marker: "__HELP__",
    name: HELP_DOCUMENT_PATH,
    sections: helpSectionsOf(root).map(({ anchor }) => anchor),
  });
  if (root === ROOT) helpDocument = document;
  return document;
}

/** The heading of the section `anchor` of this checkout's docs/HELP.md, escaped for markup. */
function helpHeading(anchor, context) {
  helpHeadings ??= new Map(
    helpSectionsOf(ROOT).map(({ anchor: name, heading }) => [name, heading ?? ""]),
  );
  const heading = helpHeadings.get(anchor);
  if (heading === undefined)
    throw new Error(
      `${context}: no section #${anchor} of ${HELP_DOCUMENT_PATH} is listed for a link.`,
    );
  return heading.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/**
 * The "More" link of a help mark. Every page has many, so each one's accessible name carries its
 * section's heading and says that it opens in a new tab; the hidden part is read, not shown.
 */
function helpMoreLink(anchor, context) {
  const hidden = ` about “${helpHeading(anchor, context)}” (opens in a new tab)`;
  return `<p class="help-more"><a href="__HELP__#${anchor}" ${OPENED_APART}>More<span class="visually-hidden">${hidden}</span></a></p>`;
}

/**
 * Ends the popover of every help mark of `template` with its "More" link to the section its
 * data-help names. Refuses a help mark without data-help, so that every "?" has a section.
 */
export function addHelpMoreLinks(template, context) {
  const marks = [...template.matchAll(HELP_MARK)];
  for (const [opening] of marks)
    if (!/\bdata-help="[a-z0-9-]+"/u.test(opening))
      throw new Error(`${context}: a help mark has no data-help naming its section: ${opening}`);
  // The popover is the mark's last element: its closing tag sits right before </details>. A mark
  // whose popover ends otherwise would take the next mark's end, which is refused.
  let added = 0;
  const rendered = template.replaceAll(
    /(<details\b[^>]*\bdata-help="([a-z0-9-]+)"[^>]*>([\s\S]*?))(<\/div>\s*<\/details>)/gu,
    (_, start, anchor, body, end) => {
      if (body.includes("<details"))
        throw new Error(`${context}: the popover of the help mark #${anchor} does not end it.`);
      added += 1;
      return `${start}${helpMoreLink(anchor, context)}${end}`;
    },
  );
  if (added !== marks.length)
    throw new Error(`${context}: ${marks.length} help marks, but ${added} "More" links added.`);
  return rendered;
}

/** Fills in every help link of a rendered template: the "More" links first, then both documents. */
export function applyHelpLinks(template, context) {
  const withMore = addHelpMoreLinks(template, context);
  return helpDocumentOf().apply(MHFE_README.apply(withMore, context), context);
}

/**
 * The help links of a built page, for its artifact check: every help mark carries data-help and
 * ends with its "More" link; every link to docs/HELP.md and to MHFE's README names a listed
 * section and opens apart; and no other link of the page leads to a web address, except the
 * reviewed `admitted` ones. Returns the sections linked and the page with those links replaced by
 * `replacement`, so that a scan for other addresses passes over them.
 */
export function scanHelpLinks(html, { replacement, context, admitted = [], root = ROOT }) {
  const help = helpDocumentOf(root);
  for (const match of html.matchAll(
    /<details\b[^>]*\bdata-help="([a-z0-9-]+)"[^>]*>[\s\S]*?<\/details>/gu,
  )) {
    if (!match[0].includes(`href="${help.url}#${match[1]}"`))
      throw new Error(`${context}: the help mark #${match[1]} has no "More" link to its section.`);
  }
  for (const [opening] of html.matchAll(HELP_MARK))
    if (!/\bdata-help="[a-z0-9-]+"/u.test(opening))
      throw new Error(`${context}: a help mark has no data-help naming its section.`);
  const helpScan = help.scan(html, replacement, context);
  const readmeScan = MHFE_README.scan(helpScan.scanned, replacement, context);
  const others = [...readmeScan.scanned.matchAll(/<a\b[^>]*\bhref="(https?:[^"]*)"/giu)]
    .map(([, url]) => url)
    .filter((url) => !admitted.includes(url));
  if (others.length > 0)
    throw new Error(`${context} links to unreviewed addresses: ${[...new Set(others)].join(", ")}`);
  return {
    helpSections: helpScan.sections,
    readmeSections: readmeScan.sections,
    scanned: readmeScan.scanned,
  };
}
