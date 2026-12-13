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
 * The static notes of `html` outside the kept areas: elements with a note class, or a <small> in a
 * checkbox label, whose text is written in the page rather than filled by its code.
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
    const live = /\baria-live=/u.test(attributes);
    const filled = id !== undefined && /\shidden\b/u.test(attributes);
    stack.push({ name, className, id, kept: role !== undefined || live || filled });
    const inKeptArea = stack.some(
      (entry) =>
        entry.kept ||
        KEPT_AREA.test(entry.className) ||
        (entry.id !== undefined && KEPT_IDS.has(entry.id)) ||
        ["template", "dialog", "footer", "button", "nav"].includes(entry.name),
    );
    const inCheckboxLabel = name === "small" && stack.some((entry) => entry.name === "label");
    if (inKeptArea || !(NOTE.test(className) || inCheckboxLabel)) continue;
    const end = html.indexOf(`</${name}`, match.index);
    const text = html
      .slice(match.index + tag.length, end)
      .replace(/<[^>]*>/gu, "")
      .replace(/\s+/gu, " ")
      .trim();
    if (text !== "" && !KEPT_NOTICES.some((notice) => text.startsWith(notice))) notes.push(text);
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
});
