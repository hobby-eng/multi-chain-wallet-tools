// The MHFE help's links to sections of MHFE's README (its browser package's "Help links"): every
// listed section is linked from the Deriver of both editions, each link opened apart, and the build
// and the artifact check refuse any other.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BUILD_PROFILES, applyProfileTemplate, getToolBuild } from "./build-profiles.mjs";
import {
  applyKeyDerivationFeatureTemplate,
  parseKeyDerivationFeatures,
} from "./key-derivation-features.mjs";
import {
  MHFE_README_SECTIONS,
  MHFE_README_URL,
  applyMhfeReadmeLinks,
  mhfeReadmeLinks,
  mhfeReadmeMore,
} from "./mhfe-readme-links.mjs";
import { byCodeUnits } from "./code-unit-order.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TEMPLATE = readFileSync(resolve(ROOT, "apps/key-derivation/src/index.html"), "utf8");
const OPENED_APART = 'target="_blank" rel="noopener noreferrer"';

/** The Deriver of an edition's full build, as its build script makes the page's markup. */
function page(profileId) {
  const profile = BUILD_PROFILES[profileId];
  const rendered = applyProfileTemplate(TEMPLATE, profile, getToolBuild(profile, "key-derivation"));
  return applyKeyDerivationFeatureTemplate(rendered, parseKeyDerivationFeatures(profile, []));
}

describe("the MHFE help's links to MHFE's README", () => {
  for (const profileId of ["multi-chain", "dash-community"])
    it(`links every section the browser package names, each opened apart (${profileId})`, () => {
      const html = page(profileId);
      const { sections, scanned } = mhfeReadmeLinks(html, "#scanned");
      expect([...new Set(sections)].sort(byCodeUnits)).toEqual(
        [...MHFE_README_SECTIONS].sort(byCodeUnits),
      );
      expect(scanned).not.toContain(`${MHFE_README_URL}#`);
      expect(html).not.toContain("__MHFE_README__");
      // No "More:" pointer of the MHFE panel is left as plain text.
      expect(html).not.toMatch(/More: “(?:mhfe|Several|a check|Getting|Settings|24 words)/u);
    });

  it("writes a help's pointer as the template does, for listed sections only", () => {
    const more = mhfeReadmeMore("mhfe-encrypt", "mhfe encrypt");
    expect(applyMhfeReadmeLinks(more)).toBe(
      `More: <a href="${MHFE_README_URL}#mhfe-encrypt" ${OPENED_APART}>“mhfe encrypt”</a> in the mhfe README.`,
    );
    expect(() => mhfeReadmeMore("mhfe-new", "mhfe new")).toThrow(/no MHFE README section/iu);
  });

  it("refuses a link to an unlisted section, one not opened apart, and a stray marker", () => {
    expect(() =>
      applyMhfeReadmeLinks(`<a href="__MHFE_README__#mhfe-new" ${OPENED_APART}>x</a>`),
    ).toThrow(/#mhfe-new is listed/u);
    expect(() => applyMhfeReadmeLinks('<a href="__MHFE_README__#mhfe-check">x</a>')).toThrow(
      /must carry/u,
    );
    expect(() =>
      applyMhfeReadmeLinks(`<a href="__MHFE_README__#mhfe-check" target="_blank">x</a>`),
    ).toThrow(/must carry/u);
    expect(() => applyMhfeReadmeLinks("see __MHFE_README__#mhfe-check")).toThrow(/outside a link/u);
    // A formatter's line breaks inside the tag are the same link.
    expect(
      applyMhfeReadmeLinks(
        '<a\n  href="__MHFE_README__#mhfe-check"\n  target="_blank"\n  rel="noopener noreferrer"\n>x</a>',
      ),
    ).toContain(`${MHFE_README_URL}#mhfe-check`);
    expect(() =>
      mhfeReadmeLinks(`<a href="${MHFE_README_URL}#elsewhere" ${OPENED_APART}>x</a>`, "#x"),
    ).toThrow(/#elsewhere is listed/u);
  });
});
