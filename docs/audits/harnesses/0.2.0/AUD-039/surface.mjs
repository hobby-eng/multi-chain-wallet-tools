import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const req = createRequire(resolve("package.json"));
const { parse } = req("./node_modules/.pnpm/@babel+parser@7.29.14/node_modules/@babel/parser");
const d = "docs/audits/AUD-039-evidence/";
const read = (p) => readFileSync(p, "utf8");
const write = (p, v) => writeFileSync(d + p + ".json", JSON.stringify(v, null, 2) + "\n");
const sha = (b) => createHash("sha256").update(b).digest("hex");
const { TOOL_MANIFESTS } = await import(resolve("tooling/tool-manifests.mjs"));
const { BUILD_PROFILES } = await import(resolve("tooling/build-profiles.mjs"));
const { scripts, version } = req("./package.json");
const surface = {
  version,
  scripts,
  tools: TOOL_MANIFESTS,
  profiles: BUILD_PROFILES,
  controls: {},
  packages: {},
  crates: [],
  binaries: {},
  errors: [],
};
const ledger = Array.from(
  read("../.github/audits/FULL_AUDIT_GUIDE_V2.md").matchAll(/^### (CHECK-([A-Z]+)-\d+) — (.+)$/gm),
  ([, checkId, group, subject]) => ({
    checkId,
    group,
    subject,
    owner:
      {
        "CHECK-FUN-001": "Recovery",
        "CHECK-FUN-004": "Inspector",
        "CHECK-FUN-005": "Inspector",
        "CHECK-FUN-006": "Recovery",
        "CHECK-FUN-007": "Public applications",
        "CHECK-API-003": "Public applications",
        "CHECK-DOC-003": "Distribution",
      }[checkId] ?? (group === "BLD" ? "Distribution" : "Coordinator"),
  }),
);
assert.equal(ledger.length, 40);
write("plan", ledger);
const files = read(d + "source.sha256")
  .trimEnd()
  .split("\n")
  .map((row) => ({ path: row.slice(66), sha256: row.slice(0, 64) }));
const roots = read(d + "tree.txt")
  .trimEnd()
  .split("\n");
assert.equal(files.length, roots.length);
const operations = {},
  modules = {},
  exceptions = [];
for (const [i, entry] of files.entries()) {
  const { path } = entry,
    bytes = readFileSync(path);
  assert.equal(sha(bytes), entry.sha256);
  const [meta, name] = roots[i].split("\t");
  assert.equal(path, name);
  assert.equal(
    createHash("sha1")
      .update("blob " + bytes.length + "\0")
      .update(bytes)
      .digest("hex"),
    meta.split(" ").at(-1),
  );
  entry.bytes = bytes.length;
  entry.scope = path.startsWith("docs/audits/")
    ? "archive"
    : path.includes("/generated/")
      ? "generated"
      : path.includes("/tests/") || path.includes(".test.")
        ? "tests"
        : path.startsWith("apps/") || path.startsWith("packages/")
          ? path.split("/").slice(0, 2).join("/")
          : path.split("/")[0];
  entry.method = "hash and path";
  if (path.endsWith(".wasm")) {
    const mod = new WebAssembly.Module(bytes);
    surface.binaries[path] = {
      imports: WebAssembly.Module.imports(mod),
      exports: WebAssembly.Module.exports(mod),
    };
    entry.method = "module validation, interface";
    continue;
  }
  if (bytes.includes(0)) continue;
  const s = bytes.toString();
  entry.lines = s.split("\n").length - Number(s.endsWith("\n"));
  if (path.endsWith("/package.json") || path === "package.json") {
    const p = JSON.parse(s);
    surface.packages[path] = { name: p.name, exports: p.exports, imports: p.imports };
  }
  if (path.endsWith("Cargo.toml")) surface.crates.push(path);
  if (path.endsWith(".html")) {
    surface.controls[path] = Array.from(
      s.matchAll(/<(button|input|select|textarea|details|dialog|a)\b([^>]*)>/gi),
      (m) => [
        m[1],
        m[2].match(/\bid="([^"]+)"/)?.[1],
        m[2].match(/\btype="([^"]+)"/)?.[1],
        s.slice(0, m.index).split("\n").length,
      ],
    );
    entry.method = "template controls";
  }
  if (path.endsWith(".rs")) {
    operations[path] = s
      .split("\n")
      .flatMap((line, j) =>
        /\bpub\b|fn main\(|#\[wasm_bindgen/.test(line) ? [[j + 1, line.trim().slice(0, 120)]] : [],
      );
    entry.method = "declaration markers";
  }
  if (!/\.(?:ts|[cm]?js)$/.test(path)) continue;
  const marks = [],
    refs = [],
    own = [];
  try {
    const tree = parse(s, {
      sourceType: "unambiguous",
      plugins: path.endsWith(".ts") ? [["typescript", { dts: path.endsWith(".d.ts") }]] : [],
      attachComment: false,
    });
    for (const n of tree.program.body) {
      if (n.source?.value) refs.push(n.source.value);
      if (n.type.startsWith("Export"))
        marks.push([
          n.loc.start.line,
          n.type,
          n.declaration?.id?.name ??
            n.declaration?.declarations?.map((v) => v.id?.name) ??
            n.specifiers?.map((v) => v.exported?.name) ??
            n.source?.value,
        ]);
    }
    function visit(x) {
      if (!x || typeof x !== "object") return;
      if (Array.isArray(x)) {
        for (const y of x) visit(y);
        return;
      }
      if (!x.type) return;
      if (
        /^(ClassMethod|ClassProperty|TSMethodSignature|TSPropertySignature|TSDeclareMethod)$/.test(
          x.type,
        ) &&
        x.accessibility !== "private"
      )
        marks.push([x.loc.start.line, x.type, x.key?.name ?? x.key?.value]);
      if (x.type === "CallExpression" && x.callee.type === "Import" && x.arguments[0]?.value)
        refs.push(x.arguments[0].value);
      if (x.type === "CallExpression" && ["it", "test", "describe"].includes(x.callee.name))
        own.push(x.loc.start.line);
      for (const [k, v] of Object.entries(x))
        if (!["loc", "comments", "extra"].includes(k) && typeof v === "object") visit(v);
    }
    visit(tree.program);
    entry.method = "AST declarations and imports";
    entry.tests = own.length;
    operations[path] = marks;
    modules[path] = refs;
    if (entry.lines > 800 || s.includes("oxlint-disable"))
      exceptions.push({
        path,
        lines: entry.lines,
        scope: entry.scope,
        reason: s.match(/[^\n]*oxlint-disable[^\n]*/)?.[0]?.slice(0, 150),
      });
  } catch (e) {
    surface.errors.push([path, e.message]);
  }
}
write("inventory", files);
write("surface", surface);
write("operations", operations);
write("imports", modules);
write("line-review", exceptions);
console.log(
  JSON.stringify({
    files: files.length,
    bytes: files.reduce((n, v) => n + v.bytes, 0),
    fingerprint: sha(read(d + "source.sha256")),
    methods: Object.fromEntries(
      Object.entries(Object.groupBy(files, (x) => x.method)).map(([k, v]) => [k, v.length]),
    ),
    binaries: Object.keys(surface.binaries).length,
    markers: Object.values(operations).flat().length,
    controls: Object.values(surface.controls).flat().length,
    crates: surface.crates.length,
    packages: Object.keys(surface.packages).length,
    commands: Object.keys(scripts).length,
    issues: surface.errors,
  }),
);
assert.equal(surface.errors.length, 0);
