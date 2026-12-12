import { expect, it } from "vitest";
import { assertOfflineWasmDeclarations } from "./verify-wasm-producers.mjs";
import { offlineGlue } from "./wasm-build.mjs";

// The shape of wasm-bindgen 0.2.130 `--target web` glue around its loaders.
const fullGlue = [
  "export function api() {}",
  "async function __wbg_load(module, imports) {",
  "    return await fetch(module);",
  "}",
  "function initSync(module) {",
  "    return module;",
  "}",
  "let __wbg_init_promise;",
  "async function __wbg_init(module_or_path) {",
  "    __wbg_init_promise ??= __wbg_load(new URL('x.wasm', import.meta.url), {});",
  "    return __wbg_init_promise;",
  "}",
  "export { initSync, __wbg_init as default };",
  "",
].join("\n");

it("reduces the glue to its synchronous API, the initializer's promise included", () => {
  const glue = offlineGlue(fullGlue, "Test WASM");
  expect(glue).not.toMatch(/__wbg_init|fetch|import\.meta/u);
  expect(glue).toContain("export { initSync };");
  expect(() => assertOfflineWasmDeclarations(glue, "", "Test WASM")).not.toThrow();
});

it("refuses glue that keeps any trace of the async initializer", () => {
  const stray = fullGlue.replace(
    "let __wbg_init_promise;",
    "let __wbg_init_promise;\nconst __wbg_init_state = 0;",
  );
  expect(() => offlineGlue(stray, "Test WASM")).toThrow(/synchronous offline API/u);
});
