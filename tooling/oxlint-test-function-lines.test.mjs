import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// CORE-15 in the lint gate (AUD-039-ARC001): the length limits count lines of code only, test
// files included, and the function limit leaves out only describe() groups. Each case runs the
// pinned oxlint on fixture files, with the plugin of tooling/oxlint-test-function-lines.mjs.

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const OXLINT = join(ROOT, "node_modules", "oxlint", "bin", "oxlint");
const PLUGIN = "tooling/oxlint-test-function-lines.mjs";
const RULE = "ckd/max-lines-per-test-function";

/**
 * The findings of the length rules of oxlint over `files` (path → text) with `config` (an object,
 * or the text of a configuration file), written to a new folder with the plugin at its place.
 */
function lint(files, config) {
  const folder = mkdtempSync(join(tmpdir(), "wallet-tools-oxlint-"));
  try {
    mkdirSync(join(folder, "tooling"));
    copyFileSync(join(ROOT, PLUGIN), join(folder, PLUGIN));
    writeFileSync(
      join(folder, ".oxlintrc.json"),
      typeof config === "string" ? config : JSON.stringify(config),
    );
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(folder, path)), { recursive: true });
      writeFileSync(join(folder, path), text);
    }
    const run = spawnSync(
      process.execPath,
      [OXLINT, "-c", ".oxlintrc.json", "-f", "json", ...Object.keys(files)],
      { cwd: folder, encoding: "utf8" },
    );
    if (run.error !== undefined) throw run.error;
    const { diagnostics } = JSON.parse(run.stdout);
    return diagnostics
      .filter(({ code }) => /max-lines/u.test(code))
      .map(({ filename, code, message, labels }) => ({
        file: filename,
        line: labels[0]?.span.line,
        rule: code,
        message,
      }))
      .sort((left, right) => left.file.localeCompare(right.file) || left.line - right.line);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** A configuration with the plugin's rule at `max`, and the built-in rule beside it if asked. */
function pluginConfig(max, builtIn = false) {
  return {
    plugins: ["eslint"],
    jsPlugins: [`./${PLUGIN}`],
    categories: {},
    rules: {
      [RULE]: ["error", { max }],
      ...(builtIn
        ? {
            "max-lines-per-function": ["error", { max, skipBlankLines: true, skipComments: true }],
          }
        : {}),
    },
  };
}

/** Functions of a test file around a limit of four lines of code. */
const FIXTURE = `import { beforeAll, describe as group, expect, it } from "vitest";

group("a group longer than the limit", () => {
  it("a test within the limit, its comments and blank lines left out", () => {
    const a = 1;
    // A comment line.

    /* A block
       comment. */
    expect(a).toBe(1);
  });
  it("a test over the limit", () => {
    const a = 1;
    const b = 2;
    expect(a + b).toBe(3);
  });
});

describe.each([1])("a group %s by another form of describe", () => {
  const a = 1;
  const b = 2;
  const c = 3;
});

beforeAll(() => {
  const a = 1;
  const b = 2;
  const c = 3;
});

function helper() {
  const a = 1;
  const b = 2;
  return a + b;
}
`;

