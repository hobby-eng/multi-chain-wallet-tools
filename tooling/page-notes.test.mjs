// No page explains a control in a note under or beside it: what a control means is in the "?"
// beside its label (help-markup.mjs), and a tab's own "?" ends the tab's first row. A note that a
// page keeps is a status line it fills, a warning, a result notice, the release passport, or one of
// the few notices listed here. MnemoCode's panel is left out: it gets its own design.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyProfileTemplate, BUILD_PROFILES, getToolBuild } from "./build-profiles.mjs";

const TOOLS = ["key-derivation", "psbt-inspector", "discovery-scanner", "activity-viewer"];

/** The notices a page keeps as text on the page, by their first words. */
const KEPT_NOTICES = [
  // Where the Demeter key goes, which the person must see before typing it.
  "This page sends the key only to",
  // That the message signer's private key never leaves its worker.
  "The private key remains in the local derivation worker.",
  // Where the Scanner's key goes, shown with the key once the person asks for it.
  "Paste this key where MnemoCode or the Deriver asks",
];

/**
 * Temporary: notes of the Key Derivation tool, shown by the page when they apply, that still have
 * to move into a "?" (or be kept as notices above). Remove each entry when its note moves; the
 * list is to end empty.
 */
const NOTES_TO_MOVE = [
  // #mhfe-rekey-builtin-note
  "Confirmed by its built-in check at this length",
  // #bip85-wallet-cardano-note (tooling/profile-template.mjs)
  "Cardano has only its Ledger tab here",
];

/** Classes of an element whose notes are not explanations of a control. */
const KEPT_AREA =
  /\b(?:recovery-help-popover|threshold-group-help-popover|linked-source-help-popover|warning|warning-callout|scale-warning|error|status|viewer-diagnostics|build-passport|share-results|policy-results|psbt-results|recovery-results|viewer-results|silent-payment-result)\b/u;

/** Ids of the areas whose notes report a result or belong to another design. */
const KEPT_IDS = new Set(["results", "mnemocode-panel", "bip85-wallet-results", "bip38-results"]);

/** The classes of a note: a text under or beside a control. */
const NOTE = /\b(?:field-note|answer-note|feature-intro|option-explainer|viewer-action-note)\b/u;

const VOID = new Set(["input", "br", "img", "hr", "meta", "link", "source", "col", "wbr"]);

/**
 * The roles of a region whose text the page writes as it works, which keeps every note inside it.
 * Other roles (a tab panel, a group of boxes) hold controls, and their notes count.
 */
const LIVE_ROLES = new Set(["status", "alert", "log", "progressbar"]);

/**
 * The static notes of `html` outside the kept areas: elements with a note class, or a <small> in a
 * label (such as a component card's subtitle), whose text is written in the page rather than
 * filled by its code. A note the page fills is empty in the page; a note that starts hidden still
 * counts when it holds text, as do the notes of a hidden panel.
 */
function notesOf(html) {
  const notes = [];
  const stack = [];
  for (const match of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)\b([^>]*)>/gu)) {
    const [tag, closing, rawName, attributes] = match;
    const name = rawName.toLowerCase();
    if (closing) {
      const at = stack.findLastIndex((entry) => entry.name === name);
      if (at !== -1) stack.length = at;
      continue;
    }
    if (VOID.has(name) || tag.endsWith("/>")) continue;
    const className = /\bclass="([^"]*)"/u.exec(attributes)?.[1] ?? "";
    const id = /\bid="([^"]*)"/u.exec(attributes)?.[1];
    const role = /\brole="([^"]*)"/u.exec(attributes)?.[1];
    const live = LIVE_ROLES.has(role) || /\baria-live=/u.test(attributes);
    stack.push({ name, className, id, live });
    const inKeptArea = stack.some(
      (entry) =>
        entry.live ||
        KEPT_AREA.test(entry.className) ||
        (entry.id !== undefined && KEPT_IDS.has(entry.id)) ||
        ["template", "dialog", "footer", "button", "nav"].includes(entry.name),
    );
    const inLabel = name === "small" && stack.some((entry) => entry.name === "label");
    if (inKeptArea || !(NOTE.test(className) || inLabel)) continue;
    const end = html.indexOf(`</${name}`, match.index);
    const text = html
      .slice(match.index + tag.length, end)
      .replace(/<[^>]*>/gu, "")
      .replace(/\s+/gu, " ")
      .trim();
    const kept = [...KEPT_NOTICES, ...NOTES_TO_MOVE].some((notice) => text.startsWith(notice));
    if (text !== "" && !kept) notes.push(text);
  }
  return notes;
}

describe("the notes under the controls", () => {
  for (const profileId of ["multi-chain", "dash-community"]) {
    const profile = BUILD_PROFILES[profileId];
    for (const toolId of TOOLS) {
      it(`are in the "?" beside each label, none on the page (${profileId}, ${toolId})`, () => {
        const template = readFileSync(`apps/${toolId}/src/index.html`, "utf8");
        const page = applyProfileTemplate(template, profile, getToolBuild(profile, toolId));
        expect(notesOf(page)).toEqual([]);
      });
    }
  }

  it("finds a note under a control, and none in a help mark or a status line (positive control)", () => {
    const help =
      '<details class="recovery-help option-help" data-help="x"><summary>?</summary><div class="recovery-help-popover"><p>Inside.</p></div></details>';
    expect(
      notesOf(
        `<div><label for="a">A</label><input id="a"><p class="field-note">Under it.</p>${help}<p class="field-note" role="status">Done.</p><label><input type="checkbox"><small>Beside it.</small></label></div>`,
      ),
    ).toEqual(["Under it.", "Beside it."]);
  });

  it("finds the notes of hidden panels and groups, and keeps only live regions and filled notes (positive control)", () => {
    expect(
      notesOf(
        [
          '<section id="p" role="tabpanel" hidden><label for="b">B</label><input id="b"><p class="field-note">In a hidden panel.</p></section>',
          '<div class="component-selection" role="group"><label class="component-option"><input type="checkbox"><span><strong>C</strong><small>A card subtitle.</small></span></label></div>',
          '<div role="alert"><p class="field-note">An alert.</p></div><div aria-live="polite"><p class="field-note">Live.</p></div>',
          '<p id="filled" class="field-note" hidden></p>',
          '<p id="static" class="field-note" hidden>Shown later, written in the page.</p>',
        ].join(""),
      ),
    ).toEqual(["In a hidden panel.", "A card subtitle.", "Shown later, written in the page."]);
  });
});
