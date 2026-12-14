// The links from a page's help to listed sections of a document. Four documents are linked:
// - MHFE's README, as MHFE's browser package lists its sections for a page (docs/BROWSER-PACKAGE.md
//   of hobby-eng/mhfe, "Help links"): the template writes href="__MHFE_README__#<section>";
// - MHFE's docs/HOW-IT-WORKS.md, for the sections listed in MHFE_HOW_IT_WORKS;
// - MnemoCode's README, for the sections listed in MNEMOCODE_README;
// - this repository's docs/HELP.md, pinned to the release tag of the build.
// Every help mark (a "?" popover) carries data-help="<anchor>", its section of docs/HELP.md, and the
// build ends its popover with its one link, "More": to that section, or to the section of another
// document that data-help-more names ("mhfe:<section>" of MHFE's README, "mhfe-how:<section>" of
// its How it works, "mnemocode:<section>" of MnemoCode's README), where the mark explains part of
// MHFE or MnemoCode. A popover holds no other link. The build fills in each document's address and
// refuses a section that the document does not list; the artifact checks admit exactly these
// links, each opened apart, and no other address.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { HELP_DOCUMENT_PATH, helpSections } from "./help-document.mjs";
import { escapeHtml } from "./help-markup.mjs";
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
  #headings;
  #name;
  #where;

  /**
   * `sections` maps each section a link may name to its heading; `name` names the document in
   * errors, and `where`, if any, ends the accessible name of a "More" link to it, as " in …".
   */
  constructor({ url, marker, sections, name, where = "" }) {
    this.#url = url;
    this.#marker = marker;
    this.#headings = new Map(Object.entries(sections));
    this.#name = name;
    this.#where = where;
  }

  get url() {
    return this.#url;
  }

  get sections() {
    return Object.freeze([...this.#headings.keys()]);
  }

  /**
   * The "More" link of a help mark to `section`, as the build writes it before it fills in the
   * address. Every page has many, so each one's accessible name carries its section's heading and
   * says that it opens in a new tab; the hidden part is read, not shown.
   */
  moreLink(section, context) {
    this.#refuseSection(section, context);
    const heading = escapeHtml(this.#headings.get(section));
    const hidden = ` about “${heading}”${this.#where} (opens in a new tab)`;
    return `<p class="help-more"><a href="${this.#marker}#${section}" ${OPENED_APART}>More<span class="visually-hidden">${hidden}</span></a></p>`;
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
    if (!this.#headings.has(section))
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
  where: " in the MHFE README",
  // The README sections a page links to, by the anchor GitHub gives each heading, with the heading.
  sections: {
    "getting-started": "Getting started",
    "settings-pim-and-memory-level": "Settings: PIM and memory level",
    "24-words-or-the-same-length": "24 words or the same length",
    "mhfe-password": "mhfe password",
    "a-check-word": "A check word",
    "mhfe-encrypt": "mhfe encrypt",
    "mhfe-check": "mhfe check",
    "mhfe-decrypt": "mhfe decrypt",
    "mhfe-rekey": "mhfe rekey",
    "several-passwords-and-hidden-wallets": "Several passwords and hidden wallets",
    "mhfe-self-test": "mhfe self-test",
    "mhfe-repair": "mhfe repair",
  },
});

/** MHFE's description of how its checks work, which the help of the wallet check leads to. */
export const MHFE_HOW_IT_WORKS = new LinkedDocument({
  url: "https://github.com/hobby-eng/mhfe/blob/main/docs/HOW-IT-WORKS.md",
  marker: "__MHFE_HOW_IT_WORKS__",
  name: "MHFE's How it works",
  where: " in MHFE's How it works",
  // The sections of docs/HOW-IT-WORKS.md a page links to, by GitHub's anchor, with the heading.
  sections: { "the-optional-wallet-check": "The optional wallet check" },
});

/** MnemoCode's README, which GitHub shows on its repository's front page. */
export const MNEMOCODE_README = new LinkedDocument({
  url: "https://github.com/hobby-eng/mnemocode",
  marker: "__MNEMOCODE_README__",
  name: "MnemoCode's README",
  where: " in the MnemoCode README",
  // The README sections the MnemoCode panel links to, by GitHub's anchor, with the heading.
  sections: {
    "backup-formats": "Backup formats",
    "transformation-modes": "Transformation modes",
    "check-what-you-saved": "Check what you saved",
    "repair-words": "Repair words",
    "cards-and-qr-codes": "Cards and QR codes",
    "qr-codes-with-hidden-records": "QR codes with hidden records",
    "instructions-for-heirs": "Instructions for heirs",
    embroidery: "Embroidery",
    "2-re-encode": "2. Re-encode",
    "3-decode": "3. Decode",
    "4-split-into-shares": "4. Split into shares",
    "date-recovery-helper": "Date recovery helper",
    "candidate-lists-for-discovery": "Candidate lists for discovery",
    "7-preview-cards": "7. Preview cards",
    "8-word-lookup": "8. Word lookup",
    "0-self-test": "0. Self-test",
  },
});

/** The documents besides docs/HELP.md that data-help-more may name, by its part before the colon. */
const MORE_DOCUMENTS = {
  mhfe: MHFE_README,
  "mhfe-how": MHFE_HOW_IT_WORKS,
  mnemocode: MNEMOCODE_README,
};

/** The document and section that a help mark's data-help-more, `more`, names. */
function moreTarget(more, context) {
  const [name, section] = more.split(":");
  const document = Object.hasOwn(MORE_DOCUMENTS, name) ? MORE_DOCUMENTS[name] : undefined;
  if (document === undefined || section === undefined)
    throw new Error(`${context}: data-help-more="${more}" names no document's section.`);
  return { document, section };
}

/** The address of docs/HELP.md at the tag that releases `version` (releaseSourceUrl). */
export function helpDocumentUrl(version) {
  return releaseSourceUrl(version, HELP_DOCUMENT_PATH);
}

let helpDocument;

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
    sections: Object.fromEntries(
      helpSectionsOf(root).map(({ anchor, heading }) => [anchor, heading ?? ""]),
    ),
  });
  if (root === ROOT) helpDocument = document;
  return document;
}

