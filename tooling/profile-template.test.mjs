// The build template and the page write and read the same element IDs; each keeps its own copy of
// the child wallet's ID prefix, as the template imports no page module (CORE-10 deliberate copy).
// The Child seeds block's fields belong to a form of their own, outside the page's main form.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHILD_WALLET_ID_PREFIX as PAGE_PREFIX } from "../apps/key-derivation/src/ui/bip85-child-wallet-feature.ts";
import { BUILD_PROFILES, getToolBuild } from "./build-profiles.mjs";
import { CHILD_WALLET_ID_PREFIX as TEMPLATE_PREFIX, ProfileTemplate } from "./profile-template.mjs";

it("gives the BIP85 child wallet's controls the ID prefix that the page reads (AUD-033-ARC003)", () => {
  expect(TEMPLATE_PREFIX).toBe("bip85-wallet-");
  expect(PAGE_PREFIX).toBe(TEMPLATE_PREFIX);
});

/** The ID of the Child seeds block's own form. */
const BIP85_FORM_ID = "bip85-form";

const TEMPLATE = readFileSync(
  new URL("../apps/key-derivation/src/index.html", import.meta.url),
  "utf8",
);

/** The Deriver page of `profileId`, with or without the Child seeds block. */
function page(profileId, bip85 = true) {
  const profile = BUILD_PROFILES[profileId];
  const capabilities = { ...profile.capabilities, bip85 };
  return ProfileTemplate.render(
    TEMPLATE,
    { ...profile, capabilities },
    getToolBuild(profile, "key-derivation"),
  );
}

/** The page's main form: its markup from the opening tag to its end. */
function mainForm(html) {
  const start = html.search(/<form\s+id="derive-form"/u);
  return html.slice(start, html.indexOf("</form>", start) + "</form>".length);
}

/** Each field of `markup` with its id and its form attribute, if it has one. */
function fields(markup) {
  return [...markup.matchAll(/<(?:input|select|textarea)\b[^>]*>/gu)].map(([tag]) => ({
    id: /\sid="([^"]*)"/u.exec(tag)?.[1],
    form: /\sform="([^"]*)"/u.exec(tag)?.[1],
  }));
}

describe.each(["multi-chain", "dash-community"])("the Child seeds block of %s", (profileId) => {
  it("keeps every field out of the main form, whose Derive it does not feed (AUD-040-UI003)", () => {
    const form = mainForm(page(profileId));
    const block = form.slice(
      form.indexOf('<section id="bip85-option"'),
      form.indexOf('<section class="panel" id="derivation-panel"'),
    );
    const blockFields = fields(block);
    // The index, the entropy length, and the child wallet's range, among the block's fields.
    expect(blockFields.map(({ id }) => id)).toEqual(
      expect.arrayContaining([
        "include-bip85",
        "bip85-index",
        "bip85-bytes",
        "bip85-wallet-account",
        "bip85-wallet-start",
        "bip85-wallet-count",
      ]),
    );
    expect(blockFields.filter(({ form: owner }) => owner !== BIP85_FORM_ID)).toEqual([]);
    // Nothing else of the main form is moved out of it.
    const others = fields(form.replace(block, ""));
    expect(others.length).toBeGreaterThan(0);
    expect(others.filter(({ form: owner }) => owner !== undefined)).toEqual([]);
  });

  it("has its form outside the main form, as a form cannot nest", () => {
    const html = page(profileId);
    const own = [...html.matchAll(/<form\b[^>]*>/gu)].filter(([tag]) =>
      tag.includes(`id="${BIP85_FORM_ID}"`),
    );
    expect(own).toHaveLength(1);
    expect(mainForm(html)).not.toContain(`id="${BIP85_FORM_ID}"`);
    // Its fields take autocomplete from their form, as they took the main form's.
    expect(mainForm(html)).toMatch(/^<form\s[^>]*autocomplete="off"/u);
    expect(own[0]?.[0]).toContain('autocomplete="off"');
  });

  it("is left out with its form in a build without it", () => {
    const html = page(profileId, false);
    expect(html).not.toContain(BIP85_FORM_ID);
    expect(html).not.toMatch(/__BIP85_[A-Z]+__/u);
  });
});
