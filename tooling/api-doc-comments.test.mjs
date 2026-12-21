import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { undocumentedImports } from "./api-doc-comments.mjs";
import { PRODUCTION_ROOTS, sourceFiles } from "./module-graph.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** An undocumented declaration as `path#name`, without the line, which edits above it move. */
const named = ({ declaration, name }) => `${declaration.replace(/:\d+$/u, "")}#${name}`;

describe("doc comments on declarations imported across units (CORE-20)", () => {
  let found;
  // Reading every production module takes seconds, longer while other test files run beside it.
  beforeAll(() => {
    const files = PRODUCTION_ROOTS.flatMap((directory) => sourceFiles(join(root, directory)));
    found = undocumentedImports(files, root);
  }, 60_000);

  it("leaves no imported declaration without one", () => {
    const missing = found.map(
      ({ declaration, name, importers }) => `${declaration} ${name} <- ${importers[0]}`,
    );
    expect(missing).toEqual([]);
  });
});

describe("doc-comment check on its fixtures", () => {
  const cwd = join(root, "tooling/fixtures/api-doc-comments");
  const alpha = "packages/alpha/src";
  let found;
  beforeAll(() => {
    const files = [...sourceFiles(join(cwd, "apps")), ...sourceFiles(join(cwd, "packages"))];
    found = new Map(undocumentedImports(files, cwd).map((entry) => [named(entry), entry]));
  }, 60_000);

  it("reports a declaration imported by name or as a default, at its place", () => {
    expect(found.get(`${alpha}/api.ts#undocumentedDirect`)).toEqual({
      declaration: `${alpha}/api.ts:6`,
      name: "undocumentedDirect",
      importers: ["apps/app/src/main.ts:1"],
    });
    expect(found.has(`${alpha}/default.ts#default`)).toBe(true);
    expect(found.has(`${alpha}/api.ts#documented`)).toBe(false);
  });

  it("counts a doc comment of tags alone as none", () => {
    expect(found.has(`${alpha}/api.ts#tagsOnly`)).toBe(true);
  });

  it("follows a re-export, through a path alias, to the declaration", () => {
    expect(found.get(`${alpha}/reexported.ts#undocumentedReexported`)?.importers).toEqual([
      "apps/app/src/main.ts:4",
    ]);
    expect(found.has(`${alpha}/index.ts#undocumentedReexported`)).toBe(false);
    expect(found.has(`${alpha}/reexported.ts#documentedReexported`)).toBe(false);
  });

  it("reads the members a namespace import uses, and only those", () => {
    expect(found.has(`${alpha}/api.ts#undocumentedMember`)).toBe(true);
    expect(found.has(`${alpha}/api.ts#documentedMember`)).toBe(false);
    expect(found.has(`${alpha}/api.ts#unreadMember`)).toBe(false);
  });

  it("reads type-only imports, import types and destructured import calls", () => {
    for (const name of ["UndocumentedType", "undocumentedTypeOf"])
      expect(found.has(`${alpha}/types.ts#${name}`)).toBe(true);
    expect(found.has(`${alpha}/dynamic.ts#undocumentedDynamic`)).toBe(true);
  });

  it("leaves out imports within one unit and imports by tests", () => {
    expect(found.has(`${alpha}/api.ts#localOnly`)).toBe(false);
    expect(found.has(`${alpha}/api.ts#testOnly`)).toBe(false);
    expect(found.size).toBe(8);
  });
});
