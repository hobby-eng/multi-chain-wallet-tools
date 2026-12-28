import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { WASM_CATALOG } from "./wasm-modules.mjs";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replaceAll(/\s+/gu, " ");
const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight"];

it("names the WebAssembly modules this repository builds as the catalog lists them (AUD-035-DOC002)", () => {
  const modules = WASM_CATALOG.firstParty();
  const count = NUMBERS[modules.length];
  const names = modules.map(({ label }) => label.replace(/ WASM$/u, ""));
  const list = `${names.slice(0, -1).join(", ")}, and ${names.at(-1)} WASM`;
  const verification = read("docs/VERIFICATION.md");
  expect(verification).toContain(`rebuilds the ${count} local WASM modules`);
  expect(verification).toContain(`Canonical Docker rebuild of ${list}`);
  expect(verification).toContain(`all generated ${list.replace(/ WASM$/u, "")} integration files`);
  expect(read("docs/SECURITY_AUDIT.md")).toContain(`The ${count} Rust/WASM modules built here`);
  expect(read("docs/RELEASING.md")).toContain(`Every generated ${list}/glue file`);
});
