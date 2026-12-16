import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runCargoInTurn } from "./run-cargo.mjs";
import { isMainScript } from "./run-script.mjs";
import { WASM_CATALOG } from "./wasm-modules.mjs";

/**
 * The profiles in which the WebAssembly modules' Rust tests run on the host, as
 * docs/audits/TARGETS.md's host row names them: the release profile drops overflow checks and debug
 * assertions, so it can behave otherwise than the debug one. The executable's tests run in debug;
 * its release build embeds the page (tooling/build-key-derivation-launchers.mjs), and its
 * acceptance checks that build (tooling/verify-key-derivation-launcher.mjs).
 */
export const RUST_TEST_PROFILES = Object.freeze(["debug", "release"]);

/** The cargo argument list of each crate's tests, in catalog order, one per profile it runs in. */
export function rustTestRuns(
  crates = WASM_CATALOG.nativeCrates(),
  modules = WASM_CATALOG.firstParty(),
  root = ".",
) {
  const moduleManifests = new Set(modules.map(({ manifestPath }) => manifestPath));
  return crates.flatMap(({ manifestPath }) =>
    (moduleManifests.has(manifestPath) ? RUST_TEST_PROFILES : ["debug"]).map((profile) => [
      "test",
      "--manifest-path",
      resolve(root, manifestPath),
      "--locked",
      ...(profile === "release" ? ["--release"] : []),
    ]),
  );
}

if (isMainScript(import.meta.url)) {
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  runCargoInTurn(
    root,
    rustTestRuns(undefined, undefined, root).map((args) => ({ args })),
  );
}
