import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { recoverInterruptedSwap, replaceFolderWithCopy } from "./folder-swap.mjs";
import { writeToolArtifact } from "./html-artifact.mjs";
import { assertUnlinkedFolders, replaceFile, replaceFiles } from "./replace-file.mjs";

let root;
function checkout() {
  root = mkdtempSync(join(tmpdir(), "ckd-artifact-writes-"));
  const canonical = resolve(root, "dist", "multi-chain-edition", "activity-viewer");
  mkdirSync(canonical, { recursive: true });
  const page = resolve(canonical, "Wallet_Activity_Viewer.html");
  writeFileSync(page, "original canonical bytes");
  mkdirSync(resolve(root, "dist", "custom-builds"), { recursive: true });
  return { canonical, page };
}
const TOOL = { artifactDirectory: "x", artifactName: "x.html", artifactRelativePath: "x/x.html" };
const write = (output) =>
  writeToolArtifact(root, TOOL, output, "replacement bytes", (path) => path.split("/").at(-1));

afterEach(() => {
  if (root !== undefined) rmSync(root, { recursive: true, force: true });
  root = undefined;
});

describe("a custom build never writes through a link into a release folder (AUD-035-BLD002)", () => {
  it("refuses an output that is a link to a canonical page", () => {
    const { page } = checkout();
    const output = resolve(root, "dist", "custom-builds", "page.html");
    symlinkSync(page, output);
    expect(() => write(output)).toThrow(/symbolic link/u);
    expect(readFileSync(page, "utf8")).toBe("original canonical bytes");
  });

  it("refuses an output inside a folder link that leads into a release folder", () => {
    const { canonical, page } = checkout();
    const link = resolve(root, "dist", "custom-builds", "folder");
    symlinkSync(canonical, link);
    expect(() => write(resolve(link, "Wallet_Activity_Viewer.html"))).toThrow(
      /cannot write inside/u,
    );
    expect(readFileSync(page, "utf8")).toBe("original canonical bytes");
  });

  it("refuses a dangling link and writes an ordinary custom page with its checksum", () => {
    checkout();
    const dangling = resolve(root, "dist", "custom-builds", "dangling.html");
    symlinkSync(resolve(root, "nowhere.html"), dangling);
    expect(() => write(dangling)).toThrow(/symbolic link/u);
    const output = resolve(root, "dist", "custom-builds", "page.html");
    write(output);
    expect(readFileSync(output, "utf8")).toBe("replacement bytes");
    expect(readFileSync(`${output}.sha256`, "utf8")).toMatch(/^[0-9a-f]{64} {2}page\.html\n$/u);
  });

  it("refuses an output under a linked dist/ that leads to the release folders", () => {
    const { page } = checkout();
    // The release folders reached through a link of their own: dist/ is moved and linked back.
    const moved = resolve(root, "moved-dist");
    renameSync(resolve(root, "dist"), moved);
    symlinkSync(moved, resolve(root, "dist"));
    expect(() =>
      write(resolve(moved, "multi-chain-edition", "activity-viewer", "Other.html")),
    ).toThrow(/cannot write inside/u);
    expect(
      readFileSync(
        resolve(moved, "multi-chain-edition/activity-viewer/Wallet_Activity_Viewer.html"),
        "utf8",
      ),
    ).toBe("original canonical bytes");
    expect(readFileSync(page, "utf8")).toBe("original canonical bytes");
  });

  it("makes no folder inside a release folder through a linked parent", () => {
    const { canonical } = checkout();
    const link = resolve(root, "dist", "custom-builds", "folder");
    symlinkSync(canonical, link);
    expect(() => write(resolve(link, "new", "deeper", "page.html"))).toThrow(
      /cannot write inside/u,
    );
    expect(readdirSync(canonical)).toEqual(["Wallet_Activity_Viewer.html"]);
  });

  it("leaves no partial file when the write fails", () => {
    checkout();
    const folder = resolve(root, "dist", "custom-builds");
    // A folder where the file should go makes the final rename fail.
    mkdirSync(resolve(folder, "taken.html"));
    expect(() => replaceFile(resolve(folder, "taken.html"), "bytes")).toThrow();
    expect(readdirSync(folder)).toEqual(["taken.html"]);
  });

  it("replaces a link at the place of a written file instead of following it", () => {
    const { page } = checkout();
    const output = resolve(root, "dist", "custom-builds", "linked.txt");
    symlinkSync(page, output);
    replaceFile(output, "new");
    expect(readFileSync(output, "utf8")).toBe("new");
    expect(readFileSync(page, "utf8")).toBe("original canonical bytes");
    expect(readdirSync(resolve(root, "dist", "custom-builds"))).toEqual(["linked.txt"]);
  });
});

