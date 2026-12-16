// RUST-02: rustfmt and Clippy, with warnings refused, for every crate the repository holds, the
// fuzz crates included, with each crate's locked dependencies: on this computer's target, and on
// the targets of docs/audits/TARGETS.md, whose standard libraries rustup must have installed.
//
//   node tooling/check-rust.mjs
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LAUNCHER_PLATFORMS } from "./key-derivation-launchers.mjs";
import { runCargoInTurn } from "./run-cargo.mjs";
import { isMainScript } from "./run-script.mjs";
import { resolveRustToolchain } from "./rust-toolchain.mjs";
import { WASM_CATALOG } from "./wasm-modules.mjs";

/** The crate whose one warning stands in test code that only wasm32 compiles. */
export const PLANTED_CRATE = "tooling/fixtures/clippy-cross-target/Cargo.toml";
/** Clippy names the lint `needless_return` in its help and `needless-return` in its -D note. */
const PLANTED_LINT = /needless[_-]return/u;

/**
 * The targets each crate's Clippy runs for besides this computer's (docs/audits/TARGETS.md): every
 * platform of the executable, and wasm32 for the WebAssembly modules but the Envelope module,
 * whose C dependencies compile only with the canonical container's WASI headers.
 */
export function clippyTargets(manifestPath) {
  if (manifestPath === "apps/key-derivation/launcher/Cargo.toml")
    return Object.values(LAUNCHER_PLATFORMS).map(({ target }) => target);
  const module = WASM_CATALOG.firstParty().find((entry) => entry.manifestPath === manifestPath);
  if (module === undefined || module.manifestPath.startsWith("packages/recovery-envelope-wasm/"))
    return [];
  return ["wasm32-unknown-unknown"];
}

/** The Clippy arguments of the crate at `manifestPath`, for `target` or this computer's. */
export function clippyArguments(manifestPath, target) {
  return [
    "clippy",
    "--locked",
    // Every target checks the tests and examples too, so that code only one target compiles is
    // linted there (AUD-036-ARC001). The modules' tests draw no randomness of the operating
    // system, which wasm32-unknown-unknown lacks, so they build for it as well.
    "--all-targets",
    ...(target === undefined ? [] : ["--target", target]),
    "--manifest-path",
    manifestPath,
    "--",
    "-D",
    "warnings",
  ];
}

/** The cargo argument lists of the checks of each crate: rustfmt first, then Clippy per target. */
export function rustChecks(crates = WASM_CATALOG.lockedCrates()) {
  return crates.flatMap(({ label, manifestPath }) => [
    { label, args: ["fmt", "--check", "--manifest-path", manifestPath] },
    { label, args: clippyArguments(manifestPath) },
    ...clippyTargets(manifestPath).map((target) => ({
      label: `${label} (${target})`,
      args: clippyArguments(manifestPath, target),
    })),
  ]);
}

/**
 * The gate's check of itself, on the planted crate: the arguments of a wasm32 row must refuse its
 * warning, and the same arguments without the tests must pass it, so that the warning stands where
 * only a row that lints the tests on wasm32 finds it (AUD-036-ARC001).
 */
export function plantedChecks() {
  const row = clippyArguments(PLANTED_CRATE, "wasm32-unknown-unknown");
  return [
    { args: row, refused: true },
    { args: row.filter((argument) => argument !== "--all-targets"), refused: false },
  ];
}

/** Runs plantedChecks at `root` and throws unless each ends as it must. */
export function assertPlantedWarningFound(root, run = spawnSync) {
  const { cargo, environment } = resolveRustToolchain(root);
  for (const { args, refused } of plantedChecks()) {
    const result = run(cargo, args, { cwd: root, env: environment, encoding: "utf8" });
    if (result.error !== undefined) throw result.error;
    const stderr = result.stderr ?? "";
    if (refused && !(result.status !== 0 && PLANTED_LINT.test(stderr)))
      throw new Error(
        `cargo ${args.join(" ")} did not report needless_return in the planted crate's wasm32 test code: a wasm32 row would not lint the tests.\n${stderr}`,
      );
    if (!refused && result.status !== 0)
      throw new Error(
        `cargo ${args.join(" ")} refused the planted crate without its tests: its only warning must stand in test code.\n${stderr}`,
      );
  }
}

if (isMainScript(import.meta.url)) {
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  assertPlantedWarningFound(root);
  console.log("Clippy on wasm32 refuses the planted warning in test code.");
  runCargoInTurn(root, rustChecks());
  console.log("Rust formatting and Clippy passed for every crate.");
}
