// The intake's write plan puts every file in its place or none (AUD-037-BLD003).
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { IntakeWritePlan } from "./mnemocode-intake-files.mjs";

let root;
afterEach(() => {
  if (root !== undefined) rmSync(root, { recursive: true, force: true });
  root = undefined;
});

const FILES = ["generated/module.wasm", "generated/module.js", "manifest.json"];
const bytes = (text) => new TextEncoder().encode(text);

function project() {
  root = realpathSync(mkdtempSync(join(tmpdir(), "ckd-intake-")));
  mkdirSync(resolve(root, "generated"));
  for (const file of FILES) writeFileSync(resolve(root, file), `old ${file}`);
  return FILES.map((path) => ({ path, bytes: bytes(`new ${path}`) }));
}
const contents = () => FILES.map((file) => readFileSync(resolve(root, file), "utf8"));

describe("IntakeWritePlan", () => {
  it("writes every entry and leaves nothing beside them", () => {
    const entries = project();
    new IntakeWritePlan(root, entries).apply();
    expect(contents()).toEqual(FILES.map((file) => `new ${file}`));
    expect(readdirSync(resolve(root, "generated")).sort()).toEqual(["module.js", "module.wasm"]);
  });

  it("puts every previous file back when one cannot take its place", () => {
    const entries = project();
    let calls = 0;
    const rename = (from, to) => {
      calls += 1;
      // The fifth rename is the manifest's: both generated files were replaced before it.
      if (calls === 5) throw new Error("injected rename failure");
      renameSync(from, to);
    };
    expect(() => new IntakeWritePlan(root, entries).apply(rename)).toThrow();
    expect(contents()).toEqual(FILES.map((file) => `old ${file}`));
    expect(readdirSync(resolve(root, "generated")).sort()).toEqual(["module.js", "module.wasm"]);
    expect(readdirSync(root).sort()).toEqual(["generated", "manifest.json"]);
  });

  it("writes nothing through a linked folder", () => {
    const entries = project();
    const elsewhere = realpathSync(mkdtempSync(join(tmpdir(), "ckd-intake-elsewhere-")));
    try {
      rmSync(resolve(root, "generated"), { recursive: true });
      symlinkSync(elsewhere, resolve(root, "generated"));
      expect(() => new IntakeWritePlan(root, entries).apply()).toThrow();
      expect(readdirSync(elsewhere)).toEqual([]);
      expect(readFileSync(resolve(root, "manifest.json"), "utf8")).toBe("old manifest.json");
    } finally {
      rmSync(elsewhere, { recursive: true, force: true });
    }
  });
});
