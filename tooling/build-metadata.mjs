import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { CHECKSUM_MANIFEST_NAME } from "./build-profile-definitions.mjs";
import { readReleaseMetadata } from "./project-metadata.mjs";
import { byCodeUnits } from "./code-unit-order.mjs";
import { WASM_CATALOG } from "./wasm-modules.mjs";

const ignoredDirectoryNames = new Set([".git", ".pnpm-store", "node_modules", "target"]);

/**
 * The folders in which a local run of a fuzz crate's targets leaves its corpus, its crash artifacts
 * and its coverage, as cargo-fuzz names them, for every fuzz crate of the catalog. Git ignores
 * them, so a tree that holds them still counts as clean. The source fingerprint leaves them out,
 * and so must .dockerignore, which the container check holds to this list
 * (reproducible-container.mjs): a fuzz run then changes neither a page nor the canonical build's
 * context.
 */
export const FUZZ_OUTPUT_FOLDERS = Object.freeze(
  WASM_CATALOG.fuzzCrates().flatMap(({ fuzzDirectory }) =>
    ["corpus", "artifacts", "coverage"].map((folder) => `${fuzzDirectory}/${folder}`),
  ),
);
const ignoredFolders = new Set(FUZZ_OUTPUT_FOLDERS);

function collectFiles(root, relativePath, output) {
  const absolute = resolve(root, relativePath);
  if (statSync(absolute).isFile()) {
    output.push(relativePath);
    return;
  }
  for (const entry of readdirSync(absolute).sort()) {
    const path = join(relativePath, entry);
    if (ignoredDirectoryNames.has(entry) || ignoredFolders.has(path.replaceAll("\\", "/")))
      continue;
    collectFiles(root, path, output);
  }
}

/**
 * The build identity a page shows in its Release passport: the version, the fingerprint of the
 * source tree, the edition, and the release's checksum file that lists the page's SHA-256.
 */
export function createBuildInfo(root, profile, composition = {}) {
  const release = readReleaseMetadata(root);
  const files = [];
  for (const path of [
    ".dockerignore",
    "Dockerfile.reproducible",
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "tsconfig.json",
    "vitest.config.ts",
    "apps",
    "packages",
    "test",
    "tooling",
  ])
    collectFiles(root, path, files);

  const hash = createHash("sha256");
  for (const file of files.sort(byCodeUnits)) {
    const normalized = file.replaceAll("\\", "/");
    hash.update(normalized);
    hash.update("\0");
    hash.update(readFileSync(resolve(root, file)));
    hash.update("\0");
  }
  return {
    version: release.version,
    releaseDate: release.releaseDate,
    fingerprint: hash.digest("hex"),
    checksumFile: CHECKSUM_MANIFEST_NAME,
    profile: profile.id,
    edition: profile.editionName,
    releaseRepository: profile.releaseRepository,
    ...composition,
  };
}
