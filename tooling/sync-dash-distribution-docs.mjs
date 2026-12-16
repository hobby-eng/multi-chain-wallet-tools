import { isMainScript } from "./run-script.mjs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { replaceFile } from "./replace-file.mjs";
import { dirname, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILD_PROFILES, getToolBuild, profileToolIds } from "./build-profiles.mjs";
import { parseKeyDerivationFeatures } from "./key-derivation-features.mjs";
import { desktopVersionNote } from "./key-derivation-launchers.mjs";
import {
  SOURCE_REPOSITORY_URL,
  formatEnglishList,
  readReleaseMetadata,
} from "./project-metadata.mjs";
import { RELEASE_LEGAL_NAMES } from "./release-legal-documents.mjs";
import { TOOL_MANIFESTS } from "./tool-manifests.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function renderDashDistributionDocs(sourceRoot, sourceSha) {
  if (!/^[0-9a-f]{40}$/u.test(sourceSha))
    throw new Error("Documentation source must be a full Git commit SHA.");
  const release = readReleaseMetadata(sourceRoot);
  const profile = BUILD_PROFILES["dash-community"];
  const modules = profileToolIds(profile).map((toolId) => {
    const features =
      toolId === "key-derivation"
        ? parseKeyDerivationFeatures(profile, []).selected
        : TOOL_MANIFESTS[toolId].features;
    return `| ${getToolBuild(profile, toolId).documentTitle} | ${features.length === 0 ? "Base coin support" : features.map((feature) => `\`${feature}\``).join(", ")} |`;
  });
  const values = {
    VERSION: release.version,
    RELEASE_DATE: release.releaseDate,
    SOURCE_SHA: sourceSha,
    MODULE_TABLE: ["| Tool | Build modules |", "| --- | --- |", ...modules].join("\n"),
    // The licence and notice files every release carries, from the list the bundle scripts copy.
    RELEASE_LEGAL_FILES: formatEnglishList(RELEASE_LEGAL_NAMES.map((name) => `\`${name}\``)),
    // What the Dash Deriver page itself says about getting its executable version, its file name
    // as code, so that Markdown keeps <platform> as text.
    DESKTOP_VERSION_NOTE: desktopVersionNote(profile).markdown,
  };
  const files = new Map();
  for (const name of ["README.md", "SECURITY.md"]) {
    const template = readFileSync(
      resolve(sourceRoot, "docs/distributions/dash-community", name),
      "utf8",
    );
    const content = template.replace(/\{\{([A-Z_]+)\}\}/gu, (_, key) => {
      if (!Object.hasOwn(values, key)) throw new Error(`Unknown documentation placeholder: ${key}`);
      return values[key];
    });
    files.set(name, content);
  }
  for (const name of ["ATTRIBUTION.md", "THIRD_PARTY_NOTICES.md", "LICENSE"]) {
    const source = readFileSync(resolve(sourceRoot, name), "utf8");
    const content = source.replace(/\]\(([^\s)]+)\)/gu, (match, target) => {
      if (target.startsWith("#") || /^[a-z][a-z0-9+.-]*:/iu.test(target)) return match;
      const path = posix.normalize(target);
      return `](${SOURCE_REPOSITORY_URL}/blob/${sourceSha}/${path})`;
    });
    files.set(name, content);
  }
  const evidence = {
    sourceRepository: SOURCE_REPOSITORY_URL,
    sourceCommit: sourceSha,
    sourceVersion: release.version,
    files: Object.fromEntries(
      [...files].map(([name, content]) => [
        name,
        createHash("sha256").update(content).digest("hex"),
      ]),
    ),
  };
  files.set("documentation-source.json", `${JSON.stringify(evidence, null, 2)}\n`);
  return files;
}

if (isMainScript(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "--output" || !args[1]) {
    throw new Error(
      "Usage: node tooling/sync-dash-distribution-docs.mjs --output <distribution-directory>",
    );
  }
  const output = resolve(args[1]);
  if (output === root)
    throw new Error("Distribution output must not overwrite the canonical source root.");
  const sourceSha = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
  }).trim();
  const files = renderDashDistributionDocs(root, sourceSha);
  mkdirSync(output, { recursive: true });
  // Each file is written as a new file that takes its name, never through a link at its place
  // (AUD-036-BLD001).
  for (const [name, content] of files) replaceFile(resolve(output, name), content);
  console.log(`Synchronized ${files.size} Dash documentation files from ${sourceSha}.`);
}
