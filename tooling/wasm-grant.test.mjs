import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WASM_SCRIPT_SOURCE, withoutUnusedWasmGrant } from "./html-artifact.mjs";

const TEMPLATES = [
  "apps/key-derivation/src/index.html",
  "apps/discovery-scanner/src/index.html",
  "apps/discovery-scanner/src/shell.html",
].map((path) => [path, readFileSync(new URL(`../${path}`, import.meta.url), "utf8")]);

describe("a build whose scripts embed no WebAssembly drops the grant to compile it (AUD-035-SEC008)", () => {
  it.each(TEMPLATES)(
    "%s keeps the grant only for a bundle that names WebAssembly",
    (_path, template) => {
      expect(template.split(WASM_SCRIPT_SOURCE)).toHaveLength(2);
      expect(withoutUnusedWasmGrant(template, "x=new WebAssembly.Module(bytes)")).toBe(template);
      const without = withoutUnusedWasmGrant(template, "document.title='no modules'");
      expect(without).not.toContain(WASM_SCRIPT_SOURCE);
      expect(without).toMatch(/script-src __[A-Z_]+__( __[A-Z_]+__)?;/u);
    },
  );
});
