import { readFileSync as read, writeFileSync as write } from "node:fs";
import path from "node:path";
import { parse } from "../../../node_modules/.pnpm/@babel+parser@7.29.14/node_modules/@babel/parser/lib/index.js";
import { TOOL_MANIFESTS } from "../../../tooling/tool-manifests.mjs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
const hash = (raw) => createHash("sha256").update(raw).digest("hex");
const text = (name) => {
  let raw = read(name);
  if (!name.startsWith("/") && hash(raw) !== files[name]) {
    raw = execFileSync("git", ["show", "a2c35ee9:" + name], { maxBuffer: 33554432 });
    if (hash(raw) !== files[name]) throw new Error(name);
  }
  return raw.toString("utf8");
};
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
const tools = ["discovery-scanner", "activity-viewer"];
const roots = tools.map((t) => "apps/" + t + "/");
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
    roots.some((r) => f.startsWith(r)) ||
    /^(packages\/(public-data-providers|wallet-recovery|dash-network|dash-shielded-wasm)\/|tooling\/(.*(?:discovery|scanner|activity-viewer|stablecoin).*|browser-cases\/(?:account-coin|cardano|core-|evm-network|exact-key|orchard|scanner|seed-history|watch-only).*|build-html-profiles.mjs|profile-template.mjs|tool-manifests.mjs|build-profiles.mjs|tool-build-policy.mjs|build-matrix-plan.mjs)|test\/oracles\/bip32_oracle.py|docs\/(?:HELP|ARCHITECTURE|VERIFICATION|BROWSER_ACCEPTANCE|EXPORT_SCHEMA|BUILD_MODULES|audits\/TARGETS)\.md|README.md|package.json|tsconfig.json|pnpm-lock.yaml)/u.test(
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
      plugins: [
        ["typescript", { dts: id.endsWith(".d.ts") }],
        "importAttributes",
        "explicitResourceManagement",
      ],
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
const controls = roots.flatMap((root) =>
  [
    ...text(root + "src/index.html").matchAll(
      /<(button|input|select|textarea|form|dialog)\b([^>]*)>/g,
    ),
  ].map(([, tag, attrs]) => ({
    root,
    tag,
    ...Object.fromEntries(
      [...attrs.matchAll(/\b(id|type|name|data-doc|aria-controls)="([^"]*)"/g)].map((m) => [
        m[1],
        m[2],
      ]),
    ),
  })),
);
const manifest = Object.fromEntries(tools.map((t) => [t, TOOL_MANIFESTS[t]]));
const counters = {
  workspace: all.length,
  app: Object.keys(seen).filter((f) => roots.some((r) => f.startsWith(r))).length,
  inventoried: Object.keys(seen).length,
  parsed: Object.values(seen).filter((r) => r.imports).length,
  exportNames: Object.values(seen).reduce((n, r) => n + (r.exports?.length ?? 0), 0),
  controls: controls.length,
  perApp: roots.map((r) => [
    r,
    all.filter((f) => f.startsWith(r)).length,
    controls.filter((c) => c.root === r).length,
  ]),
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
console.log(counters, missing);
for (const file of process.argv.slice(2)) {
  const html = read(file, "utf8");
  console.log(file, Buffer.byteLength(html), hash(html));
  for (const tag of ["script", "style"]) {
    const snippets = [
      ...html.matchAll(new RegExp("<" + tag + "[^>]*>([\\s\\S]*?)</" + tag + ">", "g")),
    ];
    const matches = snippets.filter((m) =>
      html.includes("sha256-" + createHash("sha256").update(m[1]).digest("base64")),
    );
    console.log(tag, "inline content hashes present", matches.length, "of", snippets.length);
  }
}
