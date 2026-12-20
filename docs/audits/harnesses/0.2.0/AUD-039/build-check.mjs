import { parseBuildProfile, profileArtifacts } from "../../../tooling/build-profiles.mjs";
import {
  parseKeyDerivationFeatures,
  customKeyDerivationArtifact,
} from "../../../tooling/key-derivation-features.mjs";
import { basename, win32 } from "node:path";
import { readFileSync, existsSync } from "node:fs";
const paths = new Set(
  readFileSync("docs/audits/AUD-039-evidence/tree.txt", "utf8")
    .trim()
    .split("\n")
    .map((x) => x.split("\t")[1]),
);
const links = Array.from(
  readFileSync("docs/audits/0.1.5.md", "utf8").matchAll(/\]\(\.\.\/\.\.\/(dist\/[^)]+\.html)\)/g),
  (m) => m[1],
);
console.log({
  links: links.length,
  present: links.filter((x) => existsSync(x)).length,
  tracked: links.filter((x) => paths.has(x)).length,
});
for (const id of ["multi-chain", "dash-community"]) {
  const p = parseBuildProfile(["--profile", id]),
    dist = "C:\\out\\dist";
  const names = profileArtifacts(p);
  console.log(id, {
    names: names.length,
    win32Mismatch: names.filter((n) => win32.relative(dist, win32.resolve(dist, n)) !== n).length,
  });
  if (id === "multi-chain") {
    const f = parseKeyDerivationFeatures(p, ["--exclude", "mhfe"]);
    const leaf = basename(customKeyDerivationArtifact(process.cwd(), p, f));
    console.log({ basenameBytes: Buffer.byteLength(leaf) });
  }
}
