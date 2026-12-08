// The links of the Deriver's MHFE help to sections of MHFE's README, as MHFE's browser package lists
// them for a page (docs/BROWSER-PACKAGE.md of hobby-eng/mhfe, "Help links"): the page shows each
// link and loads nothing from it. The template writes a link as href="__MHFE_README__#<section>";
// the build's profile template (profile-template.mjs) fills in the README's address and refuses a
// section that is not listed here, and the artifact check admits these links, opened apart, and no
// other link to a README section.

/** The README of MHFE's repository, which GitHub shows on its front page. */
export const MHFE_README_URL = "https://github.com/hobby-eng/mhfe";

const MARKER = "__MHFE_README__";

/** The README sections a page links to, by the anchor GitHub gives each heading. */
export const MHFE_README_SECTIONS = Object.freeze([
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
]);

/** What a README link must carry besides its address: it opens apart and sends no referrer. */
const OPENED_APART = 'target="_blank" rel="noopener noreferrer"';

/** A link in the template: its marker, its section and the rest of its opening tag. */
const TEMPLATE_LINK = /<a\s+href="__MHFE_README__#([^"]*)"([^>]*)>/gu;

/** A link in a built page, by the same parts. */
const BUILT_LINK = new RegExp(
  `<a\\s+href="${MHFE_README_URL.replaceAll(/[.*+?^${}()|[\]\\/]/gu, "\\$&")}#([^"]*)"([^>]*)>`,
  "gu",
);

/**
 * The "More:" sentence of a help written by a build script, as the template writes it by hand: a
 * link to `section` of the README, named by its heading `title`, before the build fills it in.
 */
export function mhfeReadmeMore(section, title) {
  if (!MHFE_README_SECTIONS.includes(section))
    throw new Error(`No MHFE README section #${section} is listed for a link.`);
  return `More: <a href="${MARKER}#${section}" ${OPENED_APART}>“${title}”</a> in the mhfe README.`;
}

function refuseLink(section, rest, context) {
  if (!MHFE_README_SECTIONS.includes(section))
    throw new Error(`${context}: no MHFE README section #${section} is listed for a link.`);
  // A formatter may break the opening tag over lines.
  if (rest.trim().split(/\s+/u).join(" ") !== OPENED_APART)
    throw new Error(
      `${context}: the link to MHFE's README #${section} must carry ${OPENED_APART}.`,
    );
}

/** Fills in the README's address of every link of `template`; refuses an unlisted section. */
export function applyMhfeReadmeLinks(template, context = "Key Derivation template") {
  const rendered = template.replaceAll(TEMPLATE_LINK, (link, section, rest) => {
    refuseLink(section, rest, context);
    return link.replace(MARKER, MHFE_README_URL);
  });
  if (rendered.includes(MARKER))
    throw new Error(`${context}: ${MARKER} stands outside a link to a README section.`);
  return rendered;
}

/**
 * The sections that the links of a built page lead to, in their order, and the page with each
 * of those links replaced by `replacement`, so that a scan for other addresses passes over them.
 * Refuses a link to an unlisted section or one that is not opened apart.
 */
export function mhfeReadmeLinks(html, replacement, context = "Key Derivation artifact") {
  const sections = [];
  const scanned = html.replaceAll(BUILT_LINK, (link, section, rest) => {
    refuseLink(section, rest, context);
    sections.push(section);
    return link.replace(`${MHFE_README_URL}#${section}`, replacement);
  });
  return { sections, scanned };
}
