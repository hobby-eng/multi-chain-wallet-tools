import { describe, expect, it } from "vitest";
import { countsByModule, coverageTables, moduleOf } from "./coverage-table.mjs";

/** The four metrics of `lines` and `rest` (each `[covered, count]`), the count under `key`. */
const metrics = (key, lines, rest) =>
  Object.fromEntries(
    Object.entries({ statements: [0, 0], branches: [0, 0], functions: [0, 0], ...rest, lines }).map(
      ([metric, [covered, total]]) => [metric, { covered, [key]: total }],
    ),
  );
/** A json-summary entry, which names the measured count `total`. */
const entry = (lines, rest = {}) => metrics("total", lines, rest);
/** The counts of one module, which name the measured count `measured`. */
const counts = (files, lines, rest = {}) => ({ files, ...metrics("measured", lines, rest) });

describe("coverage tables", () => {
  it("groups files by app, package and tooling, and nothing else", () => {
    expect(moduleOf("apps/key-derivation/src/ui/view.ts")).toBe("apps/key-derivation");
    expect(moduleOf("packages/crypto-core/src/bip39.ts")).toBe("packages/crypto-core");
    expect(moduleOf("tooling/build/x.mjs")).toBe("tooling");
    expect(moduleOf("test/support/x.ts")).toBeUndefined();
    expect(moduleOf("apps/readme.ts")).toBeUndefined();
  });

  it("sums the four metrics per module and refuses files elsewhere", () => {
    const modules = countsByModule(
      {
        total: entry([0, 0]),
        "/r/packages/b/src/x.ts": entry([3, 4], { branches: [1, 2] }),
        "/r/apps/a/src/y.ts": entry([1, 2]),
        "/r/packages/b/src/z.ts": entry([5, 6], { functions: [2, 3] }),
        "/r/tooling/t.mjs": entry([0, 10]),
      },
      "/r",
    );
    expect([...modules.keys()]).toEqual(["apps/a", "packages/b", "tooling"]);
    expect(modules.get("packages/b")).toEqual(
      counts(2, [8, 10], { branches: [1, 2], functions: [2, 3] }),
    );
    expect(() => countsByModule({ "/r/test/x.ts": entry([1, 1]) }, "/r")).toThrow(/outside/u);
  });

  it("totals the apps and packages, and keeps the tooling apart", () => {
    const text = coverageTables(
      new Map([
        ["apps/a", counts(1, [1, 2])],
        ["packages/b", counts(2, [8, 10])],
        ["tooling", counts(1, [0, 10])],
      ]),
    );
    expect(text).toContain("| `apps/a` | 1 | 1 | 2 | 50.00% |");
    expect(text).toContain("| **Apps and packages** | 3 | 9 | 12 | 75.00% |");
    expect(text).toContain("| `tooling` | 1 | 0 | 10 | 0.00% |");
    expect(text.indexOf("**Apps and packages**")).toBeLessThan(text.indexOf("`tooling`"));
  });

  it("rounds to the nearest hundredth, groups thousands and shows a module without lines as —", () => {
    const text = coverageTables(
      new Map([
        ["apps/a", counts(896, [26106, 32932])],
        ["apps/b", counts(3, [1, 3])],
        ["apps/c", counts(3, [2, 3])],
        ["packages/d", counts(1, [0, 0])],
      ]),
    );
    expect(text).toContain("| `apps/a` | 896 | 26,106 | 32,932 | 79.27% |");
    expect(text).toContain("| `apps/b` | 3 | 1 | 3 | 33.33% |");
    expect(text).toContain("| `apps/c` | 3 | 2 | 3 | 66.67% |");
    expect(text).toContain("| `packages/d` | 1 | 0 | 0 | — |");
    expect(text).toContain("| **Apps and packages** | 903 | 26,109 | 32,938 | 79.27% |");
  });

  it("prints the four metrics of the apps and packages and of the tooling first", () => {
    const text = coverageTables(
      new Map([
        [
          "packages/b",
          counts(2, [26106, 32932], {
            statements: [28526, 36673],
            branches: [13440, 19277],
            functions: [6296, 7813],
          }),
        ],
        [
          "tooling",
          counts(1, [2556, 5500], { statements: [1, 3], branches: [2, 3], functions: [0, 0] }),
        ],
      ]),
    );
    expect(text.split("\n").slice(0, 4)).toEqual([
      "| Scope | Lines | Statements | Branches | Functions |",
      "| --- | ---: | ---: | ---: | ---: |",
      "| Apps and packages | 79.27% (26,106 / 32,932) | 77.78% (28,526 / 36,673) | 69.72% (13,440 / 19,277) | 80.58% (6,296 / 7,813) |",
      "| Tooling | 46.47% (2,556 / 5,500) | 33.33% (1 / 3) | 66.67% (2 / 3) | — (0 / 0) |",
    ]);
  });
});
