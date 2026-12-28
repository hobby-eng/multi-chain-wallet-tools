import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ACCEPTED_RUSTSEC, rustsecMatrix } from "./rustsec-accepted.mjs";
import { WASM_CATALOG } from "./wasm-modules.mjs";
import { entry, parseWorkflowYaml, text, workflowJobs } from "./workflow-yaml.mjs";
import { byCodeUnits } from "./code-unit-order.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const SECTION = "## Accepted RustSec advisories";
// The RustSec job's only inputs: the lockfile and the accepted list of the matrix entry.
const AUDIT_INPUTS = {
  createIssues: "false",
  file: "${{ matrix.lockfile }}",
  ignore: "${{ matrix.ignore }}",
};
// Folders that hold no file of the repository's own: installed, built or fetched.
const NOT_SOURCE = new Set([
  ".git",
  ".pnpm-store",
  "node_modules",
  "target",
  "dist",
  "test-results",
]);

/**
 * The advisory IDs that SECURITY_AUDIT.md accepts, per lockfile: each `###` heading of its section
 * names lockfiles in backticks, and each bullet under it names advisories and holds "Accepted:".
 */
function recordedAdvisories(markdown) {
  const start = markdown.indexOf(`\n${SECTION}\n`);
  expect(start, `SECURITY_AUDIT.md has no section "${SECTION}"`).toBeGreaterThan(0);
  const rest = markdown.slice(start + SECTION.length + 2);
  const section = rest.slice(0, rest.search(/^## /mu));
  const byLock = {};
  let locks = [];
  for (const line of section.split("\n")) {
    if (line.startsWith("### ")) {
      locks = [...line.matchAll(/`([^`]+\/Cargo\.lock)`/gu)].map(([, path]) => path);
      expect(locks.length, line).toBeGreaterThan(0);
    } else if (line.startsWith("- ")) {
      expect(locks.length, `a bullet before any lockfile heading: ${line}`).toBeGreaterThan(0);
      expect(line, "every accepted advisory says why").toContain("Accepted:");
      const ids = line.slice(0, line.indexOf("Accepted:")).match(/RUSTSEC-\d{4}-\d{4}/gu) ?? [];
      expect(ids.length, line).toBeGreaterThan(0);
      for (const lock of locks) (byLock[lock] ??= []).push(...ids);
    }
  }
  return byLock;
}

/** The `with:` inputs of every step, in any workflow, that runs the RustSec action. */
function rustsecActionInputs() {
  const folder = join(root, ".github/workflows");
  return readdirSync(folder)
    .filter((name) => name.endsWith(".yml"))
    .flatMap((name) =>
      workflowJobs(parseWorkflowYaml(readFileSync(join(folder, name)))).flatMap(
        ({ steps }) => steps,
      ),
    )
    .filter((step) => text(entry(step, "uses"))?.startsWith("actions-rust-lang/audit@"))
    .map((step) =>
      Object.fromEntries(
        [...(entry(step, "with")?.entries ?? [])].map(([key, { value }]) => [key, text(value)]),
      ),
    );
}

/** The paths, from the repository root, of every file named audit.toml outside NOT_SOURCE. */
function auditConfigFiles(folder = root) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((item) => {
    if (item.isDirectory())
      return NOT_SOURCE.has(item.name) ? [] : auditConfigFiles(join(folder, item.name));
    return item.name === "audit.toml" ? [join(folder, item.name).slice(root.length)] : [];
  });
}

const sorted = (record) =>
  Object.fromEntries(
    Object.entries(record)
      .map(([lock, ids]) => [lock, [...ids].sort(byCodeUnits)])
      .sort(([a], [b]) => a.localeCompare(b)),
  );

describe("the RustSec advisories the audit job ignores", () => {
  it("are exactly those SECURITY_AUDIT.md accepts, lockfile by lockfile", () => {
    const markdown = readFileSync(new URL("../docs/SECURITY_AUDIT.md", import.meta.url), "utf8");
    expect(sorted(recordedAdvisories(markdown))).toEqual(sorted(ACCEPTED_RUSTSEC));
  });

  it("go to the job as each lockfile's ignore input, and no other lockfile ignores any", () => {
    const { include } = rustsecMatrix(WASM_CATALOG.lockedCrates());
    expect(include.map(({ lockfile }) => lockfile)).toEqual(
      WASM_CATALOG.lockedCrates().map(({ lockPath }) => lockPath),
    );
    // The fuzz crates' lockfiles reach the job too (AUD-035-BLD007).
    for (const { lockPath } of WASM_CATALOG.fuzzCrates())
      expect(include.map(({ lockfile }) => lockfile)).toContain(lockPath);
    for (const { lockfile, ignore } of include)
      expect(ignore === "" ? [] : ignore.split(","), lockfile).toEqual(
        ACCEPTED_RUSTSEC[lockfile] ?? [],
      );
  });

  it("reach cargo-audit only through the action's ignore input of the matrix entry", () => {
    // A literal ID here, or a dropped input, would ignore an advisory that no record accepts.
    expect(rustsecActionInputs()).toEqual([AUDIT_INPUTS]);
    // cargo-audit also reads an audit.toml (its working directory's .cargo/audit.toml).
    expect(auditConfigFiles()).toEqual([]);
  });

  it("refuses an accepted lockfile that no crate has", () => {
    // The whole catalog is admitted; without one accepted lockfile's crate, its list is refused.
    expect(() => rustsecMatrix(WASM_CATALOG.lockedCrates())).not.toThrow();
    const crates = WASM_CATALOG.lockedCrates().filter(
      ({ lockPath }) => lockPath !== "packages/recovery-envelope-wasm/rust/Cargo.lock",
    );
    expect(() => rustsecMatrix(crates)).toThrow(
      "Accepted RustSec advisories name a lockfile of no crate: packages/recovery-envelope-wasm/rust/Cargo.lock.",
    );
  });

  it("names each advisory once per lockfile, in RustSec's ID form", () => {
    for (const [lock, ids] of Object.entries(ACCEPTED_RUSTSEC)) {
      expect(new Set(ids).size, lock).toBe(ids.length);
      for (const id of ids) expect(id, lock).toMatch(/^RUSTSEC-\d{4}-\d{4}$/u);
    }
  });

  it("start on a change of any lockfile or manifest the catalog lists, fuzz crates included", () => {
    const workflow = readFileSync(
      new URL("../.github/workflows/audit.yml", import.meta.url),
      "utf8",
    );
    for (const trigger of ["push", "pull_request"]) {
      const block = new RegExp(
        `^  ${trigger}:\\n    paths:\\n((?:      - "[^"]+"\\n)+)`,
        "mu",
      ).exec(workflow);
      expect(block, trigger).not.toBeNull();
      const globs = [...(block?.[1] ?? "").matchAll(/"([^"]+)"/gu)].map(
        ([, glob]) =>
          new RegExp(
            `^${glob
              .replace(/[.+?^${}()|[\]\\]/gu, "\\$&")
              .replaceAll("**", "\u0000")
              .replaceAll("*", "[^/]*")
              .replaceAll("\u0000", ".*")}$`,
            "u",
          ),
      );
      for (const { manifestPath, lockPath } of WASM_CATALOG.lockedCrates())
        for (const path of [manifestPath, lockPath])
          expect(
            globs.some((glob) => glob.test(path)),
            `${trigger} ${path}`,
          ).toBe(true);
    }
  });
});
