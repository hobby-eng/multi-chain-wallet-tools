import { runNodeScript } from "./run-script.mjs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILD_PROFILES, getToolBuild, profileToolIds } from "./build-profiles.mjs";
import { createBuildMatrixPlan, createBuildMatrixSmokePlan } from "./build-matrix-plan.mjs";
import { admitProfileSelections } from "./build-selection.mjs";
import { admitBuildArguments, admitBuildModes, TOOL_BUILD_OPTIONS } from "./build-arguments.mjs";
import { replaceFile } from "./replace-file.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
admitBuildArguments(process.argv.slice(2), {
  values: ["--tool", ...TOOL_BUILD_OPTIONS],
  flags: ["--matrix", "--smoke", "--check", "--plan"],
});
admitBuildModes(process.argv.slice(2));
const requested = process.argv.includes("--profile")
  ? process.argv[process.argv.indexOf("--profile") + 1]
  : process.argv.find((arg) => arg.startsWith("--profile="))?.slice("--profile=".length);
const profileIds = requested === undefined ? Object.keys(BUILD_PROFILES) : [requested];
const requestedTool = process.argv.includes("--tool")
  ? process.argv[process.argv.indexOf("--tool") + 1]
  : process.argv.find((arg) => arg.startsWith("--tool="))?.slice("--tool=".length);
const featureArgs = [];
for (let index = 2; index < process.argv.length; index += 1) {
  const argument = process.argv[index];
  if (
    argument.startsWith("--features=") ||
    argument.startsWith("--exclude=") ||
    argument.startsWith("--coins=") ||
    argument.startsWith("--exclude-coins=") ||
    argument.startsWith("--output=")
  ) {
    featureArgs.push(argument);
  } else if (
    ["--features", "--exclude", "--coins", "--exclude-coins", "--output"].includes(argument)
  ) {
    featureArgs.push(argument);
    if (process.argv[index + 1] !== undefined) featureArgs.push(process.argv[++index]);
  }
}
const selectiveBuild = featureArgs.length > 0 || requestedTool !== undefined;
const selectedTool = requestedTool ?? (featureArgs.length > 0 ? "key-derivation" : undefined);

if (process.argv.some((argument) => argument === "--tool" || argument.startsWith("--tool="))) {
  if (
    requestedTool === undefined ||
    requestedTool.trim() === "" ||
    !Object.values(BUILD_PROFILES).some((profile) =>
      profileToolIds(profile).includes(requestedTool),
    )
  ) {
    throw new Error(
      `Unknown or missing --tool value "${requestedTool ?? ""}". Expected: ${profileToolIds(BUILD_PROFILES["multi-chain"]).join(", ")}.`,
    );
  }
}
const hasOutput = featureArgs.some(
  (argument) => argument === "--output" || argument.startsWith("--output="),
);
if (hasOutput && requested === undefined) {
  throw new Error(
    "--output requires an explicit --profile so one path cannot be reused by both editions.",
  );
}

const runBuild = (script, args) => runNodeScript(script, args, { throwOnFailure: true });

function runBuildMatrix({ checkOnly = false, planOnly = false, smoke = false } = {}) {
  const plan = smoke
    ? createBuildMatrixSmokePlan(profileIds, requestedTool)
    : createBuildMatrixPlan(profileIds, requestedTool);
  const counts = new Map();
  for (const { profileId, toolId } of plan) {
    const key = `${profileId}/${toolId}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if (planOnly) {
    for (const [scope, count] of counts) console.log(`${scope}: ${count} builds`);
    console.log(
      `Total: ${plan.length} ${smoke ? "smoke " : ""}builds. No artifacts were generated.`,
    );
    return;
  }
  const records = [];
  const temporaryRoot = checkOnly ? mkdtempSync(join(tmpdir(), "ckd-build-matrix-")) : null;
  try {
    for (const [index, job] of plan.entries()) {
      const script = getToolBuild(BUILD_PROFILES[job.profileId], job.toolId).buildScript;
      if (script === undefined) throw new Error(`Missing build script for ${job.toolId}.`);
      const output = resolve(root, job.relativePath);
      const buildOutput =
        temporaryRoot === null
          ? output
          : resolve(temporaryRoot, `${String(index + 1).padStart(5, "0")}.html`);
      mkdirSync(resolve(buildOutput, ".."), { recursive: true });
      const args = ["--profile", job.profileId, "--coins", job.coins.join(",")];
      if (job.features.length > 0) args.push("--features", job.features.join(","));
      args.push("--output", buildOutput);
      runBuild(script, args);
      if (checkOnly) continue;
      const bytes = readFileSync(buildOutput);
      records.push({
        profile: job.profileId,
        tool: job.toolId,
        coins: job.coins,
        features: job.features,
        path: job.relativePath,
        bytes: statSync(buildOutput).size,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      });
    }
    if (checkOnly) {
      console.log(`Successfully compiled ${plan.length} matrix variants.`);
      return;
    }
    const index = resolve(root, "dist", "build-matrix", "matrix-index.json");
    mkdirSync(resolve(index, ".."), { recursive: true });
    // Written as a new file that takes the name, never through a link at its place.
    replaceFile(index, `${JSON.stringify({ schemaVersion: 1, artifacts: records }, null, 2)}\n`);
    console.log(`Built ${records.length} matrix artifacts; index: ${relative(root, index)}`);
  } finally {
    if (temporaryRoot !== null) rmSync(temporaryRoot, { recursive: true, force: true });
  }
}

if (process.argv.includes("--matrix")) {
  const smoke = process.argv.includes("--smoke");
  runBuildMatrix({
    checkOnly: smoke || process.argv.includes("--check"),
    planOnly: process.argv.includes("--plan"),
    smoke,
  });
  process.exit(0);
}

for (const profileId of profileIds) {
  if (BUILD_PROFILES[profileId] === undefined) {
    throw new Error(
      `Unknown build profile "${profileId}". Expected multi-chain or dash-community.`,
    );
  }
}
// Every profile admits the selection before the first page is written (AUD-042-BLD002).
if (selectiveBuild)
  admitProfileSelections(
    selectedTool,
    profileIds.map((profileId) => BUILD_PROFILES[profileId]),
    featureArgs,
  );
for (const profileId of profileIds) {
  for (const toolId of profileToolIds(BUILD_PROFILES[profileId])) {
    if (selectedTool !== undefined && toolId !== selectedTool) continue;
    const script = getToolBuild(BUILD_PROFILES[profileId], toolId).buildScript;
    if (script === undefined) throw new Error(`Missing build script for ${toolId}.`);
    runBuild(script, ["--profile", profileId, ...(selectedTool === toolId ? featureArgs : [])]);
  }
  if (selectiveBuild) continue;
  const manifest = spawnSync(
    process.execPath,
    [resolve(root, "tooling/create-release-manifest.mjs"), "--profile", profileId],
    { cwd: root, stdio: "inherit" },
  );
  if (manifest.error !== undefined) throw manifest.error;
  if (manifest.status !== 0) process.exit(manifest.status ?? 1);
}
