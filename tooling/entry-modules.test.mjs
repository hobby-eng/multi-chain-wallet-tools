// The entry module of every bundle of the tool builds (tooling/entry-modules.mjs): every top-level
// page starts its tool only behind the framing guard, every entry that can fetch in a Dash build
// installs the fetch allowlist first, and no build script names an entry of its own.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BUILD_PROFILES, getToolBuild, profileToolIds } from "./build-profiles.mjs";
import { activityViewerEntry } from "./activity-viewer-composition.mjs";
import { discoveryNetworkWorkerEntry } from "./discovery-composition.mjs";
import { assertEntryModule, browserEntry, TOOL_ENTRIES } from "./entry-modules.mjs";
import { parseKeyDerivationFeatures } from "./key-derivation-features.mjs";
import { parseToolFeatureOptions } from "./tool-feature-options.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const GUARD = 'import { startsOnlyAtTopLevel } from "@ckd/ui/top-level-guard.js";';
const ALLOWLIST = 'import "@ckd/network-boundary/build-fetch-allowlist.js";';
const page = { place: "page" };
const fetchingPage = { place: "page", fetches: true };
/** A build context at /repo, with Dash or without. */
const build = (dash) => ({
  root: "/repo",
  options: { hasCoin: (coin) => dash && coin === "dash" },
});

/** The selection `args` of `toolId` in `profile`, as its build script parses it. */
function selection(toolId, profile, args) {
  return toolId === "key-derivation"
    ? parseKeyDerivationFeatures(profile, args)
    : parseToolFeatureOptions(toolId, profile, args);
}

/** Each edition's canonical build, and in the Multi-Chain Edition one without Dash and one of Dash only. */
function selections(profile) {
  return profile.id === "multi-chain" ? [[], ["--coins=bitcoin"], ["--coins=dash"]] : [[]];
}

const NOT_SCRIPTS = new Set(["fixtures", "node_modules", "dist", "target"]);

/** The scripts below `directory` (from the repository root), without tests, fixtures and output. */
function scripts(directory) {
  return readdirSync(resolve(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return NOT_SCRIPTS.has(entry.name) ? [] : scripts(path);
    return entry.name.endsWith(".mjs") && !entry.name.endsWith(".test.mjs") ? [path] : [];
  });
}

describe("the entry modules of the tool builds", () => {
  it("declares the entries of exactly the tools of both editions", () => {
    const tools = new Set(Object.values(BUILD_PROFILES).flatMap(profileToolIds));
    expect(new Set(Object.keys(TOOL_ENTRIES))).toEqual(tools);
  });

  it.each(Object.values(BUILD_PROFILES).map((profile) => [profile.id, profile]))(
    "admits every entry of every %s build",
    (_id, profile) => {
      for (const toolId of profileToolIds(profile))
        for (const args of selections(profile)) {
          const context = { root, profile, options: selection(toolId, profile, args) };
          for (const name of Object.keys(TOOL_ENTRIES[toolId])) {
            const entry = browserEntry(context, toolId, name);
            expect(
              entry.stdin?.contents ?? entry.entryPoints?.[0],
              `${toolId} ${name}`,
            ).toBeTruthy();
          }
        }
    },
  );

  it("takes every bundle entry of the tool builds from browserEntry", () => {
    const builders = new Set(
      Object.values(BUILD_PROFILES).flatMap((profile) =>
        profileToolIds(profile).map((toolId) => getToolBuild(profile, toolId).buildScript),
      ),
    );
    const bundlers = [
      ...builders,
      ...["apps", "tooling"]
        .flatMap(scripts)
        .filter((path) => readFileSync(resolve(root, path), "utf8").includes("...BROWSER_BUNDLE")),
    ].map((path) => relative(root, resolve(root, path)));
    expect(bundlers).toContain("tooling/recovery-worker-bundle.mjs");
    for (const bundler of new Set(bundlers))
      expect(readFileSync(resolve(root, bundler), "utf8"), bundler).not.toMatch(
        /\b(?:stdin|entryPoints)\s*:/u,
      );
  });

  it("refuses an entry name that no tool declares", () => {
    const profile = BUILD_PROFILES["multi-chain"];
    const context = { root, profile, options: selection("activity-viewer", profile, []) };
    expect(() => browserEntry(context, "activity-viewer", "app")).toThrow(/declares no entry/u);
  });
});

