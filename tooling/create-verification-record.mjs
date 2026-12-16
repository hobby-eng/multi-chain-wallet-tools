import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { assertUnlinkedFolders, replaceFile } from "./replace-file.mjs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BUILD_PROFILES,
  getToolBuild,
  profileToolIds,
  VERIFICATION_RECORD_NAME,
} from "./build-profiles.mjs";
import { admitBuildArguments, optionValue } from "./build-arguments.mjs";
import { createBuildInfo } from "./build-metadata.mjs";
import { sidecarRecords } from "./page-sidecar.mjs";
import { pinnedPnpm, SOURCE_REPOSITORY_URL, readReleaseMetadata } from "./project-metadata.mjs";
import { TOOLCHAIN_PINS } from "./toolchain-pins.mjs";
import { VendoredMhfePackage } from "./vendored-mhfe-package.mjs";
import { WASM_MODULES } from "./wasm-modules.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
// Every option is known and given once: a typo fails before any work instead of choosing a
// narrower check (AUD-036-BLD002).
admitBuildArguments(process.argv.slice(2), { values: ["--mode"] });
const mode = optionValue(process.argv.slice(2), "--mode") ?? "full";
if (!["full", "ci", "bundle"].includes(mode))
  throw new Error("Verification record mode must be full, ci, or bundle.");
const release = readReleaseMetadata(root);
const digest = (path) =>
  createHash("sha256")
    .update(readFileSync(resolve(root, path)))
    .digest("hex");
const artifacts = [];
for (const profile of Object.values(BUILD_PROFILES)) {
  for (const toolId of profileToolIds(profile)) {
    const tool = getToolBuild(profile, toolId);
    const path = `dist/${tool.artifactRelativePath}`;
    if (!existsSync(resolve(root, path)))
      throw new Error(`Cannot record missing artifact: ${path}`);
    const sha256 = digest(path);
    if (!sidecarRecords(resolve(root, path), sha256, tool.artifactName)) {
      throw new Error(`Cannot record artifact with an invalid sidecar: ${path}`);
    }
    artifacts.push({
      profile: profile.id,
      tool: toolId,
      path,
      bytes: readFileSync(resolve(root, path)).byteLength,
      sha256,
    });
  }
}
// The project's own WASM modules, from their catalog, each a flat folder of generated files, and
// the vendored MHFE package with its nested folders, as its own inventory lists them.
const wasmFiles = [
  ...WASM_MODULES.flatMap(({ packageDirectory }) => {
    const directory = `packages/${packageDirectory}/generated`;
    return readdirSync(resolve(root, directory))
      .sort()
      .map((name) => `${directory}/${name}`);
  }),
  ...new VendoredMhfePackage(root).files(),
];
const wasm = wasmFiles.map((path) => ({
  path,
  bytes: readFileSync(resolve(root, path)).byteLength,
  sha256: digest(path),
}));
let commit = process.env.VERIFICATION_COMMIT;
let dirty = process.env.VERIFICATION_DIRTY === "true";
if (commit === undefined) {
  try {
    commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    dirty =
      execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).trim() !== "";
  } catch {
    commit = "unavailable";
  }
}
if (commit !== "unavailable" && !/^[0-9a-f]{40}$/u.test(commit))
  throw new Error("VERIFICATION_COMMIT must be a full lowercase Git commit.");
const manifest = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const provenanceReport = JSON.parse(
  readFileSync(resolve(root, "dist/dependency-provenance.json"), "utf8"),
);
const dependencyProvenance = {
  lockedDependencies: provenanceReport.lockedDependencies,
  github: provenanceReport.github.map(({ id, repository, reference, commit }) => ({
    id,
    repository,
    reference,
    commit,
  })),
  localSources: provenanceReport.localSources,
};
const pnpm = pinnedPnpm(manifest);
const record = {
  schema: `${SOURCE_REPOSITORY_URL}/blob/main/docs/verification-record.schema.json`,
  schemaVersion: 1,
  project: manifest.name,
  version: release.version,
  sourceDate: release.releaseDate,
  commit,
  dirty,
  sourceFingerprint: createBuildInfo(root, BUILD_PROFILES["multi-chain"]).fingerprint,
  verification: {
    command:
      mode === "full" ? "pnpm verify" : mode === "ci" ? "pnpm verify:ci" : "pnpm release:bundle",
    result: mode === "bundle" ? "artifacts-recorded" : "passed",
    checks:
      mode === "bundle"
        ? []
        : [
            "metadata-and-project-facts",
            "typescript",
            "dependency-provenance",
            "vitest",
            "dip13-differential",
            "orchard-stream-and-wasm",
            "cryptographic-self-tests",
            "artifact-build-and-profile-gates",
            "reproducible-html",
            "release-bundle-integrity",
            ...(mode === "full" ? ["rust"] : []),
          ],
  },
  toolchain: {
    node: readFileSync(resolve(root, ".node-version"), "utf8").trim(),
    pnpm: pnpm.version,
    // The SHA-512 of pnpm's npm package and of the packages of its program, which bind the record
    // to the pnpm that the canonical container checks.
    pnpmSha512: pnpm.sha512,
    pnpmExecutableSha512: pnpm.executableSha512,
    rust: TOOLCHAIN_PINS.rust,
    wasmBindgen: TOOLCHAIN_PINS.wasmBindgen,
    typescript: manifest.devDependencies.typescript,
    vitest: manifest.devDependencies.vitest,
    playwright: manifest.devDependencies.playwright,
  },
  artifacts,
  wasm,
  dependencyProvenance,
  attestation: {
    localSignature: false,
    releaseMechanism:
      "GitHub Actions build-provenance attestation (OIDC) over published release assets",
  },
};
const target = resolve(root, "dist", VERIFICATION_RECORD_NAME);
// Written as a new file that takes the name, never through a link (AUD-036-BLD001).
assertUnlinkedFolders(root, target);
replaceFile(target, `${JSON.stringify(record, null, 2)}\n`);
console.log(
  `Created ${basename(target)} for ${artifacts.length} HTML artifacts and ${wasm.length} generated WASM files.`,
);
