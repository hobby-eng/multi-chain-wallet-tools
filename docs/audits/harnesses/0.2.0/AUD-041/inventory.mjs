import { readFileSync as read, writeFileSync as write } from "node:fs";
import path from "node:path";
import { parse } from "../../../node_modules/.pnpm/@babel+parser@7.29.14/node_modules/@babel/parser/lib/index.js";
import { TOOL_MANIFESTS } from "../../../tooling/tool-manifests.mjs";
import { execFileSync } from "node:child_process";
const text = (name) =>
  name.startsWith("/")
    ? read(name, "utf8")
    : execFileSync("git", ["show", "4cfaef87:" + name], {
        encoding: "utf8",
        maxBuffer: 32 * 1024 * 1024,
      });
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
const root = "apps/psbt-inspector/";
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
    /^(tooling\/(?:.*inspector.*|browser-cases\/(?:bip38-lifecycle|descriptor-path-knowledge)\.mjs|build-html-profiles.mjs|profile-template.mjs|tool-manifests.mjs|build-profiles.mjs|tool-build-policy.mjs)|test\/oracles\/(?:inspector_coins|bip38)_oracle.py|docs\/(?:HELP|ARCHITECTURE|VERIFICATION|BROWSER_ACCEPTANCE|BUILD_MODULES|audits\/TARGETS)\.md|README.md|package.json|tsconfig.json|pnpm-lock.yaml)$/.test(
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
const manifest = TOOL_MANIFESTS["psbt-inspector"];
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

for (const [n, file] of process.argv.slice(2).entries()) {
  const html = read(file, "utf8"),
    prior = read(
      "../tmp/manual-test/" + ["multi-chain", "dash-community"][n] + "/" + path.basename(file),
      "utf8",
    );
  function norm(t) {
    for (const el of ["script", "style"]) {
      const matches = [
        ...t.matchAll(new RegExp("<" + el + "[^>]*>([\\s\\S]*?)</" + el + ">", "g")),
      ];
      if (
        matches.length !== 1 ||
        !t.includes(
          el + "-src 'sha256-" + createHash("sha256").update(matches[0][1]).digest("base64") + "'",
        )
      )
        throw Error(el);
    }
    return t
      .replace(/script-src 'sha256-[^']+'/, "script-src 'HASH'")
      .replace(/fingerprint:"[0-9a-f]{64}"/, 'fingerprint:"HASH"');
  }
  const digest = (t) => createHash("sha256").update(t).digest("hex");
  console.log(
    file,
    digest(html),
    digest(prior),
    "CSP checked. Same excluding fingerprint and script hash",
    norm(html) === norm(prior),
  );
}
import { createHash } from "node:crypto";
