import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const DASH_SDK_VERSION = "5.1.1";
/** The pnpm integrities of @dashevo/evo-sdk and @dashevo/wasm-sdk, in that order. */
export const DASH_SDK_INTEGRITIES = [
  "sha512-bRGvEIhJ/e8fPBWY06Jmudf+FwXfxJNJ32FKKuemq5URh4jlmJSLMYtzY/Mt6ZPsm6TeIxhhBZC1E3VawWL/vg==",
  "sha512-g9uAAy1kZ0QnB39VlOIVyPq8Lzb3ENqoMBnIf3z0CPb8sWJzGTKQsgJhMUbaI55OKATfUrZK/KC2jr2yjPBSEA==",
];

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

/**
 * Refuses a build of `applicationName` unless package.json and node_modules hold the pinned Dash
 * Evo SDK and WASM SDK version and the lockfile holds their audited integrities.
 */
export function verifyDashSdkBuild(root, applicationName) {
  const projectManifest = readJson(resolve(root, "package.json"));
  const installedEvoManifest = readJson(
    resolve(root, "node_modules/@dashevo/evo-sdk/package.json"),
  );
  const installedWasmManifest = readJson(
    resolve(root, "node_modules/.pnpm/node_modules/@dashevo/wasm-sdk/package.json"),
  );
  if (
    projectManifest.dependencies?.["@dashevo/evo-sdk"] !== DASH_SDK_VERSION ||
    installedEvoManifest.version !== DASH_SDK_VERSION ||
    installedWasmManifest.version !== DASH_SDK_VERSION
  ) {
    throw new Error(
      `${applicationName} requires exact installed Dash Evo SDK and WASM SDK version ${DASH_SDK_VERSION}.`,
    );
  }

  const lockfile = readFileSync(resolve(root, "pnpm-lock.yaml"), "utf8");
  for (const integrity of DASH_SDK_INTEGRITIES) {
    if (!lockfile.includes(integrity)) {
      throw new Error(`pnpm lockfile is missing audited Dash SDK integrity ${integrity}.`);
    }
  }
}
