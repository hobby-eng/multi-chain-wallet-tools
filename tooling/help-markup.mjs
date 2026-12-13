// The markup of the help marks that build scripts write into the pages: a "?" beside an option or
// a title. Each popover holds a few short sentences, which the build ends with its one link, "More",
// to the section `anchor` of docs/HELP.md, or to the section that `more` names of MHFE's README
// ("mhfe:"), MHFE's HOW-IT-WORKS ("mhfe-how:") or MnemoCode's README ("mnemocode:"), as
// help-links.mjs reads it. help-document.mjs reads the anchor of each call as the mark's tag.

/** `text` with the characters that HTML text must escape escaped. */
export function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/**
 * A paragraph of a popover: its text, or `{ id, text, hidden, data }` for one the page finds by its
 * `id`, or by its data attribute `data-{data}`, and fills, shows or hides.
 */
function paragraph(text) {
  if (typeof text === "string") return `<p>${text}</p>`;
  const id = text.id === undefined ? "" : ` id="${text.id}"`;
  const data = text.data === undefined ? "" : ` data-${text.data}`;
  return `<p${id}${data}${text.hidden === true ? " hidden" : ""}>${text.text}</p>`;
}

/** The popover of a help mark: its title and its paragraphs. */
function popover(title, paragraphs) {
  return `<div class="recovery-help-popover"><h3>${title}</h3>${paragraphs.map(paragraph).join("")}</div>`;
}

/**
 * A "?" beside a hard option, only where the meaning is not plain at once; `name` labels it. A
 * paragraph is a text, or an object for one the page fills, shows or hides (paragraph()).
 * `more`, as "mhfe:<section>", "mhfe-how:<section>" or "mnemocode:<section>", leads its "More"
 * link to that section of MHFE's README, MHFE's HOW-IT-WORKS or MnemoCode's README.
 */
export function optionHelp(anchor, name, title, paragraphs, more) {
  const target = more === undefined ? "" : ` data-help-more="${more}"`;
  return `<details class="recovery-help option-help" data-help="${anchor}"${target}><summary class="help-mark" aria-label="${name}">?</summary>${popover(title, paragraphs)}</details>`;
}
