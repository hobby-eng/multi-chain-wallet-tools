import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const req = createRequire(resolve("package.json"));
const { parse } = req("./node_modules/.pnpm/@babel+parser@7.29.14/node_modules/@babel/parser");
const d = "docs/audits/AUD-039-evidence/";
const read = (p) => readFileSync(p, "utf8");
const inventory = JSON.parse(read(d + "inventory.json"));
const files = new Set(inventory.map((x) => x.path));
const config = JSON.parse(read("tsconfig.json")).compilerOptions.paths;
const direct = new Map(),
  candidates = [],
  lengths = [],
  loc = {},
  ranges = {},
  defs = {};
for (const path of files) {
  if (
    !/^(apps|packages|tooling|test)\//.test(path) ||
    !/\.([cm]?js|ts)$/.test(path) ||
    /\/(generated|fixtures)\//.test(path)
  )
    continue;
  const src = read(path),
    tree = parse(src, {
      plugins: path.endsWith(".ts") ? ["typescript"] : [],
      sourceType: "unambiguous",
      tokens: true,
    });
  const lines = new Set();
  for (const t of tree.tokens) {
    if (typeof t.type === "string" || t.type.label === "eof") continue;
    for (let j = t.loc.start.line; j <= t.loc.end.line; j++) lines.add(j);
  }
  const l = src.split("\n");
  for (const i of lines) if (!l[i - 1]?.trim()) lines.delete(i);
  loc[path] = lines.size;
  if (lines.size > 800) lengths.push([path, lines.size, l[0].includes("oxlint-disable max-lines")]);
  const pkg = path.split("/").slice(0, 2).join("/");
  for (const n of tree.program.body) {
    if (
      n.type === "ImportDeclaration" &&
      n.source.value.startsWith("@ckd/") &&
      path.includes("/src/")
    ) {
      for (const [pattern, [to]] of Object.entries(config)) {
        const name = n.source.value,
          base = pattern.replace(/\*$/, "");
        if (pattern.endsWith("*") ? !name.startsWith(base) : name !== base) continue;
        const target = to.slice(2).replace("*", name.slice(base.length)).replace(/\.js$/, ".ts");
        if (!files.has(target) || target.startsWith(pkg + "/")) continue;
        for (const s of n.specifiers)
          if (s.imported?.name)
            direct.set(target + "#" + s.imported.name, path + ":" + n.loc.start.line);
      }
    }
    if (n.type === "ExportNamedDeclaration" && n.declaration) {
      const a = n.declaration;
      for (const id of [a.id?.name, ...(a.declarations || []).map((v) => v.id?.name)].filter(
        Boolean,
      )) {
        defs[path + "#" + id] = {
          line: n.loc.start.line,
          doc: !!n.leadingComments?.some(
            (x) => x.type === "CommentBlock" && x.value.startsWith("*"),
          ),
        };
      }
    }
  }
  const visits = [];
  function visit(n) {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) {
      n.forEach(visit);
      return;
    }
    if (!n.type) return;
    if (/Function|Method/.test(n.type) && n.body?.type === "BlockStatement") {
      const start = n.loc.start.line,
        end = n.loc.end.line;
      let c = 0;
      for (let i = start; i <= end; i++) if (lines.has(i)) c++;
      if (c > 150)
        visits.push([
          start,
          c,
          l
            .slice(Math.max(start - 4, 0), start)
            .join(" ")
            .includes("max-lines-per-function"),
        ]);
    }
    for (const k in n) if (!/^(loc|tokens|.*Comments|comments)$/.test(k)) visit(n[k]);
  }
  visit(tree.program);
  if (visits.length) ranges[path] = visits;
}
for (const [k, from] of direct)
  if (defs[k] && !defs[k].doc) candidates.push([k, defs[k].line, from]);
const total = Object.values(loc).reduce((a, b) => a + b, 0);
console.log({
  files: Object.keys(loc).length,
  total,
  directImports: direct.size,
  unmatchedDocs: candidates.length,
  longFiles: lengths.length,
  longFunctions: Object.values(ranges).flat().length,
});
console.log(lengths);
console.log(candidates.slice(0, 3));
writeFileSync(
  d + "rules.json",
  JSON.stringify(
    { loc, lengths, ranges, candidates, imports: Object.fromEntries(direct) },
    null,
    2,
  ) + "\n",
);
