import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import {
  BROWSER_BUNDLE,
  bundleText,
  inlineApplication,
  inlineSafeJavascript,
  inlineScriptOf,
  inlineStyleOf,
  scriptCsp,
  STYLE_CSP_MARKER,
  themeCss,
  toolCss,
  withScriptHash,
  withStyleHash,
  withoutUnusedWasmGrant,
  writeToolArtifact,
} from "../../../tooling/html-artifact.mjs";
import { createBuildInfo } from "../../../tooling/build-metadata.mjs";
import {
  assertDashFetchAllowlist,
  assertScannerDashPage,
  assertTransportsRemoved,
  sdkDebugFunctionTexts,
} from "../../../tooling/artifact-checks.mjs";
import {
  applyDiscoveryFeatureTemplate,
  assertDiscoveryComposition,
  createDiscoveryCompositionPlugin,
} from "../../../tooling/discovery-composition.mjs";
import { browserEntry } from "../../../tooling/entry-modules.mjs";
import {
  applySelectedNetworkCsp,
  fetchAllowlistDefine,
  REFUSE_EVERY_FETCH_DEFINE,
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
import { assertSelectedTokenEndpoints } from "../../../tooling/stablecoins.mjs";
import { assertSelectedEvmEndpoints } from "../../../tooling/evm-networks.mjs";
import { mnemocodeWasmPlugin } from "../../../tooling/mnemocode-wasm-plugin.mjs";
import { WORKBOOK_ZIP_MODULE, workbookZipPlugin } from "../../../tooling/workbook-zip.mjs";

const root = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const profile = parseBuildProfile();
const tool = getToolBuild(profile, "discovery-scanner");
const options = parseToolFeatureOptions("discovery-scanner", profile);
const customArtifact = customToolArtifact(
  root,
  profile,
  "discovery-scanner",
  tool,
  options,
  parseRequestedOutput(),
);
if (options.hasCoin("dash")) verifyDashSdkBuild(root, "The Wallet Discovery Scanner");

let vaultTemplate = applyProfileTemplate(
  readFileSync(resolve(root, "apps/discovery-scanner/src/index.html"), "utf8"),
  profile,
  tool,
  options,
);
let shellTemplate = applyProfileTemplate(
  readFileSync(resolve(root, "apps/discovery-scanner/src/shell.html"), "utf8"),
  profile,
  tool,
  options,
);
vaultTemplate = applyDiscoveryFeatureTemplate(vaultTemplate, options);
shellTemplate = applySelectedNetworkCsp(shellTemplate, options);
// The shell shows only around and behind its vault frame; it takes the same theme tokens, so that
// the theme chosen with the switch colours it too.
if (!shellTemplate.includes("/*__THEME_CSS__*/"))
  throw new Error("Recovery shell template is missing its theme marker.");
const shellThemeCss = await themeCss(root, profile);
shellTemplate = shellTemplate.replace("/*__THEME_CSS__*/", () => shellThemeCss);
if (!options.has("seed-discovery"))
  shellTemplate = shellTemplate.replaceAll("Secret Vault", "Public Input Boundary");
const css = await toolCss(root, profile, ["apps/discovery-scanner/src/styles.css"]);
const buildInfo = createBuildInfo(root, profile, {
  coins: options.coins,
  features: options.selected,
});
const entryContext = { root, profile, options };
function dynamicCodeSurface(javascript) {
  // TypeScript 7 deliberately removed its stable in-process parser API. Use
  // a fail-closed lexical surface instead: it includes strings/comments, so a
  // harmless new textual occurrence also stops the release, but a real plain
  // `Function(...)`, `new Function(...)`, or `eval(...)` cannot be missed.
  return {
    functionConstructors: (javascript.match(/(?:^|[^.\w])(?:new\s+)?Function\s*\(/gu) ?? []).length,
    newFunctionConstructors: (javascript.match(/(?:^|[^.\w])new\s+Function\s*\(/gu) ?? []).length,
    evalCalls: (javascript.match(/(?:^|[^.\w])eval\s*\(/gu) ?? []).length,
    knownDiagnosticLiterals: sdkDebugFunctionTexts(javascript),
  };
}
const networkBundle = await build({
  absWorkingDir: root,
  ...browserEntry(entryContext, "discovery-scanner", "network-worker"),
  ...BROWSER_BUNDLE,
  loader: { ".wasm": "binary" },
  plugins: [createDiscoveryCompositionPlugin(root, options)],
  define: {
    __DASH_COMMUNITY__: JSON.stringify(profile.id === "dash-community"),
    ...fetchAllowlistDefine(options),
  },
  metafile: true,
});
const networkJavascript = bundleText(networkBundle, "Recovery Network Worker");
// The worker's own text holds its fetch allowlist and its one list of transports before its own copy
// of the Dash SDK's fetch glue, so that the page's count of lists below ties each to its realm.
if (options.hasCoin("dash"))
  assertDashFetchAllowlist(networkJavascript, "Recovery Network Worker", 1);
const networkInputs = Object.keys(networkBundle.metafile.inputs);
if (options.hasCoin("dash") && !networkInputs.some((input) => input.includes("@dashevo/evo-sdk"))) {
  throw new Error("Recovery Network Worker bundle omitted the pinned Evo SDK.");
}
for (const forbidden of [
  // The vault's generic app, which the generated vault entry starts (discoveryAppEntry).
  "/discovery-scanner/src/start.ts",
  "/secret-guard.ts",
  "/crypto-core/src/bip39.ts",
  "/crypto-core/src/bip32.ts",
  "/crypto-core/src/secrets.ts",
  "/coin-protocols/src/coins/dash/shielded.ts",
  "/orchard-scanner.ts",
]) {
  if (networkInputs.some((input) => input.endsWith(forbidden))) {
    throw new Error(
      `Recovery Network Worker bundle crossed the secret boundary through ${forbidden}.`,
    );
  }
}
// wasm-bindgen/Evo currently contributes two dynamic-code constructors. The
// outer CSP deliberately omits 'unsafe-eval', so these browser-inactive glue
// paths cannot execute. Pin their exact reviewed count so a dependency update
// cannot silently add another dynamic-code path.
const networkDynamicCode = dynamicCodeSurface(networkJavascript);
if (options.hasCoin("dash")) {
  if (
    networkDynamicCode.functionConstructors !== 3 ||
    networkDynamicCode.newFunctionConstructors !== 2 ||
    networkDynamicCode.knownDiagnosticLiterals !== 1 ||
    networkDynamicCode.evalCalls !== 0 ||
    !networkJavascript.includes('return import("node:zlib")')
  ) {
    throw new Error(
      "Recovery Network Worker dynamic-code surface changed from the two reviewed SDK glue paths.",
    );
  }
} else if (networkDynamicCode.functionConstructors !== 0 || networkDynamicCode.evalCalls !== 0) {
  throw new Error("Recovery Network Worker unexpectedly contains dynamic code evaluation.");
}

const vaultBundle = await build({
  absWorkingDir: root,
  ...browserEntry(entryContext, "discovery-scanner", "vault"),
  ...BROWSER_BUNDLE,
  loader: { ".wasm": "binary" },
  plugins: [
    createDiscoveryCompositionPlugin(root, options),
    mnemocodeWasmPlugin(root, profile.id, "discovery-scanner"),
  ],
  define: {
    __RECOVERY_NETWORK_WORKER_JS__: JSON.stringify(networkJavascript),
    __BUILD_INFO__: JSON.stringify(buildInfo),
    __DASH_COMMUNITY__: JSON.stringify(profile.id === "dash-community"),
  },
  metafile: true,
});
const vaultJavascript = bundleText(vaultBundle, "Recovery Secret Vault");
// The vault holds the phrase and the keys: its first module removes the other transports, and its
// bundle names none of them anywhere else.
assertTransportsRemoved(vaultJavascript, "Recovery Secret Vault", 1);
const vaultInputs = Object.keys(vaultBundle.metafile.inputs);
// esbuild names its inputs from the repository root, without a leading slash.
const vaultHas = (path) => vaultInputs.includes(path);
if (profile.id === "dash-community") {
  assertDashOnlyGraph(vaultInputs, "Dash Community Recovery Secret Vault");
}
if (
  vaultInputs.some(
    (input) =>
      input.includes("@dashevo/evo-sdk") ||
      input.endsWith("/network-service.ts") ||
      input.endsWith("/network-validation.ts") ||
      input.endsWith("/dash-core-network.ts") ||
      input.endsWith("/dash-platform-network.ts"),
  )
) {
  throw new Error("Recovery Secret Vault bundle unexpectedly contains the network SDK/service.");
}
// The vault removes its own clipboard (vault-clipboard.ts): nothing in it may write one.
if (!vaultHas("apps/discovery-scanner/src/remove-vault-clipboard.ts"))
  throw new Error("Recovery Secret Vault bundle does not remove its own clipboard.");
if (vaultHas("packages/export-core/src/clipboard.ts"))
  throw new Error("Recovery Secret Vault bundle unexpectedly contains a clipboard writer.");
if (vaultHas("packages/export-core/src/download.ts")) {
  throw new Error(
    "Recovery Secret Vault bundle unexpectedly contains direct browser download capability.",
  );
}
// The vault and the shell, whose policy the srcdoc vault and the Network Worker inherit, may compile
// WebAssembly only where one of them embeds a module.
const vaultHtml = inlineApplication(
  withoutUnusedWasmGrant(vaultTemplate, vaultJavascript),
  css,
  vaultJavascript,
  "Recovery Secret Vault",
  { cspMarker: "__VAULT_SCRIPT_CSP__" },
);
shellTemplate = withoutUnusedWasmGrant(shellTemplate, `${vaultJavascript}\n${networkJavascript}`);
const vaultScriptCsp = scriptCsp(inlineScriptOf(vaultHtml, "Recovery Secret Vault"));
const vaultStyleCsp = scriptCsp(inlineStyleOf(vaultHtml, "Recovery Secret Vault"));

const vaultDynamicCode = dynamicCodeSurface(vaultJavascript);
if (vaultDynamicCode.functionConstructors !== 0 || vaultDynamicCode.evalCalls !== 0) {
  throw new Error("Recovery Secret Vault bundle unexpectedly contains dynamic code evaluation.");
}

const selectedBoundaryPlugin = {
  name: "selected-discovery-boundary",
  setup(buildContext) {
    buildContext.onResolve({ filter: /selected-boundary-bootstrap\.js$/ }, () => ({
      path: "selected-boundary-bootstrap",
      namespace: "ckd-boundary-selection",
    }));
    buildContext.onLoad({ filter: /.*/, namespace: "ckd-boundary-selection" }, () => ({
      loader: "ts",
      resolveDir: root,
      contents: options.has("seed-discovery")
        ? `export { bootstrapVaultDocument as bootstrapSelectedBoundary } from ${JSON.stringify(resolve(root, "packages/secret-vault/src/worker-bootstrap.ts"))};`
        : `export { bootstrapIsolatedBoundary as bootstrapSelectedBoundary } from ${JSON.stringify(resolve(root, "packages/network-boundary/src/iframe-bootstrap.ts"))};`,
    }));
  },
};
const shellBundle = await build({
  absWorkingDir: root,
  ...browserEntry(entryContext, "discovery-scanner", "shell"),
  ...BROWSER_BUNDLE,
  // The report workbook is zipped on the shell's thread: fflate starts no worker.
  plugins: [selectedBoundaryPlugin, workbookZipPlugin(root)],
  define: {
    ...REFUSE_EVERY_FETCH_DEFINE,
    __RECOVERY_VAULT_HTML__: JSON.stringify(vaultHtml),
    __RECOVERY_NETWORK_WORKER_JS__: JSON.stringify(networkJavascript),
  },
  metafile: true,
});
const shellJavascript = bundleText(shellBundle, "Recovery isolation shell");
const allowedShellInputs = new Set([
  "apps/discovery-scanner/src/shell.ts",
  "apps/discovery-scanner/src/export-broker.ts",
  // The vault's Copy buttons ask the shell to write public values (AUD-035-SEC007).
  "apps/discovery-scanner/src/copy-broker.ts",
  "packages/export-core/src/clipboard.ts",
  "apps/discovery-scanner/src/report-workbook.ts",
  WORKBOOK_ZIP_MODULE,
  "packages/export-core/src/download.ts",
  "packages/network-boundary/src/protocol.ts",
  "packages/network-boundary/src/transport-protocol.ts",
  "packages/network-boundary/src/iframe-protocol.ts",
  "packages/network-boundary/src/dash-recovery-protocol.ts",
  "packages/network-boundary/src/public-recovery-protocol.ts",
  "packages/network-boundary/src/recovery-protocol.ts",
  "packages/network-boundary/src/data-types.ts",
  "packages/network-boundary/src/client.ts",
  "packages/network-boundary/src/iframe-bootstrap.ts",
  "packages/shared-ui/src/top-level-guard.ts",
  "packages/network-boundary/src/build-fetch-allowlist.ts",
  "packages/network-boundary/src/fetch-allowlist.ts",
  // The other transports, which the allowlist's module removes from the shell's realm.
  "packages/network-boundary/src/transport-removal.ts",
  "packages/network-boundary/src/unlisted-transports.json",
  "packages/network-boundary/src/bounded-fetch.ts",
  "ckd-boundary-selection:selected-boundary-bootstrap",
  // The fetch allowlist that admits no host (REFUSE_EVERY_FETCH_DEFINE), which esbuild gives the
  // bundle as a virtual module of its own.
  "<define:__FETCH_ALLOWLIST__>",
  ...(options.has("seed-discovery") ? ["packages/secret-vault/src/worker-bootstrap.ts"] : []),
]);
const shellInputs = Object.keys(shellBundle.metafile.inputs);
assertDiscoveryComposition(options, [...vaultInputs, ...networkInputs, ...shellInputs]);
const publicWorkbookDependency = (input) =>
  /(?:^|\/)node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?(?:write-excel-file|fflate)\//u.test(
    input,
  );
const unexpectedShellInputs = shellInputs.filter(
  (input) => !allowedShellInputs.has(input) && !publicWorkbookDependency(input),
);
if (unexpectedShellInputs.length > 0) {
  throw new Error(
    `Recovery shell bundle crossed its reviewed boundary through: ${unexpectedShellInputs.join(", ")}`,
  );
}
for (const input of allowedShellInputs) {
  // Virtual esbuild modules are generated above from fixed source or values and have no filesystem
  // path.
  if (input.startsWith("ckd-boundary-selection:") || input.startsWith("<define:")) continue;
  const source = readFileSync(resolve(root, input), "utf8");
  const surface = dynamicCodeSurface(source);
  if (surface.functionConstructors !== 0 || surface.evalCalls !== 0) {
    throw new Error(
      `Recovery shell source unexpectedly contains dynamic code evaluation in ${input}.`,
    );
  }
}
if (
  !shellTemplate.includes("/*__SHELL_JS__*/") ||
  !shellTemplate.includes("__SHELL_SCRIPT_CSP__") ||
  !shellTemplate.includes("__VAULT_SCRIPT_CSP__") ||
  !shellTemplate.includes(STYLE_CSP_MARKER)
) {
  throw new Error("Recovery shell template is missing an inline build marker.");
}
const safeShellJavascript = inlineSafeJavascript(shellJavascript);
// The shell's style is hashed before its script goes in: the script carries the vault's HTML, whose
// style element is the srcdoc's own, which the shell's inherited policy allows too.
let html = withStyleHash(
  shellTemplate.replace(STYLE_CSP_MARKER, "__SHELL_STYLE_HASH__"),
  "__SHELL_STYLE_HASH__",
  "Recovery shell",
  ` ${vaultStyleCsp}`,
)
  .replace("__SHELL_SCRIPT_CSP__", "__SHELL_INLINE_SCRIPT_HASH__")
  // A srcdoc document inherits the embedding document's CSP in addition to
  // enforcing its own. Both policies therefore authorize the exact vault
  // script hash; the vault's own connect-src remains the stricter 'none'.
  .replace("__VAULT_SCRIPT_CSP__", vaultScriptCsp)
  .replace("/*__SHELL_JS__*/", () => safeShellJavascript);
html = withScriptHash(html, "__SHELL_INLINE_SCRIPT_HASH__", "Recovery shell");
// Every build with Dash, a custom one too, keeps `connect-src https:` in the shell and the Network
// Worker: their fetch allowlists and workers are checked here, as the canonical builds' artifact
// verifier checks them again.
if (options.hasCoin("dash")) assertScannerDashPage(html);
assertSelectedEvmEndpoints(options, html, "Discovery Scanner artifact");
assertSelectedAccountEndpoints(options, html, "Discovery Scanner artifact");
assertSelectedTokenEndpoints(options, html, "Discovery Scanner artifact", "discovery-scanner");
const unexpandedMarker = /__[A-Z][A-Z0-9_]+__/u.exec(html)?.[0];
if (unexpandedMarker !== undefined)
  throw new Error(
    `Discovery Scanner artifact still contains unexpanded build marker ${unexpandedMarker}.`,
  );
writeToolArtifact(root, tool, customArtifact, html, artifactDisplayName);
