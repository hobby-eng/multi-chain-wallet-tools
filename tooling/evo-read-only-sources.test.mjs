import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { EVO_SDK_CHECKED_FOLDERS, evoSdkCheckedSources } from "./evo-read-only-sources.mjs";

const root = resolve(import.meta.dirname, "..");
const IMPORT = 'import { EvoSDK } from "@dashevo/evo-sdk";\n';
let scratch;

/** A repository root with the given files, each relative path to its text. */
function repository(files) {
  scratch = mkdtempSync(join(tmpdir(), "evo-read-only-sources-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(scratch, path)), { recursive: true });
    writeFileSync(join(scratch, path), text);
  }
  return scratch;
}

afterEach(() => {
  if (scratch !== undefined) rmSync(scratch, { recursive: true, force: true });
  scratch = undefined;
});

describe("the sources of the Evo SDK read-only check", () => {
  it("reads each connected tool's TypeScript sources and the Dash network package", () => {
    for (const [toolId, folders] of EVO_SDK_CHECKED_FOLDERS) {
      const paths = evoSdkCheckedSources(root, toolId);
      for (const folder of folders)
        expect(paths.some((path) => path.startsWith(`${resolve(root, folder)}/`))).toBe(true);
      expect(paths.every((path) => path.endsWith(".ts"))).toBe(true);
    }
  });

  it("accepts an SDK importer in a checked folder", () => {
    const at = repository({
      "apps/activity-viewer/src/client.ts": IMPORT,
      "packages/dash-network/src/source.ts": IMPORT,
      "apps/discovery-scanner/src/start.ts": "export {};\n",
      "packages/other/src/plain.ts": "export {};\n",
    });
    expect(evoSdkCheckedSources(at, "activity-viewer")).toEqual([
      join(at, "apps/activity-viewer/src/client.ts"),
      join(at, "packages/dash-network/src/source.ts"),
    ]);
  });

  it.each([
    ["a package no check reads", "packages/shared/src/sdk-client.ts", IMPORT],
    ["a tool without the check", "apps/key-derivation/src/sdk.ts", IMPORT],
    ["a JavaScript file the check does not parse", "packages/dash-network/src/raw.mjs", IMPORT],
    [
      "a path into node_modules",
      "packages/shared/src/deep.ts",
      'export * from "../../../node_modules/.pnpm/@dashevo+evo-sdk@5.1.1/sdk.js";\n',
    ],
  ])("refuses an SDK importer in %s", (_label, path, text) => {
    const at = repository({
      "apps/activity-viewer/src/client.ts": IMPORT,
      "packages/dash-network/src/source.ts": IMPORT,
      [path]: text,
    });
    expect(() => evoSdkCheckedSources(at, "activity-viewer")).toThrow(
      new RegExp(`outside the read-only check: ${path.replaceAll(".", "\\.")}`, "u"),
    );
  });

  it("refuses a tool without a defined check", () => {
    expect(() => evoSdkCheckedSources(root, "key-derivation")).toThrow(/No Evo SDK read-only/u);
  });
});
