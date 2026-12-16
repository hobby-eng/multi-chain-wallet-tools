// The steps every tool's single-file HTML build shares: its styles, the settings of a browser
// bundle, the inlining of the bundle with the CSP hash of the exact script, and the artifact with
// its checksum file. Each build script keeps only what is its own.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { transform } from "esbuild";
import { writeSidecar } from "./page-sidecar.mjs";
import { replaceFile } from "./replace-file.mjs";
import { assertSafeCustomOutputOnDisk } from "./tool-feature-options.mjs";

/** The esbuild settings of every browser bundle; a script adds its entry, plugins and defines. */
export const BROWSER_BUNDLE = Object.freeze({
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome120", "firefox120", "safari17"],
  treeShaking: true,
  minify: true,
  legalComments: "inline",
  write: false,
});

/**
 * The CSP source that authorizes exactly `text` as an inline script or style element: a script's
 * JavaScript, or a style element's text, white space included.
 */
export function scriptCsp(text) {
  return `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
}

/** The colour themes every page carries, Default first: its `:root` block is the default. */
export const THEME_STYLESHEETS = Object.freeze([
  "packages/shared-ui/styles/theme-default.css",
  "packages/shared-ui/styles/theme-dark.css",
  "packages/shared-ui/styles/theme-light.css",
  "packages/shared-ui/styles/theme-dark-light.css",
]);

/**
 * The theme stylesheets of `profile` as a page takes them: the shared ones, then its palette's.
 * Nothing follows the system's light or dark preference: a page opens with Default, its `:root`
 * blocks, until the switch sets data-theme (packages/shared-ui/src/theme-switch.ts).
 */
function themeTexts(root, profile) {
  return [...THEME_STYLESHEETS, ...profile.themeTokenStylesheets].map((path) =>
    readFileSync(resolve(root, path), "utf8"),
  );
}

/**
 * The theme tokens alone, minified, for a document that has no tool styles but must follow the
 * chosen colours, such as the Scanner's outer shell around its vault frame.
 */
export async function themeCss(root, profile) {
  return (
    await transform(themeTexts(root, profile).join("\n"), {
      loader: "css",
      minify: true,
      legalComments: "inline",
    })
  ).code;
}

/**
 * The page's styles, minified: the themes (the shared ones, then the profile's palette), the
 * shared styles, the tool's own (`ownStylesheets`, from the repository root), the tool shell and
 * the profile's theme rules.
 */
export async function toolCss(root, profile, ownStylesheets = []) {
  const read = (path) => readFileSync(resolve(root, path), "utf8");
  const parts = [
    ...themeTexts(root, profile),
    read("packages/shared-ui/styles/main.css"),
    ...ownStylesheets.map(read),
    read("packages/shared-ui/styles/tool-shell.css"),
    profile.themeStylesheet === undefined ? "" : read(profile.themeStylesheet),
  ];
  return (
    await transform(parts.join("\n"), { loader: "css", minify: true, legalComments: "inline" })
  ).code;
}

/** The JavaScript of a bundle; refuses a build that produced none. */
export function bundleText(bundled, label) {
  const javascript = bundled.outputFiles[0]?.text;
  if (javascript === undefined) throw new Error(`esbuild did not produce the ${label} bundle.`);
  return javascript;
}

/** `javascript` made safe inside one inline script element: no tag in it opens or closes one. */
export function inlineSafeJavascript(javascript) {
  return javascript.replaceAll("</script", "<\\/script").replaceAll("<script", "\\x3cscript");
}

/** Where a page template's CSP takes the hash of its one style element. */
export const STYLE_CSP_MARKER = "__INLINE_STYLE_CSP__";

/** The CSP source that lets a realm's scripts compile WebAssembly (SECURITY_AUDIT.md). */
export const WASM_SCRIPT_SOURCE = "'wasm-unsafe-eval'";

/**
 * `template` without its grant to compile WebAssembly when `javascript`, the bundle the realm runs
 * with every worker source it embeds, names no WebAssembly: a selective build that embeds no module
 * gives its scripts no such power (AUD-035-SEC008). WebAssembly is a global that no minifier
 * renames, so a bundle that compiles a module names it.
 */
export function withoutUnusedWasmGrant(template, javascript) {
  if (javascript.includes("WebAssembly")) return template;
  return template.replaceAll(` ${WASM_SCRIPT_SOURCE}`, "");
}

/**
 * Inlines `css` and `javascript` into `template` and sets the CSP hashes of the exact script the
 * page will run and of its one style element, template white space included. `label` names the
 * page in a refusal; `cspMarker` is where the template takes the script's hash and
 * `extraScriptSources` adds sources the script needs, such as 'wasm-unsafe-eval' (which lets the
 * page's script compile any WebAssembly bytes; SECURITY_AUDIT.md records it);
 * `__INLINE_STYLE_CSP__` is where it takes the style's hash, and `extraStyleSources` adds the hash
 * of a srcdoc document's style, which the page's policy must allow too.
 */
export function inlineApplication(
  template,
  css,
  javascript,
  label,
  { cspMarker = "__INLINE_SCRIPT_CSP__", extraScriptSources = "", extraStyleSources = "" } = {},
) {
  if (
    !template.includes("/*__INLINE_CSS__*/") ||
    !template.includes("/*__INLINE_JS__*/") ||
    !template.includes(cspMarker) ||
    !template.includes(STYLE_CSP_MARKER)
  )
    throw new Error(`${label} template is missing an inline build marker.`);
  const safeJavascript = inlineSafeJavascript(javascript);
  // The markers are renamed before the styles and the script go in, so that the same text in them
  // is never taken for a marker.
  const hashMarker = "__INLINE_SCRIPT_HASH_PENDING__";
  const styleHashMarker = "__INLINE_STYLE_HASH_PENDING__";
  // Callback replacements keep '$&', '$`' and "$'" in the bundle literal: as a replacement string
  // String.replace would read them as patterns and could duplicate the template.
  // The style is hashed before the script goes in, so that a "<style>" in the bundle's text is
  // never taken for a second style element.
  const styled = withStyleHash(
    template
      .replace(cspMarker, hashMarker)
      .replace(STYLE_CSP_MARKER, styleHashMarker)
      .replace("/*__INLINE_CSS__*/", () => css),
    styleHashMarker,
    label,
    extraStyleSources,
  );
  const html = styled.replace("/*__INLINE_JS__*/", () => safeJavascript);
  return withScriptHash(html, hashMarker, label, extraScriptSources);
}

