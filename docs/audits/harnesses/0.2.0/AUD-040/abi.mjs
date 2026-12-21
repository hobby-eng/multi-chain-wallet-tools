import { readFileSync } from "node:fs";
import { initSync } from "../../../packages/dash-shielded-wasm/generated/dash_shielded_wasm.js";
const root = "packages/dash-shielded-wasm/generated/dash_shielded_wasm";
const wasm = initSync({ module: readFileSync(root + "_bg.wasm") });
const declared = readFileSync(root + ".d.ts", "utf8")
  .split("export interface InitOutput {")[1]
  .split("}")[0];
for (const [, key, parameters] of declared.matchAll(/readonly (\w+): \(([^)]*)\)/g)) {
  const expected = parameters.split(",").length;
  const actual = wasm[key]?.length ?? "absent";
  console.log(key, expected, actual);
  if (expected !== actual) process.exitCode = 1;
}
const names = Object.keys(wasm).filter((k) => !declared.includes("readonly " + k + ":"));
console.log("unlisted", names);
if (names.length > 0) process.exitCode = 1;
