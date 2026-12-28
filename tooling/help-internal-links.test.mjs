// The links inside docs/HELP.md work on GitHub and in plain Markdown previewers: each leads to the
// anchor GitHub gives a heading, or to an anchor line `<a id>` that the code references (the
// target of a tool's "More" link). No two headings share an anchor, and the contents list every
// chapter and its sections in order.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readHelpDocuments, helpAnchors, readHelpTags } from "./help-document.mjs";
import {
  githubSlug,
  internalLinkProblems,
  internalLinks,
  markdownHeadings,
} from "./markdown-anchors.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const documents = readHelpDocuments(ROOT);

/** The anchor lines of `markdown` that a tag in the code names. */
function referencedIds(markdown) {
  const tagged = new Set(readHelpTags(ROOT).map(({ anchor }) => anchor));
  return helpAnchors(markdown).filter((anchor) => tagged.has(anchor));
}

it("checks the full set of internal and cross-reference links", () => {
  const links = documents.flatMap(({ markdown }) => [
    ...markdown.matchAll(/\]\((?:[^)\s]*HELP\.md)?#[^)]+\)/gu),
  ]);
  expect(links.length).toBeGreaterThan(0);
});

for (const { path, markdown: DOCUMENT } of documents)
  describe(path, () => {
    it("lead to a heading or to an anchor that the code references", () => {
      expect(internalLinkProblems(DOCUMENT, referencedIds(DOCUMENT))).toEqual([]);
    });

    it("are read from the document, most of them by heading", () => {
      const links = internalLinks(DOCUMENT);
      const slugs = new Set(markdownHeadings(DOCUMENT).map(({ slug }) => slug));
      expect(links.length).toBeGreaterThan(0);
      expect(links.filter(({ target }) => slugs.has(target)).length).toBe(links.length);
    });

    it("include contents that list every chapter and its sections, in order", () => {
      const headings = markdownHeadings(DOCUMENT);
      const start = headings.findIndex(({ text }) => text === "Contents");
      const expected = headings
        .slice(start + 1)
        .filter(({ level }) => level === 2 || level === 3)
        .map(({ level, text, slug }) => `${"  ".repeat(level - 2)}- [${text}](#${slug})`);
      const lines = DOCUMENT.split("\n");
      const listed = lines
        .slice(headings[start].line, headings[start + 1].line - 1)
        .filter(
          (line) =>
            line.trim() !== "" &&
            !/^<(?:\/?details>|summary>.*<\/summary>|a id="[a-z0-9-]+"><\/a>)/u.test(line),
        )
        // The methods under "Backup and recovery methods" are listed too.
        .filter((line) => !line.startsWith("    - "));
      expect(listed).toEqual(expected);
    });
  });

describe("the check of internal links", () => {
  const document = [
    '<a id="feature-x"></a>',
    "",
    "## Key Derivation tool",
    "",
    "### PSBT & Multisig Inspector",
    "",
    "### MHFE: Change password",
    "",
    '<a id="unlisted"></a>',
    "",
    "### Codex32 (BIP93)",
    "",
    "See [the chapter](#key-derivation-tool), [the tool](#psbt--multisig-inspector),",
    "[the tab](#mhfe-change-password), [Codex32](#codex32-bip93) and [the feature](#feature-x).",
    "",
    "```",
    "[not a link](#inside-code)",
    "```",
    "",
  ].join("\n");

  it("admits links to headings, by GitHub's anchors, and to listed anchor lines", () => {
    expect(internalLinkProblems(document, ["feature-x"])).toEqual([]);
  });

  it("refuses a link to a missing target and to an anchor line no tag names (positive control)", () => {
    const broken = `${document}\n[gone](#mhfe-rekey) and [unlisted](#unlisted).\n`;
    expect(internalLinkProblems(broken, ["feature-x"])).toEqual([
      "Line 20: the link to #mhfe-rekey leads to no heading or listed anchor.",
      "Line 20: the link to #unlisted leads to no heading or listed anchor.",
    ]);
  });

  it("refuses two headings with one anchor, which GitHub would number", () => {
    const twice = `${document}\n### Codex32 (BIP93)\n`;
    expect(internalLinkProblems(twice, ["feature-x"])).toEqual([
      'Line 20: the heading "Codex32 (BIP93)" has the anchor #codex32-bip93 of line 11.',
    ]);
    expect(markdownHeadings(`${twice}\n### Codex32 (BIP93)-1\n`).map(({ slug }) => slug)).toEqual([
      "key-derivation-tool",
      "psbt--multisig-inspector",
      "mhfe-change-password",
      "codex32-bip93",
      "codex32-bip93-1",
      "codex32-bip93-1-1",
    ]);
  });

  it("makes anchors as GitHub does", () => {
    expect(
      [
        "MHFE: Change password",
        "PSBT & Multisig Inspector",
        "Release passport (Deriver)",
        "BIP380 to BIP394: Output script descriptors",
        "SLIP-39: Shamir's secret sharing for mnemonic codes",
        "Add repair words? Do the codes end with repair words?",
        "`mhfe rekey`",
        "12 or 24 words",
      ].map(githubSlug),
    ).toEqual([
      "mhfe-change-password",
      "psbt--multisig-inspector",
      "release-passport-deriver",
      "bip380-to-bip394-output-script-descriptors",
      "slip-39-shamirs-secret-sharing-for-mnemonic-codes",
      "add-repair-words-do-the-codes-end-with-repair-words",
      "mhfe-rekey",
      "12-or-24-words",
    ]);
  });
});
