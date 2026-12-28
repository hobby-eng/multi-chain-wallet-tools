// The Telegram option's More link must lead to the field reference and its MHFE warning.
// The option is present only in builds with TON.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BUILD_PROFILES, applyProfileTemplate, getToolBuild } from "./build-profiles.mjs";
import {
  applyKeyDerivationFeatureTemplate,
  parseKeyDerivationFeatures,
} from "./key-derivation-features.mjs";
import { helpSections } from "./help-document.mjs";
import { githubSlug, markdownHeadings } from "./markdown-anchors.mjs";
import { helpDocumentOf } from "./help-links.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TEMPLATE = readFileSync(resolve(ROOT, "apps/key-derivation/src/index.html"), "utf8");

const HELP = readFileSync(resolve(ROOT, "docs/derivation-tool/HELP.md"), "utf8");
const NOTE = "why-not-the-telegram-phrase-with-the-wallet-check";

/** The Deriver of an edition's full build, as its build script makes the markup. */
function page(profileId) {
  const profile = BUILD_PROFILES[profileId];
  const rendered = applyProfileTemplate(TEMPLATE, profile, getToolBuild(profile, "key-derivation"));
  return applyKeyDerivationFeatureTemplate(rendered, parseKeyDerivationFeatures(profile, []));
}

describe("the Telegram option's way to its security note", () => {
  it("links to the unique MHFE warning from the Telegram option in the field reference", () => {
    const headings = markdownHeadings(HELP).filter(({ text }) => githubSlug(text) === NOTE);
    expect(headings).toHaveLength(1);
    const sections = helpSections(HELP);
    const option = sections.find(({ anchor }) => anchor === "deriver-ton-phrase");
    const warning = sections.find(({ anchor }) => anchor === "deriver-ton-wallet-check");
    expect(option?.text).toContain(`](#${NOTE})`);
    expect(warning?.heading).toBe(headings[0]?.text);
    const text = warning?.text.replace(/\s+/gu, " ");
    expect(text).toContain("most decoys fail TON's own check");
    expect(text).toContain("even without the MHFE wallet check");
    expect(text).toContain("Use a separate phrase for Telegram");
  });

  it("is reached from the option's help in the Multi-Chain Deriver, whose one link is More", () => {
    const html = page("multi-chain");
    const help = /<details id="ton-generation-help"[\s\S]*?<\/details>/u.exec(html)?.[0];
    expect(help).toBeDefined();
    const warning = /<details\s+id="ton-wallet-check-help"[\s\S]*?<\/details>/u.exec(html)?.[0];
    expect(warning).toContain(
      `<a href="${helpDocumentOf().urlFor("deriver-ton-wallet-check")}#deriver-ton-wallet-check"`,
    );
    expect([...(help ?? "").matchAll(/<a\b/gu)]).toHaveLength(1);
    expect(help).toContain(
      `<a href="${helpDocumentOf().urlFor("deriver-ton-phrase")}#deriver-ton-phrase"`,
    );
  });

  it("is absent with the Telegram option from the Dash Community Deriver", () => {
    const html = page("dash-community");
    expect(html).not.toContain("ton-generation");
    expect(html).not.toContain("deriver-ton-wallet-check");
  });
});
