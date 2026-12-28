// `pnpm check` refuses a relative Markdown link whose target is missing. The reproducible container
// gets no dist/ (.dockerignore), so the check must pass on the repository without it, while it still
// refuses a missing target anywhere else (AUD-038-BLD001).
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { assertMarkdownLinks, markdownFiles } from "./markdown-links.mjs";
import { markdownHeadings } from "./markdown-anchors.mjs";

const repository = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** An `exists` that sees the tree under `root` as if its dist/ folder were not there. */
const withoutDist = (root) => (path) => {
  const fromDist = relative(resolve(root, "dist"), path);
  const insideDist = fromDist === "" || (!fromDist.startsWith("..") && !isAbsolute(fromDist));
  return !insideDist && existsSync(path);
};

describe("the check of relative Markdown links", () => {
  it("resolves the section as well as the file in each guide and navigation table", () => {
    const documents = markdownFiles(repository).filter((path) =>
      /^(?:(?:README|SECURITY)\.md|docs\/(?:(?:derivation-tool|activity-viewer|discovery-scanner|psbt-inspector|reference|dev)\/)?[^/]+\.md)$/u.test(
        relative(repository, path).replaceAll("\\", "/"),
      ),
    );
    const anchors = new Map();
    const missing = [];
    for (const path of documents) {
      const text = readFileSync(path, "utf8").replaceAll(/href="([^"]+)"/gu, "]($1)");
      for (const [, file, id] of text.matchAll(/\]\(([^)#:\s]*)#([^\s)]+)\)/gu)) {
        const target = file ? resolve(dirname(path), file) : path;
        if (!target.endsWith(".md")) continue;
        if (!anchors.has(target)) {
          const source = readFileSync(target, "utf8");
          const names = new Set(markdownHeadings(source).map(({ slug }) => slug));
          for (const [, name] of source.matchAll(/<a (?:id|name)="([^"]+)"/gu)) names.add(name);
          anchors.set(target, names);
        }
        if (!anchors.get(target).has(decodeURIComponent(id)))
          missing.push(`${relative(repository, path)} -> ${file}#${id}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("passes the repository as the reproducible container receives it, without dist", () => {
    expect(() => assertMarkdownLinks(repository, withoutDist(repository))).not.toThrow();
  });

  describe("on a synthetic tree", () => {
    let root;
    beforeEach(() => {
      root = mkdtempSync(join(tmpdir(), "synthetic-markdown-links-"));
      mkdirSync(join(root, "docs", "audits"), { recursive: true });
      mkdirSync(join(root, "dist", "multi-chain-edition"), { recursive: true });
      writeFileSync(join(root, "dist", "multi-chain-edition", "page.html"), "");
    });
    afterEach(() => rmSync(root, { recursive: true, force: true }));

    it("refuses a link into dist that no frozen record names, once dist is gone", () => {
      writeFileSync(
        join(root, "docs", "audits", "0.9.9.md"),
        "[page](../../dist/multi-chain-edition/page.html)\n",
      );
      expect(() => assertMarkdownLinks(root)).not.toThrow();
      expect(() => assertMarkdownLinks(root, withoutDist(root))).toThrow(
        `Broken relative Markdown link in ${join(root, "docs", "audits", "0.9.9.md")}: ../../dist/multi-chain-edition/page.html`,
      );
    });

    it("refuses a missing source file and passes a present one", () => {
      writeFileSync(
        join(root, "README.md"),
        "[docs](docs/audits/)\n[gone](tooling/gone.mjs#top)\n",
      );
      expect(() => assertMarkdownLinks(root)).toThrow(
        `Broken relative Markdown link in ${join(root, "README.md")}: tooling/gone.mjs`,
      );
    });

    it("reads a destination in angle brackets, parentheses in an absolute one included", () => {
      writeFileSync(
        join(root, "README.md"),
        "[field](<https://example.org/input.html#state-(type=password)>)\n[docs](<docs/audits/>)\n",
      );
      expect(() => assertMarkdownLinks(root)).not.toThrow();
      writeFileSync(join(root, "README.md"), "[gone](<tooling/gone.mjs#top>)\n");
      expect(() => assertMarkdownLinks(root)).toThrow(
        `Broken relative Markdown link in ${join(root, "README.md")}: tooling/gone.mjs`,
      );
    });
  });
});
