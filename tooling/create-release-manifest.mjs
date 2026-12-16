import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { assertUnlinkedFolders, replaceFile } from "./replace-file.mjs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { profileArtifacts, profileOfCommand } from "./build-profiles.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const dist = resolve(root, "dist");
const profile = profileOfCommand();
const artifacts = profileArtifacts(profile);
const lines = artifacts.map((name) => {
  const path = resolve(dist, name);
  if (!existsSync(path)) throw new Error(`Release artifact is missing: dist/${name}.`);
  const prefix = `${profile.outputDirectory}/`;
  if (!name.startsWith(prefix)) throw new Error(`Release artifact is outside ${prefix}: ${name}.`);
  const manifestName = name.slice(prefix.length);
  return `${createHash("sha256").update(readFileSync(path)).digest("hex")}  ${manifestName}`;
});
const manifest = resolve(root, profile.manifestPath);
// Written as a new file that takes the name, never through a link (AUD-036-BLD001).
assertUnlinkedFolders(root, manifest);
replaceFile(manifest, `${lines.join("\n")}\n`);
console.log(`Created ${profile.manifestPath} for ${profile.editionName} artifacts.`);
