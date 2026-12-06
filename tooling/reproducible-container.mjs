// What the canonical container is built from, as the container check holds it
// (verify-reproducible-container.mjs): the bytes of Dockerfile.reproducible, pinned by their
// SHA-256, the ignore file that Docker reads for it, and the one step with which the workflows
// build it.
//
// The check runs on the host before Docker reads the file: in `pnpm check`, and first in
// tooling/build-reproducible.mjs, which then builds the same tree with fixed flags and copies the
// image's /dist out itself. ci.yml, full-wasm.yml and release.yml build the file through that
// script, in a step whose text canonicalBuildProblem fixes, after the checkout and the pinned Node
// alone. A run inside the image vouches for nothing once the file has changed, since the changed
// file chooses what runs there.
//
// The pin holds the file's bytes, and the rules below hold the text of the workflows around the
// build, not what the runner makes of it: the job's `if:`, the runner's own environment, the code
// of the pinned actions, the steps after the build and the other workflows are not read (the
// residual risk "The pin holds the Dockerfile, not the builder" in SECURITY_AUDIT.md).

import { createHash } from "node:crypto";
import { lstatSync } from "node:fs";
import { resolve } from "node:path";
import { FUZZ_OUTPUT_FOLDERS } from "./build-metadata.mjs";
import {
  entry,
  parseWorkflowYaml,
  text,
  workflowJobs,
  WorkflowYamlError,
} from "./workflow-yaml.mjs";
import GRANT_PINS from "./workflow-grant-scripts.json" with { type: "json" };

/**
 * The SHA-256 of Dockerfile.reproducible as last reviewed. A reviewed change of the file pins its
 * new hash here, in the same commit.
 */
export const DOCKERFILE_SHA256 = "47e3d3b2081257e07e91647b6ae8312c918ba3b6fc1e6e506ee54510bac3b105";

/**
 * Why `bytes`, the contents of Dockerfile.reproducible, are not the file as reviewed, whose SHA-256
 * is `pin`, or undefined. The message names the new hash, for the commit that reviews the change.
 */
export function dockerfilePinProblem(bytes, pin = DOCKERFILE_SHA256) {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 === pin) return undefined;
  return `Dockerfile.reproducible has the SHA-256 ${sha256}, not the reviewed ${pin}. Review the change, then pin its hash in tooling/reproducible-container.mjs in the same commit.`;
}

// Docker reads this file, where it exists, in place of .dockerignore for Dockerfile.reproducible.
const DOCKERFILE_IGNORE = "Dockerfile.reproducible.dockerignore";

/**
 * Why the tree at `root` holds an entry that Docker would read for Dockerfile.reproducible in place
 * of the checked .dockerignore, or undefined. A link counts, whatever it leads to.
 */
export function ignoreFileProblem(root) {
  try {
    lstatSync(resolve(root, DOCKERFILE_IGNORE));
  } catch (cause) {
    if (cause?.code === "ENOENT") return undefined;
    throw cause;
  }
  return `${DOCKERFILE_IGNORE} would replace the checked .dockerignore.`;
}

/**
 * What .dockerignore keeps out of the build context: git's data, installed packages, the build's
 * outputs, and the fuzz target's outputs, which the source fingerprint leaves out too
 * (build-metadata.mjs).
 */
const CONTEXT_EXCLUSIONS = Object.freeze([
  ".git",
  "node_modules",
  ".pnpm-store",
  "dist",
  "**/target",
  ...FUZZ_OUTPUT_FOLDERS,
]);

/**
 * Why `text`, the contents of .dockerignore, lets one of those folders into the build context, or
 * keeps out the GitHub workflows that the canonical container verifies, or undefined. Each entry is
 * read as a whole line.
 */
export function dockerignoreProblem(text) {
  const ignored = text.split(/\r?\n/u);
  const missing = CONTEXT_EXCLUSIONS.find((excluded) => !ignored.includes(excluded));
  if (missing !== undefined) return `.dockerignore must exclude ${missing}`;
  if (ignored.includes(".github") || ignored.includes(".github/**"))
    return ".dockerignore must include the GitHub workflows verified inside the canonical container.";
  return undefined;
}

// The one step with which a workflow builds Dockerfile.reproducible: the orchestrator, which runs
// the container check first, then builds the same tree and copies its /dist out.
export const BUILD_STEP = "./tooling/build-reproducible.sh";
// The runner of the job that builds.
const BUILD_RUNNER = "ubuntu-24.04";
// The keys that job may set: none that gives it an environment, a shell, a working directory, a
// container, a matrix, a grant or a failure that the run does not stop at. Its `if:` is not read.
const BUILD_JOB_KEYS = ["name", "if", "needs", "runs-on", "timeout-minutes", "outputs", "steps"];
// The steps of that job before the build, in this order, each `uses:` its action at the commit
// that workflow-grant-scripts.json pins (CI-01) with exactly these inputs: the checkout, and the
// Node that the orchestrator needs, since it runs TypeScript modules of the checkout.
const STEPS_BEFORE_BUILD = [
  ["actions/checkout", { "persist-credentials": "false" }],
  [
    "actions/setup-node",
    { "node-version-file": ".node-version", "package-manager-cache": "false" },
  ],
];
// A line that builds otherwise: one that runs Docker, or the orchestrator in another text.
const OTHER_BUILD = /\bdocker\b|\bbuild-reproducible\.(?:sh|mjs)\b/u;

