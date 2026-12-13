import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILD_PROFILES } from "./build-profiles.mjs";
import { THEME_STYLESHEETS, themeStylesheetText } from "./html-artifact.mjs";

// The colour themes: every stylesheet takes its colours from tokens, and every theme defines every
// token, so that a token added to one theme cannot be forgotten in another.

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const STYLES = "packages/shared-ui/styles/";

/** The custom properties a stylesheet defines. */
function tokens(path) {
  return new Set([...read(path).matchAll(/^\s*(--[\w-]+):/gmu)].map((match) => match[1] ?? ""));
}
function union(paths) {
  return [...new Set(paths.flatMap((path) => [...tokens(path)]))].toSorted((a, b) =>
    a.localeCompare(b, "en"),
  );
}

/** The files that define a theme in an edition: Dark and Light take what they share too. */
function themeFiles(profile, theme) {
  const names =
    theme === "default" ? ["theme-default.css"] : [`theme-${theme}.css`, "theme-dark-light.css"];
  return [...THEME_STYLESHEETS, ...profile.themeTokenStylesheets].filter((path) =>
    names.some((name) => path.endsWith(`/${name}`) || path.endsWith(`-${name}`)),
  );
}

// The stylesheets of the tools' components, and the Scanner's shell page with its one style
// element, which take their colours from the theme tokens.
const COMPONENT_SHEETS = [
  `${STYLES}main.css`,
  `${STYLES}tool-shell.css`,
  `${STYLES}dash-community.css`,
  "apps/psbt-inspector/src/styles.css",
  "apps/activity-viewer/src/styles.css",
  "apps/activity-viewer/src/styles-dash-community.css",
  "apps/discovery-scanner/src/styles.css",
  "apps/discovery-scanner/src/shell.html",
];
// Custom properties that page code sets on an element at run time, with the file that sets them.
const RUNTIME_PROPERTIES = new Set([
  "--mnemocode-color", // apps/key-derivation/src/ui/recovery-mnemocode-results.ts
]);

/**
 * The `var(--x)` references without a fallback whose property `defined` lacks. A browser drops a
 * declaration whose `var()` resolves to nothing, so such a rule silently has no effect.
 */
function undefinedReferences(text, defined) {
  const names = [...text.matchAll(/var\(\s*(--[\w-]+)\s*\)/gu)].map((match) => match[1] ?? "");
  return [...new Set(names.filter((name) => !defined.has(name)))];
}

const EDITIONS = Object.values(BUILD_PROFILES).map((profile) => ({
  id: profile.id,
  themes: ["default", "dark", "light"].map((theme) => themeFiles(profile, theme)),
}));

describe("the colour themes", () => {
  it("lists the shared themes, Default first, for every page", () => {
    expect(THEME_STYLESHEETS).toEqual([
      `${STYLES}theme-default.css`,
      `${STYLES}theme-dark.css`,
      `${STYLES}theme-light.css`,
      `${STYLES}theme-dark-light.css`,
    ]);
  });

  it.each(EDITIONS)("define the same tokens in every theme of the $id edition", ({ themes }) => {
    const [first, ...others] = themes.map(union);
    expect(first?.length).toBeGreaterThan(100);
    for (const other of others) expect(other).toEqual(first);
  });

  it("define each shared token in the shared files, and the Dash palette's in its own", () => {
    const shared = union([`${STYLES}theme-default.css`]);
    for (const theme of ["dark", "light"])
      expect(union([`${STYLES}theme-${theme}.css`, `${STYLES}theme-dark-light.css`])).toEqual(
        shared,
      );
  });

  it.each(["", "dash-"])("state a %sDark and Light value in one place only", (prefix) => {
    const both = new Set(tokens(`${STYLES}${prefix}theme-dark-light.css`));
    for (const theme of ["dark", "light"])
      for (const name of tokens(`${STYLES}${prefix}theme-${theme}.css`))
        expect(both).not.toContain(name);
  });

  it("leave no colour in the component stylesheets but print colours and alpha masks", () => {
    const colour = /#[0-9a-f]{3,8}\b|rgba?\(|:\s*(?:white|black)\b|\b(?:white|black)\s*(?:!|;)/iu;
    for (const sheet of COMPONENT_SHEETS) {
      // Print styles keep black on white in every theme; a mask's colours are its alpha.
      const text = read(sheet)
        .replaceAll(/@media print \{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/gu, "")
        .replaceAll(/\/\*[\s\S]*?\*\//gu, "");
      const offending = text
        .split("\n")
        .filter((line) => colour.test(line) && !/^\s*(?:-webkit-)?mask(?:-image)?:/u.test(line));
      expect(offending, sheet).toEqual([]);
    }
  });

  it("use no custom property that no theme, stylesheet or page script defines", () => {
    const themeSheets = [
      ...new Set([
        ...THEME_STYLESHEETS,
        ...Object.values(BUILD_PROFILES).flatMap((profile) => profile.themeTokenStylesheets),
      ]),
    ];
    const defined = new Set([
      ...union([...themeSheets, ...COMPONENT_SHEETS]),
      ...RUNTIME_PROPERTIES,
    ]);
    for (const sheet of COMPONENT_SHEETS)
      expect(undefinedReferences(read(sheet), defined), sheet).toEqual([]);
    // Positive control: an unknown token is reported, one with a fallback or a known one is not.
    expect(
      undefinedReferences(
        ".a { border: 1px solid var(--border); color: var(--ink, red); background: var(--line); }",
        defined,
      ),
    ).toEqual(["--border"]);
  });

  it("follow the system's light preference until a theme is chosen", () => {
    const light = `${STYLES}theme-light.css`;
    const text = themeStylesheetText(read(light));
    expect(text.startsWith(read(light))).toBe(true);
    const system = text.slice(read(light).length);
    expect(system).toContain("@media (prefers-color-scheme: light) {");
    expect(system).toContain(":root:not([data-theme]) {");
    expect(system).not.toContain('[data-theme="light"]');
    // What Dark and Light share applies to the system's light preference too; Dark alone does not.
    const both = themeStylesheetText(read(`${STYLES}theme-dark-light.css`));
    expect(both).toContain(':root[data-theme="dark"],\n:root:not([data-theme]) {');
    const dark = read(`${STYLES}theme-dark.css`);
    expect(themeStylesheetText(dark)).toBe(dark);
  });
});