describe("the canonical dist/ is replaced as one step (AUD-035-BLD010)", () => {
  function folders() {
    root = mkdtempSync(join(tmpdir(), "ckd-folder-swap-"));
    const target = resolve(root, "dist");
    mkdirSync(target);
    writeFileSync(resolve(target, "page.html"), "previous");
    const source = resolve(root, "exported");
    mkdirSync(source);
    writeFileSync(resolve(source, "page.html"), "next");
    return { target, source };
  }

  it("replaces the folder once the copy is complete", () => {
    const { target, source } = folders();
    replaceFolderWithCopy(source, target, () => {});
    expect(readFileSync(resolve(target, "page.html"), "utf8")).toBe("next");
    expect(readdirSync(root).sort()).toEqual(["dist", "exported"]);
  });

  it("keeps the previous folder when the copy is refused or fails", () => {
    const { target, source } = folders();
    expect(() =>
      replaceFolderWithCopy(source, target, () => {
        throw new Error("incomplete");
      }),
    ).toThrow("incomplete");
    expect(() => replaceFolderWithCopy(resolve(root, "missing"), target, () => {})).toThrow();
    expect(readFileSync(resolve(target, "page.html"), "utf8")).toBe("previous");
    expect(readdirSync(root).sort()).toEqual(["dist", "exported"]);
  });

  it("puts back a folder that a swap cut off between its renames", () => {
    root = mkdtempSync(join(tmpdir(), "ckd-folder-swap-"));
    const target = resolve(root, "dist");
    mkdirSync(`${target}.previous`);
    writeFileSync(resolve(`${target}.previous`, "page.html"), "previous");
    recoverInterruptedSwap(target);
    expect(readFileSync(resolve(target, "page.html"), "utf8")).toBe("previous");
    expect(readdirSync(root)).toEqual(["dist"]);
  });
});

// AUD-036-BLD001: the release records and the executables are written as the pages are.
describe("a release record or an executable is never written through a link", () => {
  it("replaces a link at an executable's place and keeps the executable's permissions", () => {
    const { page } = checkout();
    const executable = resolve(root, "dist", "multi-chain-edition", "tool-linux-x86_64");
    symlinkSync(page, executable);
    replaceFile(executable, "program bytes", 0o755);
    expect(readFileSync(page, "utf8")).toBe("original canonical bytes");
    expect(readFileSync(executable, "utf8")).toBe("program bytes");
    expect(statSync(executable).mode & 0o111).not.toBe(0);
  });

  it("refuses a record whose folder is a link, and admits one in a real folder", () => {
    checkout();
    const elsewhere = mkdtempSync(join(tmpdir(), "ckd-elsewhere-"));
    try {
      symlinkSync(elsewhere, resolve(root, "dist", "linked"));
      expect(() =>
        assertUnlinkedFolders(root, resolve(root, "dist", "linked", "SHA256SUMS")),
      ).toThrow(/behind a symbolic link/u);
      expect(() =>
        assertUnlinkedFolders(root, resolve(root, "dist", "multi-chain-edition", "SHA256SUMS")),
      ).not.toThrow();
      expect(readdirSync(elsewhere)).toEqual([]);
    } finally {
      rmSync(elsewhere, { recursive: true, force: true });
    }
  });
});

