// The small footer text of every page meets WCAG 2's 4.5:1 for normal text on each page background,
// in every theme of both editions (AUD-039-UI005). The colours are read from the stylesheets: the
// footer's colour token in main.css, the body's background tokens in main.css and the edition's own
// stylesheet, and each token's value in the theme's files.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILD_PROFILES } from "./build-profiles.mjs";
import { THEME_STYLESHEETS } from "./html-artifact.mjs";

/** The stylesheet at `path` without its comments. */
const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replaceAll(/\/\*[\s\S]*?\*\//gu, "");
const MAIN = "packages/shared-ui/styles/main.css";
/** WCAG 2.2, success criterion 1.4.3: the least contrast of normal text. */
const NORMAL_TEXT_CONTRAST = 4.5;

/** The token that the rule whose only selector is `footer` takes its text colour from. */
function footerColourToken() {
  const rule = /\}\s*footer\s*\{([^}]*)\}/u.exec(read(MAIN))?.[1] ?? "";
  return /(?:^|;)\s*color:\s*var\((--[\w-]+)\)/u.exec(rule)?.[1];
}

/** The tokens that the body's rules of `sheets` take its background colour from. */
function pageBackgroundTokens(sheets) {
  const rules = sheets.flatMap((sheet) => [
    ...read(sheet).matchAll(/(?:^|\})\s*body[\w.,\s-]*\{([^}]*)\}/gu),
  ]);
  return [
    ...new Set(
      rules.flatMap(
        ([, body]) => /background-color:\s*var\((--[\w-]+)\)/u.exec(body)?.slice(1) ?? [],
      ),
    ),
  ];
}

/**
 * The token values of `theme` in `profile`: the `:root` blocks of Default first, the edition's
 * included, then the theme's own `:root[data-theme]` blocks, which win by their specificity
 * wherever they stand in the page.
 */
function themeTokens(profile, theme) {
  const sheets = [...THEME_STYLESHEETS, ...profile.themeTokenStylesheets];
  const named = (names) =>
    sheets.filter((path) =>
      names.some((name) => path.endsWith(`/${name}`) || path.endsWith(`-${name}`)),
    );
  const own = theme === "default" ? [] : [`theme-${theme}.css`, "theme-dark-light.css"];
  const values = new Map();
  for (const sheet of [...named(["theme-default.css"]), ...named(own)])
    for (const [, name, value] of read(sheet).matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gmu))
      values.set(name, value.trim());
  return values;
}

/** The colour `token` holds among `values`, following var() references. */
function colourOf(values, token) {
  const value = values.get(token);
  const reference = /^var\((--[\w-]+)\)$/u.exec(value ?? "")?.[1];
  return reference === undefined ? value : colourOf(values, reference);
}

/** WCAG 2's contrast ratio of two #rrggbb colours. */
function contrast(first, second) {
  const luminance = (hex) => {
    const [red, green, blue] = [1, 3, 5].map((start) => {
      const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [light, dark] = [luminance(first), luminance(second)].toSorted((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

const CASES = Object.values(BUILD_PROFILES).flatMap((profile) =>
  ["default", "dark", "light"].map((theme) => ({ edition: profile.id, theme, profile })),
);

describe("the footer text", () => {
  it.each(CASES)(
    "reaches 4.5:1 on every page background, $edition in $theme",
    ({ profile, theme }) => {
      const values = themeTokens(profile, theme);
      const text = colourOf(values, footerColourToken());
      const backgrounds = pageBackgroundTokens(
        [MAIN, profile.themeStylesheet].filter((sheet) => sheet !== undefined),
      );
      expect(backgrounds).toContain("--surface-page-advanced");
      for (const token of backgrounds) {
        const background = colourOf(values, token);
        expect([text, background]).toEqual([
          expect.stringMatching(/^#[0-9a-f]{6}$/u),
          expect.stringMatching(/^#[0-9a-f]{6}$/u),
        ]);
        expect(
          contrast(text, background),
          `${text} on ${token} ${background}`,
        ).toBeGreaterThanOrEqual(NORMAL_TEXT_CONTRAST);
      }
    },
  );

  it("measures the published examples of the contrast formula", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    // The footer before AUD-039-UI005, as axe-core measured it: #687483 on #080b10.
    expect(contrast("#687483", "#080b10")).toBeCloseTo(4.14, 2);
  });
});