describe("what an entry's place requires", () => {
  it("admits a page that starts its tool behind the guard after declarations of literal values", () => {
    const entry = `${GUARD}
import { startTool } from "./tool.js";
declare const __LIMIT__: number;
const LIMIT = 268_435_456;
const SHARE = -0.5;
const LABELS: Readonly<Record<string, readonly string[]>> = { first: ["a (b)", 'it\\'s'], "second key": [] };
const FLAGS = [true, false, null, [1e7, { nested: "x" }]];
function required(selector: string): Element | null { return document.querySelector(selector); }
async function later(): Promise<void> { await startTool(); }
if (startsOnlyAtTopLevel()) startTool();`;
    expect(() => assertEntryModule(entry, page, build(true), "page")).not.toThrow();
  });

  it("refuses a page without the guard, or that starts its tool another way", () => {
    for (const entry of [
      'import { startTool } from "./tool.js";\nstartTool();',
      `${GUARD}\nimport { startTool } from "./tool.js";\nstartTool();`,
      `${GUARD}\nimport { startTool } from "./tool.js";\nif (startsOnlyAtTopLevel()) startTool();\nstartTool();`,
      `${GUARD}\nimport { startTool } from "./tool.js";\nif (startsOnlyAtTopLevel()) startTool();\nif (startsOnlyAtTopLevel()) startTool();`,
      `import { startsOnlyAtTopLevel } from "./other-guard.js";\nif (startsOnlyAtTopLevel()) start();`,
      // The guard reads the global document itself; an entry cannot hand it one of its own.
      `${GUARD}\nimport { startTool } from "./tool.js";\nconst document = { defaultView: null };\nif (startsOnlyAtTopLevel(document)) startTool();`,
    ])
      expect(() => assertEntryModule(entry, page, build(false), "page"), entry).toThrow(
        /framing guard|top-level-guard\.ts|start its tool once/u,
      );
  });

  it("refuses a guard with an else branch, which would start something inside a frame", () => {
    for (const start of [
      "if (startsOnlyAtTopLevel()) startTool(); else startTool();",
      "if (startsOnlyAtTopLevel()) { startTool(); } else { startTool(); }",
    ])
      expect(
        () =>
          assertEntryModule(
            `${GUARD}\nimport { startTool } from "./tool.js";\n${start}`,
            page,
            build(false),
            "page",
          ),
        start,
      ).toThrow(/else branch/u);
  });

  it("refuses a page that runs code before its guard", () => {
    for (const before of [
      "const view = startTool();",
      "const view = new Tool();",
      "const view = await startTool();",
      "const view = tool?.();",
      "const view = tag`text`;",
      "const label = `${startTool()}`;",
      "startTool();",
      "class Widget {}",
    ])
      expect(
        () =>
          assertEntryModule(
            `${GUARD}\nimport { startTool, tool, tag, Tool } from "./tool.js";\n${before}\nif (startsOnlyAtTopLevel()) startTool();`,
            page,
            build(false),
            "page",
          ),
        before,
      ).toThrow(/runs code before its framing guard/u);
  });

  it("refuses a page with a bare import before its guard, the fetch allowlist's alone admitted", () => {
    const start = "if (startsOnlyAtTopLevel()) startTool();";
    // A module imported for what it does runs before the guard, inside another page's frame too.
    for (const bare of ['import "./autostart.js";', 'import "@ckd/ui/self-starting-panel.js";'])
      expect(
        () =>
          assertEntryModule(
            `${GUARD}\n${bare}\nimport { startTool } from "./tool.js";\n${start}`,
            page,
            build(false),
            "page",
          ),
        bare,
      ).toThrow(/runs code before its framing guard: import ".*";/u);
    expect(() =>
      assertEntryModule(
        `${ALLOWLIST}\n${GUARD}\nimport { startTool } from "./tool.js";\n${start}`,
        fetchingPage,
        build(true),
        "page",
      ),
    ).not.toThrow();
  });

  it("refuses a bare import with an attributes clause, and a look-alike of the allowlist's path", () => {
    const start = "if (startsOnlyAtTopLevel()) startTool();";
    const lookAlikes = [
      'import "./vendor/@ckd/network-boundary/build-fetch-allowlist.js";',
      'import "evil-pkg/packages/network-boundary/src/build-fetch-allowlist.ts";',
      'import "/elsewhere/packages/network-boundary/src/build-fetch-allowlist.ts";',
      `${ALLOWLIST.slice(0, -1)} with { type: "js" };`,
    ];
    for (const bare of ['import "./autostart.js" with {};', ...lookAlikes]) {
      const entry = `${GUARD}\n${bare}\nimport { startTool } from "./tool.js";\n${start}`;
      expect(() => assertEntryModule(entry, page, build(false), "page"), bare).toThrow(
        /runs code before its framing guard: import ".*"/u,
      );
    }
    for (const bare of lookAlikes)
      expect(
        () => assertEntryModule(`${bare}\n${GUARD}\n${start}`, fetchingPage, build(true), "page"),
        bare,
      ).toThrow(/fetch allowlist with its first import/u);
  });

  it("requires the fetch allowlist as the first import of an entry that can fetch in a Dash build", () => {
    const guarded = `${GUARD}\nif (startsOnlyAtTopLevel()) start();`;
    expect(() =>
      assertEntryModule(`${ALLOWLIST}\n${guarded}`, fetchingPage, build(true), "page"),
    ).not.toThrow();
    expect(() =>
      assertEntryModule(
        'import "/repo/packages/network-boundary/src/build-fetch-allowlist.ts";\nstart();',
        { place: "worker", fetches: true },
        build(true),
        "worker",
      ),
    ).not.toThrow();
    for (const entry of [guarded, `${GUARD}\n${ALLOWLIST}\nif (startsOnlyAtTopLevel()) start();`])
      expect(() => assertEntryModule(entry, fetchingPage, build(true), "page"), entry).toThrow(
        /fetch allowlist with its first import/u,
      );
    // A build without Dash pins its origins in its CSP and needs no allowlist.
    expect(() => assertEntryModule(guarded, fetchingPage, build(false), "page")).not.toThrow();
  });

  it("takes no guard in a frame or a worker", () => {
    for (const place of ["frame", "worker"])
      expect(() =>
        assertEntryModule(
          'import { start } from "./tool.js";\nstart();',
          { place },
          build(true),
          place,
        ),
      ).not.toThrow();
  });
});

