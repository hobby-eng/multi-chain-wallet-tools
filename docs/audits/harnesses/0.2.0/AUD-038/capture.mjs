import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const workspace = resolve(root, "..");
const output = resolve(root, "docs/audits/AUD-038-evidence");
mkdirSync(output, { recursive: true });
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const run = (command, args) => {
  try {
    return execFileSync(command, args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch (error) {
    return `UNAVAILABLE: ${error.message}`;
  }
};
const commit = run("git", ["rev-parse", "HEAD"]);
const tracked = run("git", ["ls-files", "-z"]).split("\0").filter(Boolean).sort();
const files = tracked.map((path) => {
  const bytes = readFileSync(resolve(root, path));
  return { path, bytes: bytes.length, sha256: sha256(bytes) };
});
const fingerprint = sha256(files.map((row) => `${row.path}\0${row.sha256}\n`).join(""));
const status = run("git", ["status", "--porcelain=v1"]);
const procedurePaths = [
  ".github/audits/FULL_AUDIT_GUIDE_V2.md",
  ".github/audits/AUDIT_STANDARD.md",
  ".github/audits/AUDIT_TEMPLATE.md",
  ".github/audits/audit-report.schema.json",
  ".github/audits/audit-report-rust.schema.json",
  ".github/audits/audit-version.schema.json",
];
const procedures = Object.fromEntries(procedurePaths.map((path) => [path, sha256(readFileSync(resolve(workspace, path)))]));
const targetsPath = resolve(root, "docs/audits/TARGETS.md");
procedures["docs/audits/TARGETS.md"] = existsSync(targetsPath) ? sha256(readFileSync(targetsPath)) : null;
const listFiles = (directory) => {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return listFiles(path);
    if (!entry.isFile()) return [];
    const bytes = readFileSync(path);
    return [{ path: relative(root, path), bytes: bytes.length, sha256: sha256(bytes) }];
  });
};
const snapshot = {
  auditId: "AUD-038",
  auditStartedUtc: "2026-12-17T19:58:19Z",
  capturedUtc: new Date().toISOString(),
  repository: run("git", ["remote", "get-url", "origin"]),
  branch: run("git", ["branch", "--show-current"]),
  commit,
  tree: run("git", ["rev-parse", "HEAD^{tree}"]),
  packageVersion: JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")).version,
  baselineWorkingTree: "clean product source; only prior audit records differ",
  statusAtCapture: status,
  trackedFileCount: files.length,
  sourceFingerprint: fingerprint,
  files,
  artifactsBefore: listFiles(resolve(root, "dist")).sort((a, b) => a.path.localeCompare(b.path)),
};
writeFileSync(resolve(output, "snapshot.json"), `${JSON.stringify(snapshot, null, 2)}\n`);
writeFileSync(resolve(output, "procedure-hashes.json"), `${JSON.stringify(procedures, null, 2)}\n`);
const environment = {
  capturedUtc: new Date().toISOString(),
  os: run("uname", ["-a"]),
  architecture: run("uname", ["-m"]),
  node: run("node", ["--version"]),
  nodePath: run("which", ["node"]),
  pnpm: run("pnpm", ["--version"]),
  pnpmPath: run("which", ["pnpm"]),
  python: run("python3", ["--version"]),
  cargo: run(resolve(workspace, "workingspace/cargo/bin/cargo"), ["--version"]),
  rustc: run(resolve(workspace, "workingspace/cargo/bin/rustc"), ["--version"]),
  wasmBindgen: run(resolve(workspace, "workingspace/cargo/bin/wasm-bindgen"), ["--version"]),
  docker: run("docker", ["--version"]),
  playwright: JSON.parse(readFileSync(resolve(root, "node_modules/playwright/package.json"), "utf8")).version,
  chromium: run(resolve(root, "node_modules/.bin/playwright"), ["--version"]),
  memory: readFileSync("/proc/meminfo", "utf8").split("\n").filter((line) => /^(?:MemTotal|MemAvailable|SwapTotal|SwapFree):/u.test(line)),
};
writeFileSync(resolve(output, "environment.json"), `${JSON.stringify(environment, null, 2)}\n`);
writeFileSync(resolve(output, "environment.log"), `${Object.entries(environment).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join("; ") : value}`).join("\n")}\n`);
console.log(JSON.stringify({ commit, trackedFileCount: files.length, sourceFingerprint: fingerprint, statusAtCapture: status }));
