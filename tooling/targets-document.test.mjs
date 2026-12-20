import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { clippyTargets } from "./check-rust.mjs";
import { RELEASE_FUZZ_SECONDS } from "./fuzz-rust.mjs";
import { LAUNCHER_PLATFORMS } from "./key-derivation-launchers.mjs";
import { RUST_TEST_PROFILES, rustTestRuns } from "./test-rust.mjs";
import { WASM_MANIFEST_PATH } from "./verify-wasm-integrity.mjs";
import { WASM_CATALOG } from "./wasm-modules.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const release = read(".github/workflows/release.yml");

/** The cells of every table row of docs/audits/TARGETS.md, padding left out. */
const rows = read("docs/audits/TARGETS.md")
  .split("\n")
  .filter((line) => line.startsWith("|") && !/^\|[\s|-]+\|$/u.test(line))
  .map((line) =>
    line
      .slice(1, -1)
      .split("|")
      .map((cell) => cell.trim()),
  );
const row = (...cells) =>
  rows.find((candidate) => cells.every((cell, index) => candidate[index] === cell));

describe("docs/audits/TARGETS.md is what the repository builds, runs and fuzzes (AUD-035-DOC001)", () => {
  it("names every crate with its manifest", () => {
    for (const { label, manifestPath } of WASM_CATALOG.nativeCrates())
      expect(row(label, `\`${manifestPath}\``), label).toBeDefined();
  });

  it("names every executable target on the runner that the release workflow starts it on", () => {
    const runners = [...release.matchAll(/^ {10}- ((?:ubuntu|windows|macos)-[\w.-]+)$/gmu)].map(
      ([, runner]) => `\`${runner}\``,
    );
    for (const { target } of Object.values(LAUNCHER_PLATFORMS)) {
      const found = row("Executable Key Derivation Tool", `\`${target}\``);
      expect(found, target).toBeDefined();
      expect(runners).toContain(found?.[2]);
    }
  });

  it("names the profiles in which the Rust tests run, as test-rust.mjs runs them (AUD-035-DOC001)", () => {
    const host = row(
      "The four WebAssembly modules",
      `\`x86_64-unknown-linux-gnu\`, ${RUST_TEST_PROFILES.join(" and ")}`,
    );
    expect(host).toBeDefined();
    const modules = WASM_CATALOG.firstParty();
    const released = rustTestRuns()
      .filter((args) => args.includes("--release"))
      .map((args) => args[2]);
    expect(released.toSorted()).toEqual(
      modules.map(({ manifestPath }) => resolve(".", manifestPath)).toSorted(),
    );
  });

  it("names every fuzz target with the release budget", () => {
    const names = WASM_CATALOG.fuzzCrates().flatMap(({ fuzzDirectory, targets }) =>
      targets.map((name) => [`\`${fuzzDirectory}\``, `\`${name}\``]),
    );
    for (const [directory, name] of names) {
      const found = row(directory, name);
      expect(found, name).toBeDefined();
      expect(found?.[3]).toBe(`${RELEASE_FUZZ_SECONDS} s`);
    }
    expect(rows.filter((cells) => /^\d+ s$/u.test(cells.at(-1) ?? ""))).toHaveLength(names.length);
  });

  // AUD-039-DOC003: the record the integrity check reads, and the module wasm32 Clippy leaves out.
  it("names the WASM integrity record and the module that wasm32 Clippy leaves out", () => {
    const wasm32 = rows.find((cells) => cells[0] === "`wasm32-unknown-unknown`");
    expect(wasm32?.[5]).toContain(`\`${WASM_MANIFEST_PATH}\``);
    const unlinted = WASM_CATALOG.firstParty().filter(
      ({ manifestPath }) => clippyTargets(manifestPath).length === 0,
    );
    expect(unlinted.map(({ label }) => label)).toEqual(["Gordian Envelope WASM"]);
    expect(row("The four WebAssembly modules", "`wasm32-unknown-unknown`, release")?.[3]).toBe(
      "`pnpm check:rust`, except the Envelope module (Gaps)",
    );
  });
});

// AUD-036-DOC001: each target of the matrix has its platform properties.
describe("docs/audits/TARGETS.md gives each target its platform properties", () => {
  it("has one complete properties row for every target the matrix names", () => {
    const triples = new Set(
      rows
        .flatMap(([, target]) => [...(target ?? "").matchAll(/`([a-z0-9_]+-[a-z0-9_-]+)`/gu)])
        .map(([, triple]) => triple),
    );
    expect(triples.size).toBeGreaterThanOrEqual(6);
    for (const triple of triples) {
      const properties = rows.find((cells) => cells[0] === `\`${triple}\`` && cells.length === 7);
      expect(properties, triple).toBeDefined();
      expect(
        properties?.every((cell) => cell !== ""),
        triple,
      ).toBe(true);
    }
  });
});