describe("how an entry's imports are read", () => {
  it("reads each specifier as the string it spells, under a checkout path of any characters", () => {
    // A build with Dash: both generated entries that can fetch import the allowlist by its path.
    const options = { hasCoin: (coin) => coin === "dash", has: () => false, coins: ["dash"] };
    for (const root of [
      "/home/сергей/repo",
      "/home/user/日本/repo",
      "/home/user/a\\b/repo",
      "/home/josé/repo",
      "/home/user/naïve\u00a0café/repo",
      "/home/user/😀/repo",
      "/home/user/𠜎/repo",
    ]) {
      const context = { root, options };
      expect(
        () => assertEntryModule(activityViewerEntry(root, options), fetchingPage, context, "page"),
        root,
      ).not.toThrow();
      expect(
        () =>
          assertEntryModule(
            discoveryNetworkWorkerEntry(root, options),
            { place: "worker", fetches: true },
            context,
            "worker",
          ),
        root,
      ).not.toThrow();
    }
  });

  it("admits every generated entry of both editions under a checkout path of other characters", () => {
    for (const other of [
      "/home/josé/repo",
      "/home/user/naïve\u00a0café/repo",
      "/home/user/😀/repo",
    ])
      for (const profile of Object.values(BUILD_PROFILES))
        for (const toolId of profileToolIds(profile))
          for (const [name, declared] of Object.entries(TOOL_ENTRIES[toolId])) {
            const context = { root: other, profile, options: selection(toolId, profile, []) };
            const { source } = declared.entry(context);
            if (source === undefined) continue;
            expect(
              () => assertEntryModule(source, declared, context, name),
              `${other} ${profile.id} ${toolId} ${name}`,
            ).not.toThrow();
          }
  });

  it("counts every import without a from clause as a bare import, a specifier with a quote included", () => {
    const start = "if (startsOnlyAtTopLevel()) startTool();";
    // esbuild prints this specifier in single quotes, since it holds a double quote.
    for (const bare of [`import './auto"start.js';`, `import "./auto\\"start.js";`])
      expect(
        () =>
          assertEntryModule(
            `${GUARD}\n${bare}\nimport { startTool } from "./tool.js";\n${start}`,
            page,
            build(false),
            "page",
          ),
        bare,
      ).toThrow(/runs code before its framing guard: import /u);
  });

  it("refuses a guard from a look-alike path, or renamed beside a local startsOnlyAtTopLevel", () => {
    const tool = 'import { startTool } from "./tool.js";';
    const start = "if (startsOnlyAtTopLevel()) startTool();";
    for (const entry of [
      `import { startsOnlyAtTopLevel } from "./vendor/packages/shared-ui/src/top-level-guard.ts";\n${tool}\n${start}`,
      `import { startsOnlyAtTopLevel } from "/elsewhere/packages/shared-ui/src/top-level-guard.ts";\n${tool}\n${start}`,
      `import { startsOnlyAtTopLevel as guard } from "@ckd/ui/top-level-guard.js";\nconst kept = guard;\n${tool}\nfunction startsOnlyAtTopLevel() { return true; }\n${start}`,
    ])
      expect(() => assertEntryModule(entry, page, build(false), "page"), entry).toThrow(
        /top-level-guard\.ts under its own name/u,
      );
    // The guard imported as it should be, and its name used in a function beside it.
    expect(() =>
      assertEntryModule(
        `${GUARD}\n${tool}\nfunction later() { return startsOnlyAtTopLevel; }\n${start}`,
        page,
        build(false),
        "page",
      ),
    ).toThrow(/names startsOnlyAtTopLevel outside its import/u);
    expect(() =>
      assertEntryModule(
        `import { startsOnlyAtTopLevel } from "/repo/packages/shared-ui/src/top-level-guard.ts";\n${tool}\n${start}`,
        page,
        build(false),
        "page",
      ),
    ).not.toThrow();
  });
});

