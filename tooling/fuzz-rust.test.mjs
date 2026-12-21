import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  assertLockfileUnchanged,
  FUZZ_INPUT_TIMEOUT_SECONDS,
  FUZZ_TOOLCHAIN,
  fuzzEnvironment,
  fuzzRuns,
  instrumented,
  RELEASE_FUZZ_SECONDS,
} from "./fuzz-rust.mjs";
import { WASM_CATALOG } from "./wasm-modules.mjs";

describe("every fuzz target runs for a recorded time (RUST-18, AUD-035-ARC002)", () => {
  it("runs each target of each fuzz crate with the pinned nightly", () => {
    const runs = fuzzRuns(RELEASE_FUZZ_SECONDS);
    const targets = WASM_CATALOG.fuzzCrates().flatMap(({ targets }) => targets);
    expect(runs).toHaveLength(targets.length);
    expect(targets).toEqual(
      expect.arrayContaining([
        "receivers",
        "scan_page",
        "decode",
        "interpolate",
        "encode",
        "open",
        "recipient",
        "request_head",
      ]),
    );
    for (const { args } of runs) {
      expect(args[0]).toBe(`+${FUZZ_TOOLCHAIN.nightly}`);
      expect(args.at(-2)).toBe(`-max_total_time=${RELEASE_FUZZ_SECONDS}`);
    }
  });

  it.each([0, -1, 1.5, Number.NaN])("refuses a budget of %s seconds", (seconds) => {
    expect(() => fuzzRuns(seconds)).toThrow(/--seconds/u);
  });

  it("starts each target from its corpus and from the committed seeds it has", () => {
    const root = fileURLToPath(new URL("..", import.meta.url));
    const runs = fuzzRuns(RELEASE_FUZZ_SECONDS, undefined, root);
    const decode = runs.find(({ label }) => label.endsWith(": decode"));
    const at = (path) => resolve(root, "packages/recovery-codex32-wasm/fuzz", path);
    expect(decode?.args).toContain(at("corpus/decode"));
    const seeds = decode?.args.indexOf(at("seeds/decode")) ?? -1;
    expect(seeds).toBeGreaterThan(decode?.args.indexOf(decode.corpus) ?? Infinity);
  });

  it("runs with cargo-fuzz's instrumentation flags, never the build's encoded ones", () => {
    const environment = fuzzEnvironment({
      PATH: "/bin",
      RUSTUP_TOOLCHAIN: "1.100.1",
      CARGO_ENCODED_RUSTFLAGS: "--remap-path-prefix=/a=/b",
    });
    expect(environment).toEqual({ PATH: "/bin", CARGO_NET_OFFLINE: "true" });
  });

  it("builds the Envelope targets with curve25519-dalek's serial backend only (AUD-035-BLD007)", () => {
    const runs = fuzzRuns(RELEASE_FUZZ_SECONDS);
    const open = runs.find(({ label }) => label.endsWith(": open"));
    expect(open?.rustflags).toBe('--cfg curve25519_dalek_backend="serial"');
    const envelope = runs.filter(({ label }) => label.startsWith("Gordian Envelope fuzz targets:"));
    expect(envelope.map(({ label }) => label.split(": ")[1])).toEqual(["open", "recipient"]);
    expect(runs.filter(({ rustflags }) => rustflags !== undefined)).toEqual(envelope);
    expect(fuzzEnvironment({ PATH: "/bin" }, open?.rustflags)).toEqual({
      PATH: "/bin",
      CARGO_NET_OFFLINE: "true",
      RUSTFLAGS: '--cfg curve25519_dalek_backend="serial"',
    });
    expect(fuzzEnvironment({ RUSTFLAGS: "-Cdebuginfo=1" }, open?.rustflags).RUSTFLAGS).toBe(
      '-Cdebuginfo=1 --cfg curve25519_dalek_backend="serial"',
    );
  });

  // AUD-036-BLD003: cargo-fuzz has no --locked, so the runner fetches locked and runs offline.
  it("fetches each crate's lockfile locked and fails on a lockfile that a run changed", () => {
    const runs = fuzzRuns(RELEASE_FUZZ_SECONDS);
    for (const { fetch, lockfile } of runs) {
      expect(fetch.slice(0, 3)).toEqual([`+${FUZZ_TOOLCHAIN.nightly}`, "fetch", "--locked"]);
      expect(fetch.at(-1)).toBe(lockfile.replace(/Cargo\.lock$/u, "Cargo.toml"));
    }
    expect(fuzzEnvironment({}).CARGO_NET_OFFLINE).toBe("true");
    const directory = mkdtempSync(join(tmpdir(), "fuzz-lock-"));
    try {
      const lockfile = join(directory, "Cargo.lock");
      writeFileSync(lockfile, "version = 4\n");
      const before = readFileSync(lockfile);
      expect(() => assertLockfileUnchanged(lockfile, before)).not.toThrow();
      writeFileSync(lockfile, "version = 4\n# changed\n");
      expect(() => assertLockfileUnchanged(lockfile, before)).toThrow(/changed during a fuzz run/u);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("gives every input its own timeout (AUD-035-ARC002)", () => {
    for (const { args } of fuzzRuns(RELEASE_FUZZ_SECONDS))
      expect(args.at(-1)).toBe(`-timeout=${FUZZ_INPUT_TIMEOUT_SECONDS}`);
  });

  it("fails a run that loaded no coverage counters", () => {
    expect(
      instrumented("INFO: Loaded 1 modules   (8114 inline 8-bit counters): 8114 [0x1, 0x2)"),
    ).toBe(true);
    expect(
      instrumented(
        "INFO: Loaded 1 modules   (0 inline 8-bit counters)\nWARNING: no interesting inputs were found so far. Is the code instrumented for coverage?",
      ),
    ).toBe(false);
    expect(instrumented("INFO: A corpus is not provided, starting from an empty corpus")).toBe(
      false,
    );
  });
});
