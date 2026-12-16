// RUST-18: every fuzz target of the repository's fuzz crates (WASM_CATALOG.fuzzCrates()) runs for
// a recorded time; the release workflow runs this before anything is assembled, and a crash, a
// leak or a timeout that a target finds stops it. docs/audits/TARGETS.md lists the targets and
// their budgets. A crash libFuzzer saves under the crate's artifacts/ becomes a regression test.
// Each target starts from its committed public seeds (`seeds/<target>/`), beside the corpus it
// grows (`corpus/<target>/`, ignored), and a run whose binary is not instrumented fails.
//
//   node tooling/fuzz-rust.mjs [--seconds <per target, default 120>]
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { admitBuildArguments } from "./build-arguments.mjs";
import { resolveRustToolchain } from "./rust-toolchain.mjs";
import { isMainScript } from "./run-script.mjs";
import { WASM_CATALOG } from "./wasm-modules.mjs";

/** The nightly toolchain and the cargo-fuzz release the fuzz targets run with. */
export const FUZZ_TOOLCHAIN = Object.freeze({ nightly: "nightly-2026-11-13", cargoFuzz: "0.13.2" });
/** The seconds each target runs in the release workflow. */
export const RELEASE_FUZZ_SECONDS = 120;

/** The longest one input may run before libFuzzer reports it as a timeout, in seconds. */
export const FUZZ_INPUT_TIMEOUT_SECONDS = 30;

/**
 * The compiler flags of a fuzz crate's targets, by its folder, beside those cargo-fuzz adds. The
 * Envelope's curve25519-dalek gets its serial backend, the one its wasm32 module runs; on nightly
 * x86_64 it would otherwise compile the AVX-512 backend of RUSTSEC-2026-0620 (SECURITY_AUDIT.md,
 * "Accepted RustSec advisories"). A run of a target with cargo fuzz directly, to reproduce a crash,
 * needs the same flags in RUSTFLAGS.
 */
export const FUZZ_RUSTFLAGS = Object.freeze({
  "packages/recovery-envelope-wasm/fuzz": '--cfg curve25519_dalek_backend="serial"',
});

/**
 * The cargo argument list of each target's run of `seconds`, in catalog order: the corpus it grows
 * first, then its committed seeds where it has some, both under `root`.
 */
export function fuzzRuns(seconds, crates = WASM_CATALOG.fuzzCrates(), root = ".") {
  if (!Number.isSafeInteger(seconds) || seconds < 1)
    throw new Error("--seconds must be a whole number of seconds, at least 1.");
  return crates.flatMap(({ label, fuzzDirectory, targets }) =>
    targets.map((target) => {
      const corpus = resolve(root, fuzzDirectory, "corpus", target);
      const seeds = resolve(root, fuzzDirectory, "seeds", target);
      return {
        label: `${label}: ${target}`,
        corpus,
        lockfile: resolve(root, fuzzDirectory, "Cargo.lock"),
        fetch: lockedFetch(fuzzDirectory, root),
        rustflags: FUZZ_RUSTFLAGS[fuzzDirectory],
        args: [
          `+${FUZZ_TOOLCHAIN.nightly}`,
          "fuzz",
          "run",
          "--fuzz-dir",
          fuzzDirectory,
          "--target",
          "x86_64-unknown-linux-gnu",
          "-j",
          "1",
          target,
          corpus,
          ...(existsSync(seeds) ? [seeds] : []),
          "--",
          `-max_total_time=${seconds}`,
          `-timeout=${FUZZ_INPUT_TIMEOUT_SECONDS}`,
        ],
      };
    }),
  );
}

/**
 * The fetch that admits a fuzz crate's lockfile before its first run: cargo-fuzz has no --locked,
 * so the crate's dependencies are fetched with it, the runs then build offline, and a lockfile
 * that changed during a run fails it (AUD-036-BLD003). A lockfile that the manifest outgrew fails
 * here, before anything runs.
 */