/** The page's one style element's text, as the browser will hash it. */
export function inlineStyleOf(html, label) {
  const styleStart = html.indexOf("<style>");
  const styleEnd = html.indexOf("</style>");
  if (styleStart < 0 || styleEnd <= styleStart || html.indexOf("<style>", styleStart + 1) >= 0)
    throw new Error(`${label} HTML does not hold exactly one style element.`);
  return html.slice(styleStart + "<style>".length, styleEnd);
}

/**
 * Replaces `marker` with the CSP hash of the page's one style element and any extra sources, so
 * that the page needs no 'unsafe-inline' for its styles.
 */
export function withStyleHash(html, marker, label, extraStyleSources = "") {
  return html.replace(marker, `${scriptCsp(inlineStyleOf(html, label))}${extraStyleSources}`);
}

/** The page's one inline script, as the browser will run it. */
export function inlineScriptOf(html, label) {
  const scriptStart = html.indexOf("<script>");
  const scriptEnd = html.lastIndexOf("</script>");
  if (scriptStart < 0 || scriptEnd <= scriptStart)
    throw new Error(`${label} HTML did not contain the generated inline script.`);
  return html.slice(scriptStart + "<script>".length, scriptEnd);
}

/** Replaces `marker` with the CSP hash of the page's one inline script and any extra sources. */
export function withScriptHash(html, marker, label, extraScriptSources = "") {
  return html.replace(marker, `${scriptCsp(inlineScriptOf(html, label))}${extraScriptSources}`);
}

/**
 * Writes the artifact (`customArtifact`, or the tool's place under dist/) with its checksum file,
 * which names it `displayName(path)`, and reports both. Returns the artifact's path.
 */
export function writeToolArtifact(root, tool, customArtifact, html, displayName) {
  const artifact =
    customArtifact ?? resolve(root, "dist", tool.artifactDirectory, tool.artifactName);
  // Checked before its folders are made, so that a linked folder makes none inside dist/, and
  // again once they exist.
  if (customArtifact !== undefined) assertSafeCustomOutputOnDisk(root, artifact);
  mkdirSync(resolve(artifact, ".."), { recursive: true });
  if (customArtifact !== undefined) assertSafeCustomOutputOnDisk(root, artifact);
  replaceFile(artifact, html);
  const checksum = createHash("sha256").update(html).digest("hex");
  writeSidecar(artifact, checksum, displayName(artifact));
  console.log(
    `Built ${customArtifact === undefined ? `dist/${tool.artifactRelativePath}` : artifact} (${Buffer.byteLength(html).toLocaleString()} bytes)`,
  );
  console.log(`SHA-256 ${checksum}`);
  return artifact;
}
