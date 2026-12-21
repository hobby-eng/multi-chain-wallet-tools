// The raw interface each generated module declares, `InitOutput` in its glue's declarations and the
// constants of its `_bg.wasm.d.ts`, must be the module's own exports: the same names and kinds, and
// for every function the parameter and result types of its binary signature, arity included
// (AUD-040-API002: the Dash module's hand-written `InitOutput` had drifted from its module).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readWasmExports } from "./wasm-binary.mjs";
import { WASM_MODULES } from "./wasm-modules.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const OBJECT_TYPES = new Map([
  ["WebAssembly.Memory", "memory"],
  ["WebAssembly.Table", "table"],
  ["WebAssembly.Global", "global"],
]);

/** One declared member as the binary records it: the kind and, for a function, its types. */
function declaredExport(type) {
  const kind = OBJECT_TYPES.get(type);
  if (kind !== undefined) return { kind };
  const signature = /^\((.*)\) => (.+)$/u.exec(type);
  if (signature === null) throw new Error(`Unexpected declared type ${type}`);
  const [, parameterList, result] = signature;
  const parameters = parameterList
    .split(",")
    .map((parameter) => parameter.trim())
    .filter((parameter) => parameter !== "")
    .map((parameter) => parameter.replace(/^\w+: /u, ""));
  const results =
    result === "void" ? [] : (/^\[(.*)\]$/u.exec(result)?.[1].split(", ") ?? [result]);
  return { kind: "function", parameters, results };
}

/** The members of declaration text, `readonly name: type;` or `export const name: type;`. */
function declaredExports(text) {
  const members = text
    .replace(/\/\*[\s\S]*?\*\//gu, "")
    .replace(/\s+/gu, " ")
    .split(";")
    .map((member) => member.trim())
    .filter((member) => member !== "");
  return new Map(
    members.map((member) => {
      const declaration = /^(?:readonly|export const) (\w+): (.+)$/u.exec(member);
      if (declaration === null) throw new Error(`Unexpected declaration ${member}`);
      return [declaration[1], declaredExport(declaration[2])];
    }),
  );
}

const generated = (module, suffix) =>
  readFileSync(resolve(root, module.generatedDirectory, `${module.stem}${suffix}`));

/** Globals of wasm-bindgen's abort handling, which its declarations leave out on purpose. */
const UNDECLARED_RUNTIME_GLOBALS = new Set(["__abort_handler", "__instance_terminated"]);

describe.each(WASM_MODULES.map((module) => [module.label, module]))("%s", (_label, module) => {
  const exports = new Map(
    [...readWasmExports(generated(module, "_bg.wasm"))].filter(
      ([name, { kind }]) => !(kind === "global" && UNDECLARED_RUNTIME_GLOBALS.has(name)),
    ),
  );

  it("declares in InitOutput exactly the exports of its module", () => {
    const glue = generated(module, ".d.ts").toString("utf8");
    const initOutput = /export interface InitOutput \{([^}]*)\}/u.exec(glue);
    expect(initOutput).not.toBeNull();
    expect(declaredExports(initOutput[1])).toEqual(exports);
  });

  it("declares in its _bg.wasm.d.ts exactly the exports of its module", () => {
    expect(declaredExports(generated(module, "_bg.wasm.d.ts").toString("utf8"))).toEqual(exports);
  });
});

describe("the reader of module exports", () => {
  it("reads the types and arity of a function next to memory", () => {
    // (module (memory (export "memory") 1)
    //   (func (export "pair") (param i32 i64 externref) (result f64) f64.const 0))
    const bytes = Buffer.from(
      [
        "0061736d01000000", // header, version 1
        "0108" + "01" + "60" + "037f7e6f" + "017c", // type section: (i32 i64 externref) -> f64
        "0302" + "0100", // function section: one function of type 0
        "0503" + "010001", // memory section: one memory of at least one page
        "0711" + "02" + "066d656d6f7279" + "0200" + "0470616972" + "0000", // export section
        "0a0d" + "01" + "0b" + "00" + "44" + "0000000000000000" + "0b", // code: f64.const 0
      ].join(""),
      "hex",
    );
    expect(() => new WebAssembly.Module(bytes)).not.toThrow();
    expect(readWasmExports(bytes)).toEqual(
      new Map([
        ["memory", { kind: "memory" }],
        [
          "pair",
          { kind: "function", parameters: ["number", "bigint", "any"], results: ["number"] },
        ],
      ]),
    );
  });

  it("refuses bytes that are not a module", () => {
    expect(() => readWasmExports(Buffer.from("not wasm"))).toThrow("Not a version 1 WASM module.");
  });
});
