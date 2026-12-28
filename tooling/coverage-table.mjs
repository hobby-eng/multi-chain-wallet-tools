// Coverage per module from Vitest's json-summary (pnpm test:coverage writes
// coverage/coverage-summary.json), as the Markdown tables of docs/dev/COVERAGE.md: the four metrics of
// the apps and packages and of the build and verification tooling, then the lines of every app and
// package under apps/ and packages/ on its own, the tooling apart.
//
//   node tooling/coverage-table.mjs [coverage/coverage-summary.json]
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isMainScript } from "./run-script.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
/** The metrics of the json-summary, in the order of the scope table's columns. */
const METRICS = Object.freeze(["lines", "statements", "branches", "functions"]);
const PRODUCT = "Apps and packages";

/** The module a measured file belongs to: "apps/<name>", "packages/<name>" or "tooling". */
export function moduleOf(file) {
  const parts = file.split("/");
  if ((parts[0] === "apps" || parts[0] === "packages") && parts.length > 2)
    return `${parts[0]}/${parts[1]}`;
  if (parts[0] === "tooling") return "tooling";
  return undefined;
}

/** Zero counts of every metric, and of files. */
function emptyCounts() {
  return {
    files: 0,
    ...Object.fromEntries(METRICS.map((metric) => [metric, { covered: 0, measured: 0 }])),
  };
}

/** `counts` plus `files` files whose metrics are `entry`'s, a json-summary entry or counts. */
function add(counts, entry, files) {
  counts.files += files;
  for (const metric of METRICS) {
    counts[metric].covered += entry[metric].covered;
    counts[metric].measured += entry[metric].measured ?? entry[metric].total;
  }
  return counts;
}

/**
 * Covered and measured counts of the four metrics, and the number of files, per module, from a
 * json-summary keyed by absolute paths; refuses a file outside apps, packages and tooling.
 */
export function countsByModule(summary, base = root) {
  const modules = new Map();
  for (const [path, entry] of Object.entries(summary)) {
    if (path === "total") continue;
    const name = moduleOf(relative(base, path).split("\\").join("/"));
    if (name === undefined)
      throw new Error(`Measured file outside apps, packages and tooling: ${path}`);
    modules.set(name, add(modules.get(name) ?? emptyCounts(), entry, 1));
  }
  return new Map([...modules].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

const count = (value) => value.toLocaleString("en-US");
function percent({ covered, measured }) {
  return measured === 0 ? "—" : `${((100 * covered) / measured).toFixed(2)}%`;
}
/** The counts of `modules` together. */
const sum = (modules) =>
  modules.reduce((total, [, counts]) => add(total, counts, counts.files), emptyCounts());

/**
 * The Markdown tables: the four metrics of the apps and packages and of the tooling; the lines of
 * the product's modules with their total; the lines of the tooling.
 */
export function coverageTables(modules) {
  const product = [...modules].filter(([name]) => name !== "tooling");
  const tooling = [...modules].filter(([name]) => name === "tooling");
  const scopeRow = (name, counts) =>
    `| ${name} | ${METRICS.map((metric) => `${percent(counts[metric])} (${count(counts[metric].covered)} / ${count(counts[metric].measured)})`).join(" | ")} |`;
  const row = (name, { files, lines }) =>
    `| ${name} | ${count(files)} | ${count(lines.covered)} | ${count(lines.measured)} | ${percent(lines)} |`;
  const head = [
    "| Module | Files | Covered lines | Measured lines | Coverage |",
    "| --- | ---: | ---: | ---: | ---: |",
  ];
  return [
    "| Scope | Lines | Statements | Branches | Functions |",
    "| --- | ---: | ---: | ---: | ---: |",
    scopeRow(PRODUCT, sum(product)),
    scopeRow("Tooling", sum(tooling)),
    "",
    ...head,
    ...product.map(([name, counts]) => row(`\`${name}\``, counts)),
    row(`**${PRODUCT}**`, sum(product)),
    "",
    ...head,
    ...tooling.map(([name, counts]) => row(`\`${name}\``, counts)),
  ].join("\n");
}

if (isMainScript(import.meta.url)) {
  const file = resolve(process.argv[2] ?? `${root}/coverage/coverage-summary.json`);
  const summary = JSON.parse(readFileSync(file, "utf8"));
  console.log(coverageTables(countsByModule(summary)));
}
