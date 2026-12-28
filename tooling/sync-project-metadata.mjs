import { replaceFiles } from "./replace-file.mjs";
import { admitBuildArguments } from "./build-arguments.mjs";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WASM_MODULES } from "./wasm-modules.mjs";
import { ProjectMetadata } from "./project-metadata.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Every option is known and given once: a typo fails before any work (AUD-036-BLD002).
admitBuildArguments(process.argv.slice(2), { flags: ["--check"] });
const checkOnly = process.argv.includes("--check");
const release = new ProjectMetadata(root).release;
const changes = new Map();

function stage(relativePath, transform) {
  const path = resolve(root, relativePath);
  const before = readFileSync(path, "utf8");
  const after = transform(before);
  if (after === before) return;
  changes.set(relativePath, after);
}

function replaceRequired(text, pattern, replacement, label) {
  if (!pattern.test(text))
    throw new Error(`Cannot synchronize ${label}: expected marker is missing.`);
  return text.replace(pattern, replacement);
}

for (const workspaceRoot of ["apps", "packages"]) {
  for (const entry of readdirSync(resolve(root, workspaceRoot), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const relativePath = `${workspaceRoot}/${entry.name}/package.json`;
    try {
      stage(relativePath, (text) => {
        const manifest = JSON.parse(text);
        manifest.version = release.version;
        return `${JSON.stringify(manifest, null, 2)}\n`;
      });
    } catch (cause) {
      if (cause?.code !== "ENOENT") throw cause;
    }
  }
}

for (const rustPackage of WASM_MODULES.map(({ packageDirectory }) => packageDirectory)) {
  const version = release.version;
  stage(`packages/${rustPackage}/rust/Cargo.toml`, (text) =>
    replaceRequired(
      text,
      new RegExp(`^(\\[package\\]\\nname = "${rustPackage}"\\nversion = ")[^"]+(")`, "mu"),
      `$1${version}$2`,
      `${rustPackage} Rust package version`,
    ),
  );
  stage(`packages/${rustPackage}/rust/Cargo.lock`, (text) =>
    replaceRequired(
      text,
      new RegExp(`(\\[\\[package\\]\\]\\nname = "${rustPackage}"\\nversion = ")[^"]+(")`, "u"),
      `$1${version}$2`,
      `${rustPackage} Rust lock version`,
    ),
  );
}
// The executable Key Derivation Tool carries the release version too.
stage("apps/key-derivation/launcher/Cargo.toml", (text) =>
  replaceRequired(
    text,
    /^(\[package\]\nname = "key-derivation-launcher"\nversion = ")[^"]+(")/mu,
    `$1${release.version}$2`,
    "key-derivation-launcher package version",
  ),
);
stage("apps/key-derivation/launcher/Cargo.lock", (text) =>
  replaceRequired(
    text,
    /(\[\[package\]\]\nname = "key-derivation-launcher"\nversion = ")[^"]+(")/u,
    `$1${release.version}$2`,
    "key-derivation-launcher lock version",
  ),
);
stage("docs/THIRD_PARTY_NOTICES.md", (text) => {
  let next = text;
  for (const rustPackage of WASM_MODULES.map(({ packageDirectory }) => packageDirectory)) {
    const version = release.version;
    next = replaceRequired(
      next,
      new RegExp(`^(${rustPackage}\\s+)[0-9]+\\.[0-9]+\\.[0-9]+(\\s+)`, "mu"),
      `$1${version}$2`,
      `${rustPackage} notice version`,
    );
  }
  return next;
});
// Audit dates, reviewed commits and evidence records are not release metadata.

const releaseNotes = `docs/releases/${release.notesTag}.md`;
stage(releaseNotes, (text) => {
  let next = replaceRequired(
    text,
    /^# Multi-Chain Wallet Tools v[0-9]+\.[0-9]+\.[0-9]+$/mu,
    `# Multi-Chain Wallet Tools ${release.notesTag}`,
    "release-note title",
  );
  next = replaceRequired(
    next,
    /carry version [0-9]+\.[0-9]+\.[0-9]+\./u,
    `carry version ${release.version}.`,
    "release-note version",
  );
  return next;
});

if (changes.size === 0) {
  console.log(`Project metadata is synchronized at ${release.tag} (${release.releaseDate}).`);
} else if (checkOnly) {
  throw new Error(
    `Project metadata is out of sync with package.json: ${[...changes.keys()].join(", ")}. Run pnpm metadata:sync.`,
  );
} else {
  // All of them or none (AUD-037-BLD003), through no linked folder (AUD-036-BLD001).
  replaceFiles(
    [...changes].map(([relativePath, text]) => ({ path: resolve(root, relativePath), data: text })),
  );
  console.log(`Synchronized ${changes.size} file(s) to ${release.tag} (${release.releaseDate}).`);
}
