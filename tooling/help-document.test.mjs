// docs/HELP.md against the tags in the code: every tag (a help mark's data-help, a field's
// data-doc, a module's `@help`, each feature, method and coin of TOOL_MANIFESTS) has a written
// section, every section has a tag, no section is a stub or shorter than its minimum, every link
// inside the document leads to a section, and the curve table has a row for every coin.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  HELP_DOCUMENT_PATH,
  MINIMUM_WORDS,
  helpDocumentProblems,
  helpSections,
  readHelpTags,
  tagsInSource,
  withStubs,
} from "./help-document.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DOCUMENT = readFileSync(resolve(ROOT, HELP_DOCUMENT_PATH), "utf8");

describe("docs/HELP.md", () => {
  it("has a written section for every tag in the code, and a tag for every section", () => {
    expect(helpDocumentProblems(DOCUMENT, readHelpTags(ROOT))).toEqual([]);
  });
});

describe("the check of the help document", () => {
  const section = (anchor, words, heading = "####") =>
    `<a id="${anchor}"></a>\n\n${heading} ${anchor}\n\n${"word ".repeat(words).trim()}\n`;
  const table = `${section("concept-curve-table", 60, "###")}`;

  it("reads the tags of markup, build scripts, page code and doc comments", () => {
    const tags = tagsInSource(
      [
        '<input id="a" data-doc="deriver-account">',
        'optionHelp(\n  "feature-bip85", "What", "Title", [])',
        'help.dataset.help = "deriver-linked-phrase";',
        "/** Derives the path. @help concept-derivation-path */",
        '`data-help="${anchor}"`',
      ].join("\n"),
      "file",
    );
    expect(tags.map(({ anchor, kind }) => `${kind} ${anchor}`)).toEqual([
      "data-doc deriver-account",
      "data-help feature-bip85",
      "data-help deriver-linked-phrase",
      "@help concept-derivation-path",
    ]);
  });

  it("refuses a missing section, an orphan, a stub, a short section and a broken link", () => {
    const tags = [
      { anchor: "deriver-account", kind: "data-doc", source: "t" },
      { anchor: "feature-x", kind: "feature", source: "t" },
      { anchor: "coin-y", kind: "coin", source: "t" },
    ];
    const markdown = [
      section("deriver-account", MINIMUM_WORDS.field - 1),
      section("orphan-section", 80),
      `<a id="feature-x"></a>\n\n### X\n\n${"word ".repeat(70)}TODO\n`,
      "See [it](#nowhere).",
    ].join("\n");
    const problems = helpDocumentProblems(markdown, tags).join("\n");
    expect(problems).toMatch(/#deriver-account has 24 words, fewer than 25/u);
    expect(problems).toMatch(/#orphan-section has no tag/u);
    expect(problems).toMatch(/#feature-x is not written yet/u);
    expect(problems).toMatch(/coin #coin-y \(t\) has no section/u);
    expect(problems).toMatch(/#nowhere, which no section has/u);
  });

  it("asks a help mark's section for more words than a plain field's", () => {
    const tags = [{ anchor: "deriver-x", kind: "data-help", source: "t" }];
    expect(helpDocumentProblems(`${table}${section("deriver-x", 30)}`, tags).join("\n")).toMatch(
      /#deriver-x has 30 words, fewer than 60/u,
    );
  });

  it("appends a stub for each tag without a section, which the check then refuses", () => {
    const tags = [{ anchor: "feature-new", kind: "feature", source: "t" }];
    const { missing, markdown } = withStubs(table, tags);
    expect(missing).toEqual(["feature-new"]);
    expect(helpSections(markdown).map(({ anchor }) => anchor)).toEqual([
      "concept-curve-table",
      "feature-new",
    ]);
    expect(helpDocumentProblems(markdown, tags).join("\n")).toMatch(
      /#feature-new is not written yet/u,
    );
  });
});
