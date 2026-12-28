// The help links of the pages: every help mark has one link, "More", to its section of docs/HELP.md
// at the release tag or to the section of MHFE's README that it names; the MHFE help links every
// README section MHFE's browser package names, each link opens apart, and the build and the
// artifact checks refuse any other.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BUILD_PROFILES,
  applyProfileTemplate,
  getToolBuild,
  profileToolIds,
} from "./build-profiles.mjs";
import {
  applyKeyDerivationFeatureTemplate,
  parseKeyDerivationFeatures,
} from "./key-derivation-features.mjs";
import {
  MHFE_HOW_IT_WORKS,
  MHFE_README,
  OPENED_APART,
  addHelpMoreLinks,
  helpDocumentOf,
  helpDocumentUrl,
  scanHelpLinks,
} from "./help-links.mjs";
import { readReleaseMetadata, releaseTags } from "./project-metadata.mjs";
import { HELP_CLASSES } from "../packages/shared-ui/src/help-popovers.ts";
import { byCodeUnits } from "./code-unit-order.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(resolve(ROOT, path), "utf8");
const HELP = helpDocumentOf();

/** A tool's page of an edition's full build, as its build script makes the markup. */
function page(profileId, tool, source = `apps/${tool}/src/index.html`) {
  const profile = BUILD_PROFILES[profileId];
  const rendered = applyProfileTemplate(read(source), profile, getToolBuild(profile, tool));
  return tool === "key-derivation"
    ? applyKeyDerivationFeatureTemplate(rendered, parseKeyDerivationFeatures(profile, []))
    : rendered;
}

describe("the links of the help marks to docs/HELP.md", () => {
  it("pins the document to the tag that releases the version in package.json", () => {
    const { tag } = readReleaseMetadata(ROOT);
    expect(HELP.url).toBe(helpDocumentUrl(tag.slice(1)));
    expect(HELP.url).toBe(
      `https://github.com/hobby-eng/multi-chain-wallet-tools/blob/${tag}/docs/HELP.md`,
    );
  });

  it("keeps More links on the candidate's published tag", () => {
    const { tag } = releaseTags("0.2.0", 2);
    expect(helpDocumentUrl(tag.slice(1))).toMatch(/\/blob\/v0\.2\.0-rc\.2\/docs\/HELP\.md$/u);
  });

  it("rejects an existing section linked to the wrong file", () => {
    const section = "deriver-bip85-derive";
    expect(HELP.urlFor(section)).toBe(
      HELP.url.replace("/docs/HELP.md", "/apps/key-derivation/docs/HELP.md"),
    );
    expect(() =>
      HELP.scan(`<a href="${HELP.url}#${section}" ${OPENED_APART}>More</a>`, "#", "test"),
    ).toThrow("wrong help file");
  });

  for (const profile of Object.values(BUILD_PROFILES))
    for (const tool of profileToolIds(profile))
      it(`ends every help mark with its "More" link and admits no other address (${profile.id}, ${tool})`, () => {
        const html = page(profile.id, tool);
        const { helpSections, scanned } = scanHelpLinks(html, {
          replacement: "#scanned",
          context: tool,
          // The reviewed source links of the Deriver's panels, which its artifact check lists.
          admitted: [...html.matchAll(/<a\b[^>]*\bhref="(https?:[^"]*)"/gu)]
            .map(([, url]) => url)
            .filter(
              (url) =>
                !url.includes("/docs/HELP.md#") &&
                ![MHFE_README, MHFE_HOW_IT_WORKS].some(({ url: document }) =>
                  url.startsWith(`${document}#`),
                ),
            ),
        });
        // A mark whose data-help-more names MHFE's README leads there instead.
        const marks = [...html.matchAll(/<details\b[^>]*\bdata-help="([a-z0-9-]+)"[^>]*>/gu)]
          .filter(([opening]) => !opening.includes("data-help-more="))
          .map(([, anchor]) => anchor);
        expect(helpSections).toEqual(marks);
        for (const anchor of helpSections) expect(HELP.sections).toContain(anchor);
        expect(scanned).not.toContain(`${HELP.url}#`);
        expect(html).not.toMatch(/__HELP__|__MHFE_README__/u);
      });
});

