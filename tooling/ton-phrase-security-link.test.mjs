// The "?" of "Generate a phrase the Telegram wallet accepts" leads, by its one "More" link, to the
// option's section of apps/key-derivation/docs/HELP.md, which links the security note on such a phrase protected with
// MHFE: that link must land on a heading that exists, and the option and its "?" are in every
// build with TON and in no build without it.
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
import { helpDocumentOf } from "./help-links.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TEMPLATE = readFileSync(resolve(ROOT, "apps/key-derivation/src/index.html"), "utf8");

/** The security note: its path from the repository root, and the id GitHub gives its heading. */
const NOTE = {
  path: "apps/key-derivation/SECURITY.md",
  anchor: "a-phrase-the-telegram-wallet-accepts-protected-with-mhfe",
};

/** The ids GitHub gives the headings of a Markdown file, as its github-slugger computes them. */
function headingAnchors(markdown) {
  return [...markdown.matchAll(/^#{1,6} (.+)$/gmu)].map(([, heading]) =>
    heading
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
      .replaceAll(" ", "-"),
  );
}

/** The Deriver of an edition's full build, as its build script makes the markup. */
function page(profileId) {
  const profile = BUILD_PROFILES[profileId];
  const rendered = applyProfileTemplate(TEMPLATE, profile, getToolBuild(profile, "key-derivation"));
  return applyKeyDerivationFeatureTemplate(rendered, parseKeyDerivationFeatures(profile, []));
}

describe("the Telegram option's way to its security note", () => {
  it("lands on exactly one heading of the Deriver's security notes", () => {
    const notes = readFileSync(resolve(ROOT, NOTE.path), "utf8");
    const anchors = headingAnchors(notes);
    expect(anchors.filter((anchor) => anchor === NOTE.anchor)).toHaveLength(1);
    expect(notes).toContain("\n## A phrase the Telegram wallet accepts, protected with MHFE\n");
  });

  it("is linked from the option's section of apps/key-derivation/docs/HELP.md", () => {
    const help = helpSections(
      readFileSync(resolve(ROOT, "apps/key-derivation/docs/HELP.md"), "utf8"),
    );
    const section = help.find(({ anchor }) => anchor === "deriver-ton-phrase");
    expect(section?.text).toContain(`](../SECURITY.md#${NOTE.anchor})`);
  });

  it("is reached from the option's help in the Multi-Chain Deriver, whose one link is More", () => {
    const html = page("multi-chain");
    const help = /<details id="ton-generation-help"[\s\S]*?<\/details>/u.exec(html)?.[0];
    expect(help).toBeDefined();
    expect([...(help ?? "").matchAll(/<a\b/gu)]).toHaveLength(1);
    expect(help).toContain(
      `<a href="${helpDocumentOf().urlFor("deriver-ton-phrase")}#deriver-ton-phrase"`,
    );
  });

  it("is absent with the Telegram option from the Dash Community Deriver", () => {
    const html = page("dash-community");
    expect(html).not.toContain("ton-generation");
    expect(html).not.toContain(NOTE.anchor);
  });
});