describe("a generated file is never written through a linked folder above it (AUD-036-BLD001)", () => {
  it("refuses a path behind a linked folder under the given root, before any write", () => {
    checkout();
    const elsewhere = mkdtempSync(join(tmpdir(), "ckd-elsewhere-"));
    try {
      symlinkSync(elsewhere, resolve(root, "dist", "linked"));
      const target = resolve(root, "dist", "linked", "record.json");
      expect(() => replaceFile(target, "bytes", undefined, root)).toThrow(/symbolic link/u);
      expect(() => replaceFiles([{ path: target, data: "bytes" }], { root })).toThrow(
        /symbolic link/u,
      );
      expect(readdirSync(elsewhere)).toEqual([]);
    } finally {
      rmSync(elsewhere, { recursive: true, force: true });
    }
  });

  it("refuses a path in the repository behind a linked folder without being told the root", () => {
    const repository = resolve(new URL("..", import.meta.url).pathname);
    const elsewhere = mkdtempSync(join(tmpdir(), "ckd-elsewhere-"));
    const link = resolve(repository, "test-results", `linked-${process.pid}`);
    try {
      mkdirSync(resolve(repository, "test-results"), { recursive: true });
      symlinkSync(elsewhere, link);
      expect(() => replaceFile(resolve(link, "file.txt"), "bytes")).toThrow(/symbolic link/u);
      expect(readdirSync(elsewhere)).toEqual([]);
    } finally {
      rmSync(link, { force: true });
      rmSync(elsewhere, { recursive: true, force: true });
    }
  });
});

describe("a set of generated files is written whole or not at all (AUD-037-BLD003)", () => {
  const set = () => {
    checkout();
    const folder = resolve(root, "generated");
    mkdirSync(folder);
    const paths = ["module.wasm", "module.js", "manifest.json"].map((name) =>
      resolve(folder, name),
    );
    for (const path of paths) writeFileSync(path, `old ${path.split("/").at(-1)}`);
    return { folder, paths };
  };
  const contents = (paths) => paths.map((path) => readFileSync(path, "utf8"));

  it("replaces every file and leaves nothing beside them", () => {
    const { folder, paths } = set();
    replaceFiles(paths.map((path, index) => ({ path, data: `new ${index}` })));
    expect(contents(paths)).toEqual(["new 0", "new 1", "new 2"]);
    expect(readdirSync(folder).sort()).toEqual(["manifest.json", "module.js", "module.wasm"]);
  });

  it("puts every previous file back when one cannot take its place", () => {
    const { folder, paths } = set();
    let calls = 0;
    // The fourth rename is the second file's: the first file was already replaced.
    const rename = (from, to) => {
      calls += 1;
      if (calls === 4) throw new Error("injected rename failure");
      renameSync(from, to);
    };
    expect(() =>
      replaceFiles(
        paths.map((path, index) => ({ path, data: `new ${index}` })),
        { rename },
      ),
    ).toThrow("injected rename failure");
    expect(contents(paths)).toEqual(["old module.wasm", "old module.js", "old manifest.json"]);
    expect(readdirSync(folder).sort()).toEqual(["manifest.json", "module.js", "module.wasm"]);
  });

  it("changes nothing when a new file cannot be written", () => {
    const { folder, paths } = set();
    mkdirSync(resolve(folder, "blocked"));
    expect(() =>
      replaceFiles([
        { path: paths[0], data: "new" },
        { path: resolve(folder, "blocked"), data: "a folder is never replaced" },
      ]),
    ).toThrow(/folder/u);
    expect(contents(paths)).toEqual(["old module.wasm", "old module.js", "old manifest.json"]);
    expect(readdirSync(folder).sort()).toEqual([
      "blocked",
      "manifest.json",
      "module.js",
      "module.wasm",
    ]);
  });

  it("replaces a link at a file's place without following it", () => {
    const { page } = checkout();
    const link = resolve(root, "dist", "multi-chain-edition", "linked.json");
    symlinkSync(page, link);
    replaceFiles([{ path: link, data: "new" }]);
    expect(readFileSync(page, "utf8")).toBe("original canonical bytes");
    expect(readFileSync(link, "utf8")).toBe("new");
  });
});

describe("a set write that fails part way (AUD-037-BLD003, review R4-BLD-01)", () => {
  it("leaves no partial file of the entry whose write failed", () => {
    checkout();
    const folder = resolve(root, "generated");
    mkdirSync(folder);
    writeFileSync(resolve(folder, "kept.txt"), "old");
    // A file mode no write can open: the write of the second entry fails after it was staged.
    expect(() =>
      replaceFiles([
        { path: resolve(folder, "kept.txt"), data: "new" },
        { path: resolve(folder, "second.txt"), data: { length: -1 } },
      ]),
    ).toThrow();
    expect(readdirSync(folder)).toEqual(["kept.txt"]);
    expect(readFileSync(resolve(folder, "kept.txt"), "utf8")).toBe("old");
  });
});