export function lockedFetch(fuzzDirectory, root = ".") {
  return [
    `+${FUZZ_TOOLCHAIN.nightly}`,
    "fetch",
    "--locked",
    "--manifest-path",
    resolve(root, fuzzDirectory, "Cargo.toml"),
  ];
}

/** Fails when `lockfile` no longer holds `before`, the bytes it held when it was fetched. */
export function assertLockfileUnchanged(lockfile, before) {
  if (!readFileSync(lockfile).equals(before))
    throw new Error(
      `${lockfile} changed during a fuzz run: the run used another dependency graph.`,
    );
}

/**
 * The environment of a fuzz run: the stable toolchain pin and CARGO_ENCODED_RUSTFLAGS go, since the
 * run names its nightly toolchain and Cargo would take CARGO_ENCODED_RUSTFLAGS over the RUSTFLAGS
 * through which cargo-fuzz instruments the target, which would then run blind.
 */
export function fuzzEnvironment(environment, rustflags) {
  // Offline: the crate's dependencies were fetched --locked before its first run.
  const fuzzing = { ...environment, CARGO_NET_OFFLINE: "true" };
  delete fuzzing.RUSTUP_TOOLCHAIN;
  delete fuzzing.CARGO_ENCODED_RUSTFLAGS;
  // cargo-fuzz adds its own flags to these.
  if (rustflags !== undefined)
    fuzzing.RUSTFLAGS = [environment.RUSTFLAGS, rustflags].filter(Boolean).join(" ");
  return fuzzing;
}

/** Whether libFuzzer's log of a run says that it loaded the target's coverage counters. */
export function instrumented(log) {
  return (
    /INFO: Loaded \d+ modules\s+\(\d+ inline 8-bit counters\)/u.test(log) &&
    !log.includes("Is the code instrumented for coverage?")
  );
}

if (isMainScript(import.meta.url)) {
  const args = process.argv.slice(2);
  admitBuildArguments(args, { values: ["--seconds"] });
  const index = args.findIndex((argument) => argument.startsWith("--seconds"));
  const given = index < 0 ? undefined : (args[index].split("=")[1] ?? args[index + 1]);
  const seconds = given === undefined ? RELEASE_FUZZ_SECONDS : Number(given);
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const { cargo, environment } = resolveRustToolchain(root);
  const fetched = new Map();
  for (const { label, corpus, lockfile, fetch, rustflags, args: run } of fuzzRuns(
    seconds,
    undefined,
    root,
  )) {
    if (!fetched.has(lockfile)) {
      const before = readFileSync(lockfile);
      // The fetch names its nightly toolchain, as the runs do.
      const fetchEnvironment = { ...environment };
      delete fetchEnvironment.RUSTUP_TOOLCHAIN;
      const result = spawnSync(cargo, fetch, {
        cwd: root,
        env: fetchEnvironment,
        stdio: "inherit",
      });
      if (result.error !== undefined) throw result.error;
      if (result.status !== 0) process.exit(result.status ?? 1);
      assertLockfileUnchanged(lockfile, before);
      fetched.set(lockfile, before);
    }
    console.log(`${label}: ${seconds} s`);
    mkdirSync(corpus, { recursive: true });
    const result = spawnSync(cargo, run, {
      cwd: root,
      env: fuzzEnvironment(environment, rustflags),
      stdio: ["ignore", "inherit", "pipe"],
      encoding: "utf8",
      maxBuffer: 512 * 1024 * 1024,
    });
    if (result.error !== undefined) throw result.error;
    process.stderr.write(result.stderr);
    if (result.status !== 0) process.exit(result.status ?? 1);
    if (!instrumented(result.stderr))
      throw new Error(`${label} ran without coverage instrumentation: the run proves nothing.`);
    assertLockfileUnchanged(lockfile, fetched.get(lockfile));
  }
  console.log(`Every fuzz target ran ${seconds} s without a finding.`);
}
