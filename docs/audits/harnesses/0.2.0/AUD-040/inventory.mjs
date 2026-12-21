import { readFileSync as read, writeFileSync as write } from "node:fs";
import path from "node:path";
import { parse } from "../../../node_modules/.pnpm/@babel+parser@7.29.14/node_modules/@babel/parser/lib/index.js";
import { TOOL_MANIFESTS } from "../../../tooling/tool-manifests.mjs";
const text = (name) => read(name, "utf8");
const dir = path.dirname(new URL(import.meta.url).pathname);
const inputs = (name) =>
  Object.fromEntries(
    text(dir + "/" + name)
      .trim()
      .split("\n")
      .map((s) => [s.slice(66), s.slice(0, 64)]),
  );
const files = inputs("source.sha256"),
  paths = JSON.parse(text("tsconfig.json")).compilerOptions.paths;
const root = "apps/key-derivation/";
const resolve = (id, s) => {
  let a = s.startsWith(".") ? path.join(path.dirname(id), s) : s;
  for (const [pattern, [t]] of Object.entries(paths)) {
    const prefix = pattern.replace(/\*$/u, "");
    if (s === pattern || (pattern.endsWith("*") && s.startsWith(prefix)))
      a = path.normalize(t.replace("*", s.slice(prefix.length)));
  }
  return [a, a.replace(/\.js$/u, ".ts"), a + ".ts", a + "/index.ts"].find((p) => files[p]) ?? s;
};
const seen = {},
  all = Object.keys(files);
const todo = all.filter(
  (f) =>
    f.startsWith(root) ||
    (/^packages\/(coin-protocols|crypto-core|wallet-recovery|shared-ui|recovery-backup|verification|export-core|secret-boundary|[\w-]+-wasm)\//.test(
      f,
    ) &&
      !f.includes("/generated/")) ||
    (f.includes("/key-derivation/") && f.includes("/generated/")) ||
    /^(tooling\/(?:.*derivation.*|.*wasm.*|.*rust.*|.*profile.*|.*manifest.*|.*launcher.*|.*matrix.*|browser-cases\/(?:bip|mhfe|seedqr|mnemocode|slip39|wallet-matcher|message-signing|cardano|dash-keys|recovery).*)|Dockerfile.*|\.github\/workflows\/.*|docs\/(?:HELP|ARCHITECTURE|VERIFICATION|BROWSER_ACCEPTANCE|BUILD_MODULES|audits\/TARGETS)\.md|package.json|pnpm-lock.yaml)$/.test(
      f,
    ),
);
for (const id of todo) {
  if (seen[id]) continue;
  const row = (seen[id] = { sha256: files[id] });
  if (/\.(?:m?js|ts)$/.test(id)) {
    const raw = text(id);
    const tree = parse(raw, {
      sourceType: "module",
      plugins: ["typescript", "importAttributes", "explicitResourceManagement"],
    });
    const deps = new Set(),
      exports = new Set();
    for (const n of tree.program.body) {
      if (n.source?.value) deps.add(n.source.value);
      if (n.type.startsWith("Export")) {
        if (n.type === "ExportDefaultDeclaration") exports.add("default");
        if (n.type === "ExportAllDeclaration") exports.add("*");
        for (const spec of n.specifiers ?? []) exports.add(spec.exported?.name);
        if (n.declaration?.id?.name) exports.add(n.declaration.id.name);
        for (const dec of n.declaration?.declarations ?? []) exports.add(dec.id.name);
      }
    }
    for (const [, s] of raw.matchAll(/\bimport\(\s*["']([^"']+)["']/g)) deps.add(s);
    row.exports = [...exports].filter(Boolean);
    row.imports = [...deps].map((s) => resolve(id, s));
    for (const p of row.imports) if (files[p] && !p.startsWith("apps/") && !seen[p]) todo.push(p);
  } else if (id.endsWith(".rs"))
    row.exports = [
      ...text(id).matchAll(/\bpub(?:\(crate\))? (?:unsafe )?(?:fn|struct|enum|mod|trait) (\w+)/g),
    ].map((m) => m[1]);
}
const controls = [
  ...text(root + "src/index.html").matchAll(
    /<(button|input|select|textarea|form|dialog)\b([^>]*)>/g,
  ),
].map(([, tag, attrs]) => ({
  tag,
  ...Object.fromEntries(
    [...attrs.matchAll(/\b(id|type|name|data-doc|aria-controls)="([^"]*)"/g)].map((m) => [
      m[1],
      m[2],
    ]),
  ),
}));
const manifest = TOOL_MANIFESTS["key-derivation"];
const counters = {
  workspace: all.length,
  app: Object.keys(seen).filter((f) => f.startsWith(root)).length,
  inventoried: Object.keys(seen).length,
  parsed: Object.values(seen).filter((r) => r.imports).length,
  exportNames: Object.values(seen).reduce((n, r) => n + (r.exports?.length ?? 0), 0),
  controls: controls.length,
  coins: manifest.coins.length,
  features: manifest.features.length,
};
const missing = [
  ...new Set(
    Object.values(seen)
      .flatMap((x) => x.imports ?? [])
      .filter((p) => /^(@ckd\/|\.)/.test(p)),
  ),
];
for (const [key, obj] of Object.entries({
  "procedure-hashes": inputs("procedures"),
  inventory: { counters, manifest, controls, unresolvedOrVirtual: missing, files: seen },
}))
  write(dir + "/" + key + ".json", JSON.stringify(obj, null, 2) + "\n");
console.log(counters, manifest, missing.slice(0, 18), missing.length);
if (counters.app === 0 || missing.length > 0) process.exitCode = 1;
