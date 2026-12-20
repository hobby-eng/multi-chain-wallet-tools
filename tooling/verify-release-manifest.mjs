import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { profileArtifacts, profileOfCommand, releaseArtifactPath } from "./build-profiles.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const dist = resolve(root, "dist");
const profile = profileOfCommand();
const manifest = readFileSync(resolve(root, profile.manifestPath), "utf8").trim().split("\n");
const prefix = `${profile.outputDirectory}/`;
const expectedNames = new Set(
  profileArtifacts(profile).map((name) => {
    if (!name.startsWith(prefix))
      throw new Error(`Release artifact is outside ${prefix}: ${name}.`);
    return name.slice(prefix.length);
  }),
);

if (manifest.length !== expectedNames.size)
  throw new Error(`SHA256SUMS must contain exactly ${expectedNames.size} release artifacts.`);
for (const line of manifest) {
  const match = /^([0-9a-f]{64})  ([a-z0-9-]+\/[A-Za-z0-9_.-]+)$/u.exec(line);
  if (match === null) throw new Error(`Malformed SHA256SUMS line: ${line}`);
  const [, recorded, name] = match;
  if (!expectedNames.delete(name))
    throw new Error(`Unexpected or duplicate release artifact: ${name}`);
  const path = releaseArtifactPath(dist, `${prefix}${name}`);
  const actual = createHash("sha256").update(readFileSync(path)).digest("hex");
  if (recorded !== actual) throw new Error(`Release manifest checksum mismatch for ${name}.`);
}
if (expectedNames.size !== 0)
  throw new Error(`Release manifest is missing: ${[...expectedNames].join(", ")}`);
console.log(`Verified ${profile.manifestPath} for ${profile.editionName} artifacts.`);
