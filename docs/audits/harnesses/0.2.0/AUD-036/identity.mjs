import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const evidence = resolve(root, "docs/audits/AUD-036-evidence");
const snapshot = JSON.parse(readFileSync(resolve(evidence, "snapshot.json"), "utf8"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const changed = [];
for (const row of snapshot.files) {
  const current = sha256(readFileSync(resolve(root, row.path)));
  if (current !== row.sha256) changed.push({ path: row.path, before: row.sha256, after: current });
}
const unexpected = changed.filter((row) => row.path !== "docs/audits/README.md");
const status = execFileSync("git", ["status", "--porcelain=v1"], { cwd: root, encoding: "utf8" }).trimEnd();
const result = {
  checkedUtc: new Date().toISOString(),
  commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
  baselineFiles: snapshot.files.length,
  changed,
  unexpected,
  status,
  matches: unexpected.length === 0 && status.split("\n").every((line) => line === " M docs/audits/README.md" || line.startsWith("?? docs/audits/")),
};
writeFileSync(resolve(evidence, "final-source-identity.json"), `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result));
if (!result.matches) process.exitCode = 1;