describe("the function limit of test files", () => {
  it("counts every function of a test file but a describe() group, by lines of code", () => {
    expect(lint({ "a.test.ts": FIXTURE }, pluginConfig(4))).toEqual([
      expect.objectContaining({
        line: 12,
        rule: "ckd(max-lines-per-test-function)",
        message:
          "The it() callback has too many lines of code (5). Maximum allowed is 4 (CORE-15).",
      }),
      expect.objectContaining({
        line: 25,
        message: expect.stringMatching(/^The beforeAll\(\) callback has too many .* \(5\)/u),
      }),
      expect.objectContaining({
        line: 31,
        message: expect.stringMatching(/^The function helper has too many .* \(5\)/u),
      }),
    ]);
  });

  it("counts a test function as oxlint's max-lines-per-function does, which also counts the groups", () => {
    const found = lint({ "a.test.ts": FIXTURE }, pluginConfig(4, true));
    const counts = (rule) =>
      found
        .filter((diagnostic) => diagnostic.rule.includes(rule))
        .map(({ line, message }) => [line, Number(/\((\d+)\)/u.exec(message)?.[1])]);
    expect(counts("max-lines-per-test-function")).toEqual([
      [12, 5],
      [25, 5],
      [31, 5],
    ]);
    // The built-in rule names the same functions with the same counts, and the two groups too.
    expect(counts("eslint(max-lines-per-function)")).toEqual([
      [3, 11],
      [12, 5],
      [19, 5],
      [25, 5],
      [31, 5],
    ]);
  });

  it("gives the same counts after an edit of comments and blank lines only", () => {
    const commented = FIXTURE.replaceAll(
      "  const b = 2;\n",
      "  const b = 2;\n\n  // An explanation that adds no code.\n  /** Nor does a doc comment. */\n",
    );
    const messages = (text) =>
      lint({ "a.test.ts": text }, pluginConfig(4)).map(({ message }) => message);
    expect(messages(commented)).toEqual(messages(FIXTURE));
    expect(messages(FIXTURE)).toHaveLength(3);
  });

  it("takes an exception written at the place with its reason", () => {
    const excepted = FIXTURE.replace(
      '  it("a test over the limit"',
      `  // oxlint-disable-next-line ${RULE} -- fixture: one table of cases reads best whole\n  it("a test over the limit"`,
    );
    expect(lint({ "a.test.ts": excepted }, pluginConfig(4)).map(({ line }) => line)).toEqual([
      26, 32,
    ]);
  });
});

/** `count` lines of code of a test file in three-line tests, after its import. */
function testLines(count) {
  const tests = Array.from(
    { length: count / 3 },
    (_, index) => `it("case ${index}", () => {\n  expect(${index}).toBe(${index});\n});`,
  );
  return `import { expect, it } from "vitest";\n${tests.join("\n")}\n`;
}

/** `count` lines of code of a module, each a constant, and as many comment and blank lines. */
function commentedModule(count) {
  return Array.from(
    { length: count },
    (_, index) => `// The value ${index}.\n\nexport const VALUE_${index} = ${index};`,
  ).join("\n");
}

describe("the repository's length gate", () => {
  /** The findings of the repository's .oxlintrc.json over `files`. */
  function lengths(files) {
    const config = readFileSync(join(ROOT, ".oxlintrc.json"), "utf8");
    return lint(files, config);
  }

  it("holds a test file to 800 lines of code and leaves out its comments and blank lines", () => {
    expect(
      lengths({
        // 1 + 801 lines of code.
        "apps/demo/tests/long.test.ts": testLines(801),
        // 1 + 798 lines of code, beside 266 comment lines and 266 blank lines.
        "apps/demo/tests/commented.test.ts": testLines(798).replaceAll(
          "\nit(",
          "\n\n// A comment line.\nit(",
        ),
      }),
    ).toEqual([
      expect.objectContaining({
        file: "apps/demo/tests/long.test.ts",
        message: "File has too many lines (802).",
      }),
    ]);
  });

  it("leaves the comments and blank lines of a module out of its 800 lines", () => {
    expect(lengths({ "packages/demo/src/values.ts": commentedModule(800) })).toEqual([]);
    expect(lengths({ "packages/demo/src/values.ts": commentedModule(801) })).toEqual([
      expect.objectContaining({ message: "File has too many lines (801)." }),
    ]);
  });

  it("holds the functions of a test file to 150 lines of code, a describe() group excepted", () => {
    const body = Array.from({ length: 150 }, (_, index) => `    expect(${index}).toBe(${index});`);
    const file = [
      'import { describe, expect, it } from "vitest";',
      'describe("a group", () => {',
      '  it("a test of 152 lines", () => {',
      ...body,
      "  });",
      "});",
      "",
    ].join("\n");
    expect(lengths({ "apps/demo/tests/group.test.ts": file })).toEqual([
      expect.objectContaining({
        line: 3,
        rule: "ckd(max-lines-per-test-function)",
        message:
          "The it() callback has too many lines of code (152). Maximum allowed is 150 (CORE-15).",
      }),
    ]);
  });
});
