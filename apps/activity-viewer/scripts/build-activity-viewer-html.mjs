import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import {
  BROWSER_BUNDLE,
  bundleText,
  inlineApplication,
  inlineScriptOf,
  scriptCsp,
  toolCss,
  writeToolArtifact,
} from "../../../tooling/html-artifact.mjs";
import { dynamicCodeCounts } from "../../../tooling/artifact-checks.mjs";
import { createBuildInfo } from "../../../tooling/build-metadata.mjs";
import {
  activityViewerEntry,
  applyActivityCoinTemplate,
  assertActivityViewerComposition,
  assertOrchardBoundaryComposition,
  createActivityViewerCompositionPlugin,
} from "../../../tooling/activity-viewer-composition.mjs";
import {
  applySelectedNetworkCsp,
  artifactDisplayName,
  customToolArtifact,
  parseRequestedOutput,
  parseToolFeatureOptions,
} from "../../../tooling/tool-feature-options.mjs";
import {
  applyProfileTemplate,
  assertDashOnlyGraph,
  getToolBuild,
  parseBuildProfile,
} from "../../../tooling/build-profiles.mjs";
import { verifyDashSdkBuild } from "../../../tooling/verify-dash-sdk-build.mjs";
import { assertSelectedAccountEndpoints } from "../../../tooling/account-coins.mjs";
import { assertSelectedEvmEndpoints } from "../../../tooling/evm-networks.mjs";

const root = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const profile = parseBuildProfile();
const tool = getToolBuild(profile, "activity-viewer");
const options = parseToolFeatureOptions("activity-viewer", profile);
const customArtifact = customToolArtifact(
  root,
  profile,
  "activity-viewer",
  tool,
  options,
  parseRequestedOutput(),
);
if (options.hasCoin("dash")) verifyDashSdkBuild(root, "The viewer");
let template = applyActivityCoinTemplate(
  applyProfileTemplate(
    readFileSync(resolve(root, "apps/activity-viewer/src/index.html"), "utf8"),
    profile,
    tool,
  ),
  options,
);
template = applySelectedNetworkCsp(template, options);
const css = await toolCss(root, profile, [
  "apps/activity-viewer/src/styles.css",
  ...(profile.id === "dash-community"
    ? ["apps/activity-viewer/src/styles-dash-community.css"]
    : []),
]);
const buildInfo = createBuildInfo(root, profile, {
  coins: options.coins,
  features: options.selected,
});
const bundled = await build({
  absWorkingDir: root,
  ...BROWSER_BUNDLE,
  stdin: { contents: activityViewerEntry(root, options), loader: "ts", resolveDir: root },
  loader: { ".wasm": "binary" },
  plugins: [createActivityViewerCompositionPlugin(root, options)],
  metafile: true,
  define: { __BUILD_INFO__: JSON.stringify(buildInfo) },
});
const javascript = bundleText(bundled, "viewer JavaScript");
assertActivityViewerComposition(options, Object.keys(bundled.metafile.inputs));
// A build without Dash keeps no Orchard input apart: its page names none, as its template names
// no Dash copy (applyActivityCoinTemplate).
if (!options.hasCoin("dash") && /\bOrchard\b/u.test(javascript))
  throw new Error("Activity Viewer build without Dash bundles Orchard text.");
if (profile.id === "dash-community") {
  assertDashOnlyGraph(Object.keys(bundled.metafile.inputs), "Dash Community activity viewer");
}
// With Dash, the lookup fields, the Orchard viewing keys and the trial decryption live in a
// sandboxed srcdoc boundary with connect-src 'none'. A srcdoc document inherits the page's CSP as
// well as enforcing its own, so the page's script-src also names the boundary's script hash.
let boundaryScriptSource = "";
if (options.hasCoin("dash")) {
  const boundary = await buildOrchardBoundary(Object.keys(bundled.metafile.inputs));
  template = template.replace("__ORCHARD_BOUNDARY_SRCDOC__", () => boundary.srcdoc);
  boundaryScriptSource = ` ${boundary.scriptCsp}`;
}
const html = inlineApplication(template, css, javascript, "Viewer", {
  extraScriptSources: boundaryScriptSource,
});
assertSelectedEvmEndpoints(options, html, "Activity Viewer artifact");
assertSelectedAccountEndpoints(options, html, "Activity Viewer artifact");
writeToolArtifact(root, tool, customArtifact, html, artifactDisplayName);

/**
 * The Orchard boundary document, its script authorized by hash, escaped for the srcdoc attribute;
 * refused when its bundle could reach the network or holds an unselected coin's check, or the
 * page's bundle holds Orchard key code.
 */
async function buildOrchardBoundary(pageInputs) {
  const boundaryBundle = await build({
    absWorkingDir: root,
    entryPoints: ["apps/activity-viewer/src/orchard-boundary-frame.ts"],
    ...BROWSER_BUNDLE,
    loader: { ".wasm": "binary" },
    // The lookup checks of the selected coins besides Dash, which decide what the page may see.
    plugins: [createActivityViewerCompositionPlugin(root, options)],
    metafile: true,
  });
  const boundaryJavascript = bundleText(boundaryBundle, "Orchard boundary JavaScript");
  const boundaryInputs = Object.keys(boundaryBundle.metafile.inputs);
  assertOrchardBoundaryComposition(options, pageInputs, boundaryInputs);
  if (profile.id === "dash-community")
    assertDashOnlyGraph(boundaryInputs, "Dash Community Orchard boundary");
  const dynamicCode = dynamicCodeCounts(boundaryJavascript);
  if (dynamicCode.functions !== 0 || dynamicCode.evals !== 0)
    throw new Error("Orchard boundary bundle unexpectedly contains dynamic code evaluation.");
  const boundaryHtml = inlineApplication(
    readFileSync(resolve(root, "apps/activity-viewer/src/orchard-boundary.html"), "utf8"),
    css,
    boundaryJavascript,
    "Orchard boundary",
    { cspMarker: "__BOUNDARY_SCRIPT_CSP__" },
  );
  return {
    srcdoc: boundaryHtml
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;"),
    scriptCsp: scriptCsp(inlineScriptOf(boundaryHtml, "Orchard boundary")),
  };
}