describe("the pages and frames that hold secrets", () => {
  const REMOVAL = 'import "@ckd/network-boundary/remove-transports.js";';

  it("are exactly the Deriver's and the Inspector's pages, the Scanner's vault and the Orchard boundary", () => {
    const declared = Object.entries(TOOL_ENTRIES).flatMap(([toolId, bundles]) =>
      Object.entries(bundles).map(([name, entry]) => ({ name: `${toolId} ${name}`, ...entry })),
    );
    expect(declared.filter((entry) => entry.holdsSecrets === true).map(({ name }) => name)).toEqual(
      [
        "key-derivation page",
        "psbt-inspector page",
        "activity-viewer orchard-boundary",
        "discovery-scanner vault",
      ],
    );
    // Every page and frame either fetches, behind the fetch allowlist, or holds secrets, behind the
    // transport removal: a new one without either is refused here.
    for (const entry of declared.filter(({ place }) => place !== "worker"))
      expect(entry.fetches === true || entry.holdsSecrets === true, entry.name).toBe(true);
  });
  const start = 'import { startTool } from "./tool.js";\nif (startsOnlyAtTopLevel()) startTool();';
  const secretPage = { place: "page", holdsSecrets: true };

  it("requires the transport removal as their first import, before the guard", () => {
    expect(() =>
      assertEntryModule(`${REMOVAL}\n${GUARD}\n${start}`, secretPage, build(false), "page"),
    ).not.toThrow();
    for (const entry of [`${GUARD}\n${start}`, `${GUARD}\n${REMOVAL}\n${start}`])
      expect(() => assertEntryModule(entry, secretPage, build(false), "page"), entry).toThrow(
        /does not remove the other transports with its first import/u,
      );
    const frame = { place: "frame", holdsSecrets: true };
    const removal = `import ${JSON.stringify("/repo/packages/network-boundary/src/remove-transports.ts")};`;
    expect(() =>
      assertEntryModule(
        `${removal}\nimport { start } from "./frame.js";\nstart();`,
        frame,
        build(true),
        "frame",
      ),
    ).not.toThrow();
    expect(() =>
      assertEntryModule(
        'import { start } from "./frame.js";\nstart();',
        frame,
        build(true),
        "frame",
      ),
    ).toThrow(/does not remove the other transports/u);
  });

  it("admits the removal under its exact spellings only", () => {
    const lookAlike = 'import "@ckd/network-boundary/remove-transports.ts";';
    expect(() =>
      assertEntryModule(`${lookAlike}\n${GUARD}\n${start}`, secretPage, build(false), "page"),
    ).toThrow(/does not remove the other transports/u);
  });
});

