// A staged write that fails part way leaves no partial file beside its destination, and the plan
// leaves every destination as it was (review R4-BLD-01).
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { IntakeWritePlan } from "./mnemocode-intake-files.mjs";

const FAILING = "fail part way";
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    // A write to an open file whose bytes are FAILING writes one byte and fails, as a full disk does.
    writeFileSync: (target, data, ...rest) => {
      if (typeof target === "number" && Buffer.from(data).toString() === FAILING) {
        actual.writeFileSync(target, "f");
        throw Object.assign(new Error("injected write failure"), { code: "ENOSPC" });
      }
      return actual.writeFileSync(target, data, ...rest);
    },
  };
});

let root;
afterEach(() => {
  if (root !== undefined) rmSync(root, { recursive: true, force: true });
  root = undefined;
});

it("removes the partial file of the entry whose write failed", () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "ckd-intake-failure-")));
  mkdirSync(resolve(root, "generated"));
  const files = ["generated/module.wasm", "generated/module.js", "manifest.json"];
  for (const file of files) writeFileSync(resolve(root, file), `old ${file}`);
  const bytes = (text) => new TextEncoder().encode(text);
  const entries = files.map((path, index) => ({
    path,
    bytes: bytes(index === 1 ? FAILING : `new ${path}`),
  }));
  expect(() => new IntakeWritePlan(root, entries).apply()).toThrow();
  expect(files.map((file) => readFileSync(resolve(root, file), "utf8"))).toEqual(
    files.map((file) => `old ${file}`),
  );
  expect(readdirSync(resolve(root, "generated")).sort()).toEqual(["module.js", "module.wasm"]);
  expect(readdirSync(root).sort()).toEqual(["generated", "manifest.json"]);
});
