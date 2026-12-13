// The markup of the help marks that build scripts write into the pages: a "?" beside an option or a
// short note, and a "More details" popover. Each popover holds one or two short sentences, which the
// build ends with a "More" link to the section `anchor` of docs/HELP.md (help-links.mjs), where the
// long explanation lives. help-document.mjs reads the anchor of each call as the mark's tag.

/** The popover of a help mark: its title and its paragraphs. */
function popover(title, paragraphs) {
  return `<div class="recovery-help-popover"><h3>${title}</h3>${paragraphs.map((text) => `<p>${text}</p>`).join("")}</div>`;
}

/** A "?" beside a hard option, only where the meaning is not plain at once; `name` labels it. */
export function optionHelp(anchor, name, title, paragraphs) {
  return `<details class="recovery-help option-help" data-help="${anchor}"><summary class="help-mark" aria-label="${name}">?</summary>${popover(title, paragraphs)}</details>`;
}

/** A "More details" popover beside a note, opened from those words instead of a "?". */
export function moreDetailsHelp(anchor, title, paragraphs) {
  return `<details class="recovery-help option-help" data-help="${anchor}"><summary>More details</summary>${popover(title, paragraphs)}</details>`;
}

/**
 * A short visible note, `text`, with the rest of its explanation behind a "?" beside it; `attributes`
 * go on the note's row, such as an id the page shows or hides it by.
 */
export function noteWithHelp(anchor, name, title, text, paragraphs, attributes = "") {
  return `<div class="note-with-help"${attributes}><p class="field-note">${text}</p>${optionHelp(anchor, name, title, paragraphs)}</div>`;
}
