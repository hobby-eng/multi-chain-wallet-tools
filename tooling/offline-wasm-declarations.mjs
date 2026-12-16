import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { format } from "prettier";
import { assertOfflineWasmDeclarations } from "./verify-wasm-producers.mjs";

const prettierOptions = {
  parser: "typescript",
  singleQuote: true,
  semi: true,
  trailingComma: "all",
  printWidth: 120,
};

function removeAsyncInitializer(source, label) {
  const declaration = source.lastIndexOf("export default function __wbg_init");
  if (declaration < 0)
    throw new Error(`${label} declaration is missing the wasm-bindgen async initializer.`);
  const documentation = source.lastIndexOf("\n/**", declaration);
  if (documentation < 0)
    throw new Error(`${label} declaration is missing async initializer documentation.`);
  const tail = source.slice(declaration);
  if (!/^export default function __wbg_init[^\n]*;\s*$/u.test(tail)) {
    throw new Error(`${label} has unexpected declarations after its async initializer.`);
  }
  return `${source.slice(0, documentation).trimEnd()}\n`;
}

/**
 * The two declaration files of a module's offline glue, made from wasm-bindgen's in `staging`, as
 * replaceFiles writes them into `generated` with the module and its glue.
 */
export async function offlineWasmDeclarations(staging, generated, stem, label) {
  const apiSource = readFileSync(resolve(staging, `${stem}.d.ts`), "utf8");
  const api = removeAsyncInitializer(apiSource, label);
  assertOfflineWasmDeclarations("", api, label);
  const bindings = readFileSync(resolve(staging, `${stem}_bg.wasm.d.ts`), "utf8");
  return [
    { path: resolve(generated, `${stem}.d.ts`), data: await format(api, prettierOptions) },
    {
      path: resolve(generated, `${stem}_bg.wasm.d.ts`),
      data: await format(bindings, prettierOptions),
    },
  ];
}
