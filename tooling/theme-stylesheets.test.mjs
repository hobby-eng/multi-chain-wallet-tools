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
    const sheets = [
      `${STYLES}main.css`,
      `${STYLES}tool-shell.css`,
      `${STYLES}dash-community.css`,
      "apps/psbt-inspector/src/styles.css",
      "apps/activity-viewer/src/styles.css",
      "apps/activity-viewer/src/styles-dash-community.css",
      "apps/discovery-scanner/src/styles.css",
    ];
    const colour = /#[0-9a-f]{3,8}\b|rgba?\(|:\s*(?:white|black)\b|\b(?:white|black)\s*(?:!|;)/iu;
    for (const sheet of sheets) {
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