describe("the MHFE help's links to MHFE's README", () => {
  for (const profileId of ["multi-chain", "dash-community"])
    it(`links every section the browser package names, each opened apart (${profileId})`, () => {
      const html = page(profileId, "key-derivation");
      const { sections, scanned } = MHFE_README.scan(html, "#scanned", "Deriver");
      expect([...new Set(sections)].sort(byCodeUnits)).toEqual(
        [...MHFE_README.sections].sort(byCodeUnits),
      );
      expect(scanned).not.toContain(`${MHFE_README.url}#`);
    });

  it("refuses a link to an unlisted section, one not opened apart, and a stray marker", () => {
    expect(() =>
      MHFE_README.apply(`<a href="__MHFE_README__#mhfe-new" ${OPENED_APART}>x</a>`, "t"),
    ).toThrow(/#mhfe-new of MHFE's README is listed/u);
    expect(() => MHFE_README.apply('<a href="__MHFE_README__#mhfe-check">x</a>', "t")).toThrow(
      /must carry/u,
    );
    expect(() => MHFE_README.apply("see __MHFE_README__#mhfe-check", "t")).toThrow(
      /outside a link/u,
    );
    // A formatter's line breaks inside the tag are the same link.
    expect(
      MHFE_README.apply(
        '<a\n  href="__MHFE_README__#mhfe-check"\n  target="_blank"\n  rel="noopener noreferrer"\n>x</a>',
        "t",
      ),
    ).toContain(`${MHFE_README.url}#mhfe-check`);
    expect(() =>
      MHFE_README.scan(`<a href="${MHFE_README.url}#elsewhere" ${OPENED_APART}>x</a>`, "#x", "t"),
    ).toThrow(/#elsewhere of MHFE's README is listed/u);
  });
});

describe("the More link the build adds", () => {
  const applyHelpLinksOf = (html) => HELP.apply(addHelpMoreLinks(html, "t"), "t");
  const mark = (attributes) =>
    `<details class="recovery-help option-help"${attributes}><summary>?</summary><div class="recovery-help-popover"><p>Short.</p></div></details>`;

  it("ends the popover with a link to the section its data-help names", () => {
    expect(addHelpMoreLinks(mark(' data-help="deriver-account"'), "t")).toBe(
      `<details class="recovery-help option-help" data-help="deriver-account"><summary>?</summary><div class="recovery-help-popover"><p>Short.</p><p class="help-more"><a href="__HELP__#deriver-account" ${OPENED_APART}>More<span class="visually-hidden"> about “Account” (opens in a new tab)</span></a></p></div></details>`,
    );
  });

  it("names each link by its section's heading, escaped, so that no two read alike", () => {
    expect(addHelpMoreLinks(mark(' data-help="deriver-linked-phrase"'), "t")).toContain(
      '>More<span class="visually-hidden"> about “Linked phrase from Generate &amp; Derive” (opens in a new tab)</span></a>',
    );
  });

  it("leads the link to the section of MHFE's README that data-help-more names, named for it", () => {
    const html = MHFE_README.apply(
      addHelpMoreLinks(
        mark(' data-help="deriver-mhfe-pim" data-help-more="mhfe:settings-pim-and-memory-level"'),
        "t",
      ),
      "t",
    );
    expect(html).toContain(
      `<a href="${MHFE_README.url}#settings-pim-and-memory-level" ${OPENED_APART}>More<span class="visually-hidden"> about “Settings: PIM and memory level” in the MHFE README (opens in a new tab)</span></a>`,
    );
    expect(html).not.toContain("__HELP__");
    expect(() =>
      addHelpMoreLinks(mark(' data-help="deriver-mhfe-pim" data-help-more="mhfe:mhfe-new"'), "t"),
    ).toThrow(/no section #mhfe-new of MHFE's README/u);
    expect(() =>
      addHelpMoreLinks(mark(' data-help="deriver-mhfe-pim" data-help-more="spec:x"'), "t"),
    ).toThrow(/names no document's section/u);
  });

  it("leads the wallet check's link to its section of MHFE's How it works, which has that heading", () => {
    const html = MHFE_HOW_IT_WORKS.apply(
      addHelpMoreLinks(
        mark(' data-help="deriver-account" data-help-more="mhfe-how:the-optional-wallet-check"'),
        "t",
      ),
      "t",
    );
    expect(html).toContain(
      `<a href="${MHFE_HOW_IT_WORKS.url}#the-optional-wallet-check" ${OPENED_APART}>More<span class="visually-hidden"> about “The optional wallet check” in MHFE's How it works (opens in a new tab)</span></a>`,
    );
    // The artifact check admits it as the mark's one link, and no section the list lacks.
    expect(() => scanHelpLinks(html, { replacement: "#x", context: "t" })).not.toThrow();
    expect(() =>
      MHFE_HOW_IT_WORKS.scan(
        `<a href="${MHFE_HOW_IT_WORKS.url}#elsewhere" ${OPENED_APART}>x</a>`,
        "#x",
        "t",
      ),
    ).toThrow(/#elsewhere of MHFE's How it works is listed/u);
    // Each listed section is a heading of the local MHFE checkout's file, where there is one.
    const local = resolve(ROOT, "../mhfe/docs/HOW-IT-WORKS.md");
    if (existsSync(local)) {
      const anchors = [...readFileSync(local, "utf8").matchAll(/^#{1,6} (.+)$/gmu)].map(
        ([, heading]) =>
          heading
            .trim()
            .toLowerCase()
            .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
            .replaceAll(" ", "-"),
      );
      for (const section of MHFE_HOW_IT_WORKS.sections) expect(anchors).toContain(section);
    }
  });

  it("refuses a popover with a link of its own, so that More is its one link", () => {
    const twoLinks = `<details class="recovery-help option-help" data-help="deriver-account"><summary>?</summary><div class="recovery-help-popover"><p>See <a href="__MHFE_README__#mhfe-check" ${OPENED_APART}>this</a>.</p></div></details>`;
    expect(() => addHelpMoreLinks(twoLinks, "t")).toThrow(/has a link of its own/u);
    // The artifact check counts the links of a built popover too.
    const built = applyHelpLinksOf(mark(' data-help="deriver-account"')).replace(
      "<p>Short.</p>",
      `<p><a href="${MHFE_README.url}#mhfe-check" ${OPENED_APART}>x</a></p>`,
    );
    expect(() => scanHelpLinks(built, { replacement: "#x", context: "t" })).toThrow(
      /must have one link, "More"/u,
    );
    expect(() =>
      scanHelpLinks(applyHelpLinksOf(mark(' data-help="deriver-account"')), {
        replacement: "#x",
        context: "t",
      }),
    ).not.toThrow();
  });

  it("refuses a help mark without data-help, and a section docs/HELP.md lacks", () => {
    expect(() => addHelpMoreLinks(mark(""), "t")).toThrow(/has no data-help/u);
    expect(() => addHelpMoreLinks(mark(' data-help="no-such-section"'), "t")).toThrow(
      /no section #no-such-section of docs\/HELP.md is listed/u,
    );
  });
});

describe("the classes of a help mark", () => {
  it("are the ones the layout check opens, as the page's popover code lists them", () => {
    // tooling/check-layout.mjs runs its selector inside the page and cannot import the list.
    expect(read("tooling/check-layout.mjs")).toContain(
      `":is(${HELP_CLASSES.join(", ")}) > summary"`,
    );
  });
});