describe("a constant before the guard whose value is no literal value", () => {
  // Forms that act without a call that a pattern would read: a call after an object literal in a
  // template, assignments, a class's static block and field, a getter, a setter, a template's
  // coercion and a spread; and other forms that no entry uses.
  it.each([
    "const x = `${{ run: startTool }.run()}`;",
    "const listening = (globalThis.onmessage = startTool);",
    'const away = (location.href = "https://example.invalid/");',
    'const titled = (document.title = "x");',
    "const counted = (globalThis.count += 1);",
    "const kept = (globalThis.handler ||= startTool);",
    "const stepped = globalThis.count++;",
    "const C = class { static { globalThis.onmessage = startTool; } };",
    "const D = class { static field = (globalThis.onmessage = startTool); };",
    "const read = { get x() { globalThis.onmessage = startTool; return 1; } }.x;",
    "const assigned = ({ set x(v) { globalThis.onmessage = v; } }.x = startTool);",
    "const text = `${{ toString: startTool }}`;",
    "const copy = { ...{ get x() { globalThis.onmessage = startTool; return 1; } } };",
    "const listed = [...tool];",
    "const alias = startTool;",
    "const plain = `text without expressions`;",
    "const keyed = { [tool]: 1 };",
    "const method = { start() { return 1; } };",
    "const arrow = () => startTool();",
    "const first = 1, second = startTool;",
    "let mutable = 1;",
    "var hoisted = 1;",
  ])("is refused: %s", (before) => {
    expect(() =>
      assertEntryModule(
        `${GUARD}\nimport { startTool, tool } from "./tool.js";\n${before}\nif (startsOnlyAtTopLevel()) startTool();`,
        page,
        build(false),
        "page",
      ),
    ).toThrow(/runs code before its framing guard/u);
  });
});

describe("a function declaration before the guard and the line after it", () => {
  const entry = (before) =>
    `${GUARD}\nimport { startTool } from "./tool.js";\n${before}\nif (startsOnlyAtTopLevel()) startTool();`;

  // A name that begins with the letters of the keyword else starts a statement of its own, which
  // runs before the guard, inside another page's frame too.
  it.each([
    "function else$() { startTool(); }\nelse$();",
    "function elseé() { startTool(); }\nelseé();",
    "async function else$() { await startTool(); }\nelse$();",
    "function else$(handler) { globalThis.onmessage = handler; }\nelse$(startTool);",
    "function else$() { startTool(); }\nelse$();\nelse$();",
  ])("refuses a call after it: %s", (before) => {
    expect(() => assertEntryModule(entry(before), page, build(false), "page")).toThrow(
      /runs code before its framing guard/u,
    );
  });

  it("admits the declaration alone, and still reads the keyword else as a continuation", () => {
    expect(() =>
      assertEntryModule(entry("function else$() { startTool(); }"), page, build(false), "page"),
    ).not.toThrow();
    // `else {`, `else if` and `} else` continue the guarded start, whose else branch is refused.
    for (const start of [
      "if (startsOnlyAtTopLevel()) startTool();\nelse {\n  startTool();\n}",
      "if (startsOnlyAtTopLevel()) startTool();\nelse if (startTool()) startTool();",
      "if (startsOnlyAtTopLevel()) {\n  startTool();\n} else {\n  startTool();\n}",
    ])
      expect(
        () =>
          assertEntryModule(
            `${GUARD}\nimport { startTool } from "./tool.js";\n${start}`,
            page,
            build(false),
            "page",
          ),
        start,
      ).toThrow(/else branch/u);
  });
});

describe("a call before the guard in another script", () => {
  it.each([
    "const x = café();",
    "const x = caf\\u00e9();",
    "const x = старт();",
    "const x = 日本();",
    "const x = { a: café() };",
    "const x = café`a`;",
  ])("is refused: %s", (before) => {
    expect(() =>
      assertEntryModule(
        `${GUARD}\nimport { café, старт, 日本 } from "./tool.js";\n${before}\nif (startsOnlyAtTopLevel()) café();`,
        page,
        build(false),
        "page",
      ),
    ).toThrow(/runs code before its framing guard/u);
  });
});
