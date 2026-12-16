import { existsSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertPlantedWarningFound,
  clippyArguments,
  PLANTED_CRATE,
  plantedChecks,
  rustChecks,
} from "./check-rust.mjs";
import { WASM_CATALOG } from "./wasm-modules.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const crates = WASM_CATALOG.lockedCrates();

describe("every crate carries the guide's lints and is checked (RUST-01, RUST-02, AUD-035-ARC001)", () => {
  it.each(crates.map(({ manifestPath }) => [manifestPath]))(
    "%s has the lints table and clippy.toml",
    (manifestPath) => {
      const manifest = read(manifestPath);
      expect(manifest).toMatch(/^\[lints\.rust\]\nunsafe_code = "forbid"$/mu);
      for (const lint of [
        "unwrap_used",
        "expect_used",
        "panic",
        "too_many_lines",
        "mod_module_files",
        "undocumented_unsafe_blocks",
      ])
        expect(manifest).toMatch(new RegExp(`^${lint} = "deny"$`, "mu"));
      expect(manifest).toMatch(/^all = \{ level = "deny", priority = -1 \}$/mu);
      const clippy = new URL(`../${dirname(manifestPath)}/clippy.toml`, import.meta.url);
      expect(existsSync(clippy)).toBe(true);
      expect(readFileSync(clippy, "utf8")).toMatch(/^too-many-lines-threshold = 150$/mu);
    },
  );

  it("runs rustfmt and Clippy with warnings refused for every crate, fuzz crates included", () => {
    const checks = rustChecks();
    for (const { manifestPath } of crates) {
      expect(checks).toContainEqual(
        expect.objectContaining({ args: ["fmt", "--check", "--manifest-path", manifestPath] }),
      );
      expect(checks).toContainEqual(
        expect.objectContaining({
          args: [
            "clippy",
            "--locked",
            "--all-targets",
            "--manifest-path",
            manifestPath,
            "--",
            "-D",
            "warnings",
          ],
        }),
      );
    }
    expect(crates.map(({ manifestPath }) => manifestPath)).toContain(
      "packages/zcash-orchard-wasm/fuzz/Cargo.toml",
    );
    const targets = (manifestPath) =>
      checks
        .filter(({ args }) => args.includes(manifestPath) && args.includes("--target"))
        .map(({ args }) => args[args.indexOf("--target") + 1]);
    expect(targets("apps/key-derivation/launcher/Cargo.toml")).toHaveLength(5);
    expect(targets("packages/dash-shielded-wasm/rust/Cargo.toml")).toEqual([
      "wasm32-unknown-unknown",
    ]);
    expect(targets("packages/recovery-envelope-wasm/rust/Cargo.toml")).toEqual([]);
    // Every target lints the tests and examples too, wasm32 included (AUD-036-ARC001).
    const targeted = checks.filter(({ args }) => args.includes("--target"));
    expect(targeted.length).toBeGreaterThan(0);
    for (const { args } of targeted) expect(args).toContain("--all-targets");
  });
});

describe("the gate refuses a warning in test code only wasm32 compiles (AUD-036-ARC001)", () => {
  it("checks the planted crate with the arguments of a wasm32 row, then without its tests", () => {
    const [row, withoutTests] = plantedChecks();
    expect(row).toEqual({
      args: clippyArguments(PLANTED_CRATE, "wasm32-unknown-unknown"),
      refused: true,
    });
    const moduleRow = rustChecks().find(
      ({ args }) =>
        args.includes("packages/dash-shielded-wasm/rust/Cargo.toml") && args.includes("--target"),
    );
    expect(row.args.map((arg) => (arg === PLANTED_CRATE ? "<crate>" : arg))).toEqual(
      moduleRow.args.map((arg) =>
        arg === "packages/dash-shielded-wasm/rust/Cargo.toml" ? "<crate>" : arg,
      ),
    );
    expect(withoutTests).toEqual({
      args: row.args.filter((arg) => arg !== "--all-targets"),
      refused: false,
    });
    const source = read("tooling/fixtures/clippy-cross-target/src/lib.rs");
    expect(source).toMatch(/^#\[cfg\(all\(test, target_arch = "wasm32"\)\)\]$/mu);
    expect(source).toMatch(/^ {8}return super::answer\(\);$/mu);
  });

  const outcomes = (first, second) => {
    const answers = [first, second];
    return () => answers.shift();
  };
  const FOUND = { status: 101, stderr: "error: unneeded `return` statement\n#needless_return" };
  const CLEAN = { status: 0, stderr: "" };

  it("passes when the wasm32 row refuses the planted warning and the crate is clean without tests", () => {
    expect(() => assertPlantedWarningFound(process.cwd(), outcomes(FOUND, CLEAN))).not.toThrow();
  });

  it.each([
    ["the wasm32 row passes", CLEAN, CLEAN, /did not report needless_return/u],
    [
      "the row fails for another reason",
      { status: 101, stderr: "error[E0463]" },
      CLEAN,
      /did not report/u,
    ],
    [
      "the crate fails without its tests",
      FOUND,
      FOUND,
      /refused the planted crate without its tests/u,
    ],
  ])("throws when %s", (_case, first, second, message) => {
    expect(() => assertPlantedWarningFound(process.cwd(), outcomes(first, second))).toThrow(
      message,
    );
  });
});