/** A help mark: its opening tag, its data-help, and the document and section of its "More" link. */
function helpMark(opening, context) {
  const anchor = /\bdata-help="([a-z0-9-]+)"/u.exec(opening)?.[1];
  if (anchor === undefined)
    throw new Error(`${context}: a help mark has no data-help naming its section: ${opening}`);
  const more = /\bdata-help-more="([^"]*)"/u.exec(opening)?.[1];
  return {
    anchor,
    ...(more === undefined ? { document: undefined, section: anchor } : moreTarget(more, context)),
  };
}

/**
 * Ends the popover of every help mark of `template` with its one "More" link: to the section its
 * data-help names, or to the one its data-help-more names. Refuses a help mark without data-help,
 * so that every "?" has a section, and a popover with a link of its own, so that "More" is its
 * only link.
 */
export function addHelpMoreLinks(template, context) {
  const marks = [...template.matchAll(HELP_MARK)];
  for (const [opening] of marks) helpMark(opening, context);
  // The popover is the mark's last element: its closing tag sits right before </details>. A mark
  // whose popover ends otherwise would take the next mark's end, which is refused.
  let added = 0;
  const rendered = template.replaceAll(
    /(<details\b[^>]*\bdata-help="[a-z0-9-]+"[^>]*>)([\s\S]*?)(<\/div>\s*<\/details>)/gu,
    (_, opening, body, end) => {
      const { anchor, document, section } = helpMark(opening, context);
      if (body.includes("<details"))
        throw new Error(`${context}: the popover of the help mark #${anchor} does not end it.`);
      if (/<a\b/u.test(body))
        throw new Error(
          `${context}: the popover of the help mark #${anchor} has a link of its own; its only link is "More", which data-help-more may lead to another document.`,
        );
      added += 1;
      return `${opening}${body}${(document ?? helpDocumentOf()).moreLink(section, context)}${end}`;
    },
  );
  if (added !== marks.length)
    throw new Error(`${context}: ${marks.length} help marks, but ${added} "More" links added.`);
  return rendered;
}

/** Fills in every help link of a rendered template: the "More" links first, then each document. */
export function applyHelpLinks(template, context) {
  let rendered = addHelpMoreLinks(template, context);
  for (const document of [MHFE_README, MHFE_HOW_IT_WORKS, MNEMOCODE_README, helpDocumentOf()])
    rendered = document.apply(rendered, context);
  return rendered;
}

/**
 * The help links of a built page, for its artifact check: every help mark carries data-help and
 * has one link, its "More" link to its section; every link to docs/HELP.md and to MHFE's README names a listed
 * section and opens apart; and no other link of the page leads to a web address, except the
 * reviewed `admitted` ones. Returns the sections linked and the page with those links replaced by
 * `replacement`, so that a scan for other addresses passes over them.
 */
export function scanHelpLinks(html, { replacement, context, admitted = [], root = ROOT }) {
  const help = helpDocumentOf(root);
  for (const [opening] of html.matchAll(HELP_MARK)) helpMark(opening, context);
  for (const [, opening, body] of html.matchAll(
    /(<details\b[^>]*\bdata-help="[a-z0-9-]+"[^>]*>)([\s\S]*?)<\/details>/gu,
  )) {
    const { anchor, document, section } = helpMark(opening, context);
    const links = [...body.matchAll(/<a\b[^>]*>/gu)].map(([link]) => link);
    if (links.length !== 1 || !links[0].includes(`href="${(document ?? help).url}#${section}"`))
      throw new Error(
        `${context}: the help mark #${anchor} must have one link, "More", to its section #${section}.`,
      );
  }
  const helpScan = help.scan(html, replacement, context);
  const readmeScan = MHFE_README.scan(helpScan.scanned, replacement, context);
  const howScan = MHFE_HOW_IT_WORKS.scan(readmeScan.scanned, replacement, context);
  const mnemoCodeScan = MNEMOCODE_README.scan(howScan.scanned, replacement, context);
  const others = [...mnemoCodeScan.scanned.matchAll(/<a\b[^>]*\bhref="(https?:[^"]*)"/giu)]
    .map(([, url]) => url)
    .filter((url) => !admitted.includes(url));
  if (others.length > 0)
    throw new Error(`${context} links to unreviewed addresses: ${[...new Set(others)].join(", ")}`);
  return {
    helpSections: helpScan.sections,
    readmeSections: readmeScan.sections,
    howItWorksSections: howScan.sections,
    mnemoCodeReadmeSections: mnemoCodeScan.sections,
    scanned: mnemoCodeScan.scanned,
  };
}