/** The keys of the mapping `node` outside `allowed`. */
const keysOutside = (node, allowed) =>
  [...(node?.kind === "mapping" ? node.entries.keys() : [])].filter(
    (key) => !allowed.includes(key),
  );

/**
 * Why `step` is not `uses: <action>@<pinned commit>` with exactly `inputs` and no other key than
 * `name`, or undefined.
 */
function pinnedStepProblem(step, [action, inputs]) {
  const uses = `${action}@${GRANT_PINS.actions[action].commit}`;
  const given = entry(step, "with");
  const names = given?.kind === "mapping" ? [...given.entries.keys()] : [];
  const exact =
    keysOutside(step, ["name", "uses", "with"]).length === 0 &&
    text(entry(step, "uses")) === uses &&
    names.length === Object.keys(inputs).length &&
    Object.entries(inputs).every(([name, value]) => text(entry(given, name)) === value);
  if (exact) return undefined;
  const written = Object.entries(inputs).map(([name, value]) => `${name}: ${value}`);
  return `is not \`uses: ${uses}\` with ${written.join(" and ")} alone`;
}

/** Why the job `job`, which builds in its step `index`, is refused, or undefined. */
function buildJobProblem(job, index) {
  const step = job.steps[index];
  const stepKey = keysOutside(step, ["name", "run"])[0];
  if (stepKey !== undefined)
    return `its build step sets \`${stepKey}:\`; that step has a name and \`run: ${BUILD_STEP}\` alone`;
  const jobKey = keysOutside(job.node, BUILD_JOB_KEYS)[0];
  if (jobKey !== undefined)
    return `job ${job.id}, which builds, sets \`${jobKey}:\`; such a job sets only ${BUILD_JOB_KEYS.join(", ")}`;
  const runner = text(entry(job.node, "runs-on"));
  if (runner !== BUILD_RUNNER)
    return `job ${job.id}, which builds, runs on \`${runner ?? "no runner"}\`, not on ${BUILD_RUNNER}`;
  if (index !== STEPS_BEFORE_BUILD.length)
    return `job ${job.id} builds in its step ${index + 1}; before it, it runs the checkout and the pinned Node alone, in this order`;
  for (const [position, expected] of STEPS_BEFORE_BUILD.entries()) {
    const problem = pinnedStepProblem(job.steps[position], expected);
    if (problem !== undefined) return `step ${position + 1} of job ${job.id} ${problem}`;
  }
  return undefined;
}

/**
 * Why the workflow `source` does not build Dockerfile.reproducible exactly once, through one step
 * `run: ./tooling/build-reproducible.sh` of the job described above, or undefined. Every other
 * `run:` line that names Docker or the orchestrator, and every `uses:` that names Docker, is
 * refused. A workflow that the strict reader refuses is refused with its line.
 */
export function canonicalBuildProblem(source) {
  let workflow;
  try {
    workflow = parseWorkflowYaml(source);
  } catch (cause) {
    if (!(cause instanceof WorkflowYamlError)) throw cause;
    return `line ${cause.line} holds ${cause.reason}, outside the plain YAML that the check reads`;
  }
  const workflowKey = ["env", "defaults"].find((key) => workflow.entries.has(key));
  if (workflowKey !== undefined)
    return `it sets \`${workflowKey}:\` for every job, the one that builds among them`;
  const jobs = workflowJobs(workflow);
  if (jobs === undefined) return "it has no jobs mapping that the check can read";
  const builds = [];
  for (const job of jobs) {
    if (!job.stepsReadable) return `job ${job.id} has steps that the check cannot read`;
    for (const [index, step] of job.steps.entries()) {
      // Docker's own actions and container actions run Docker too; GitHub matches names in any case.
      const action = text(entry(step, "uses"));
      if (action !== undefined && /\bdocker\b/iu.test(action))
        return `job ${job.id} uses \`${action}\`; a workflow builds Dockerfile.reproducible only in the step \`run: ${BUILD_STEP}\``;
      const script = text(entry(step, "run"));
      if (script === BUILD_STEP) {
        builds.push({ job, index });
        continue;
      }
      // A line joined with the next at a backslash before its line break, as the shell joins them.
      const line = (script ?? "")
        .replaceAll("\\\n", "")
        .split("\n")
        .find((command) => OTHER_BUILD.test(command));
      if (line !== undefined)
        return `job ${job.id} runs \`${line.trim()}\`; a workflow builds Dockerfile.reproducible only in the step \`run: ${BUILD_STEP}\``;
    }
  }
  if (builds.length !== 1)
    return `it runs \`${BUILD_STEP}\` in ${builds.length} steps; it builds Dockerfile.reproducible in one`;
  return buildJobProblem(builds[0].job, builds[0].index);
}
