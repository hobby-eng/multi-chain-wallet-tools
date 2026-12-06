// Gate for the grants of GitHub Actions jobs (CORE-55, CI-02). On a hosted runner every step of a
// job can read the runner's memory (it has passwordless sudo), so a step that is never given the
// job's token, its OIDC request token or a secret can still take them: the grants of a job reach
// all the code that job runs. So:
//
// - A job with a grant runs only reviewed scripts. A grant is a write scope, `id-token` or
//   `attestations` (the repository's default token counts where a workflow sets no permissions), or
//   a repository secret. Each `run:` script of such a job must equal, byte for byte, a script that
//   workflow-grant-scripts.json names by repository, workflow, job and step and pins by SHA-256,
//   with the shell (its own, or that of the defaults) and the working directory it was reviewed
//   with, and hold only printable ASCII, tabs and line breaks, so that its review reads what runs;
//   any other script is refused. Such a job also:
//   - runs on an `ubuntu-` runner;
//   - uses only actions/checkout (a `ref` written out, a `path` of named folders), at most once,
//     actions/download-artifact (as every job of a writing workflow, below, into named folders of
//     runner.temp, or of the workspace when the job has no checkout) and actions/attest (a
//     `subject-path` of named folders, with an optional final `*`), only when the job has no
//     checkout, without other inputs;
//   - sets only the variables listed below, in an env: mapping;
//   - has no container, service, called workflow, default shell other than bash, or `${{ }}` inside
//     a script.
//   A named folder's name starts with a letter or a digit: no `.`, `..` or `.git`, so a path's text
//   stays in the workspace. A link in a checked-out tree could still lead such a path elsewhere,
//   into a `.git` or out of the workspace; with one checkout and no attest beside it, no path
//   that an admitted action takes meets a checked-out tree. The paths of a pinned script are its
//   review's.
// - A workflow in which any job holds a grant, a write scope or a secret, restores no Actions cache
//   and takes artifacts only from its own run, in every job. Every job's runtime token can write
//   the cache of its branch and replace the artifacts of its run, so its steps use only the actions
//   that workflow-grant-scripts.json pins (matched without regard to case, as GitHub matches them),
//   with their inputs given as a mapping and read in lower case, as the runner hands them on:
//   setup-node with `package-manager-cache: false`, no input that enables a cache, and
//   download-artifact with only `artifact-ids`, an output that a job this job needs defines,
//   and a `path`. An output that comes out empty downloads every artifact of the run: one of a
//   job not needed, or one its job does not define, is refused. The gate does not read an
//   output's value: one whose step did not run, or that names a step or an output that does not
//   exist, comes out empty all the same (see the residual risk named below).
// - Every action it admits runs at the commit that workflow-grant-scripts.json pins for it, which
//   is CI-01's. Another ref, a branch or a commit of a fork that GitHub resolves under the action's
//   name, would run code that no review saw beside the grant.
// - Every checkout drops its credentials (persist-credentials: false).
// - A key that differs from one the gate reads only by case is refused, not left unread.
//
// It does not read whether a step runs, in which order or under which condition, the values of the
// inputs and variables it admits, the triggers, the runner beyond its `ubuntu-` label, or which
// jobs a workflow runs after this check. The residual risk "The grant check reads only part of a
// workflow" in SECURITY_AUDIT.md names what this leaves open and what a refusal stops.
//
// The workflows are read as bytes with workflow-yaml.mjs, a strict reader that refuses every form
// outside the plain subset they are written in, so that no shape the gate would misread passes. It
// needs no package: the Dash distribution's documentation workflow runs it on that repository's
// workflows with Node alone.
//
//   node tooling/verify-workflow-grants.mjs [repository...]
//
// Without arguments it checks this repository. It checks this repository's workflows against the
// pins of this repository, and the workflows of any other directory, as the Dash distribution's
// checkout that its documentation workflow passes, against the pins of the Dash distribution.
// RELEASING.md says how a pinned script or action changes.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isMainScript } from "./run-script.mjs";
import {
  characterName,
  entry,
  parseWorkflowYaml,
  text,
  workflowJobs,
  WorkflowYamlError,
} from "./workflow-yaml.mjs";
import GRANT_PINS from "./workflow-grant-scripts.json" with { type: "json" };

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** The repository whose pins check this repository's workflows, as the pins name it. */
export const THIS_REPOSITORY = "multi-chain-wallet-tools";
// The only other repository with pins: the Dash distribution.
const DASH_DISTRIBUTION = "dash-wallet-tools";

/**
 * The scripts a job with a grant may run, each as reviewed (workflow-grant-scripts.json): its
 * repository, workflow, job and step, the shell and working directory it runs with (null where
 * neither the step nor the defaults set one), and the SHA-256 of its text as YAML decodes it
 * (`sha256sum` of the block's lines without their indentation, with one final line break for `|`).
 * The admission check is the same in both repositories.
 */
export const PINNED_SCRIPTS = Object.freeze(GRANT_PINS.scripts.map((pin) => Object.freeze(pin)));

/** The pinned scripts of `repository`, against which its workflows are checked. */
export const pinsOf = (repository) => PINNED_SCRIPTS.filter((pin) => pin.repository === repository);

/**
 * The actions that the gate admits, each with its commit and version (workflow-grant-scripts.json),
 * by its repository in lower case: those of CI-01's table in the workspace's ci.instructions.md.
 * Every job of a writing workflow may use them; a job with a grant only those of GRANTED_INPUTS.
 */
export const ACTION_PINS = new Map(Object.entries(GRANT_PINS.actions));

// The inputs that each action takes in a job with a grant, which may use no other action, and that
// download-artifact takes in every job of a writing workflow. Any other input would reach the grant
// without a script: a checkout of another repository that the pinned scripts then push, an
// attestation of a digest that no job made, an artifact of another run or repository.
const GRANTED_INPUTS = new Map([
  ["actions/attest", ["subject-path"]],
  ["actions/checkout", ["path", "persist-credentials", "ref"]],
  ["actions/download-artifact", ["artifact-ids", "path"]],
]);
// The keys that the gate reads in a workflow, a job, a step and their defaults, as GitHub spells
// them.
const READ_KEYS = [
  "container",
  "defaults",
  "env",
  "jobs",
  "name",
  "permissions",
  "run",
  "runs-on",
  "secrets",
  "services",
  "shell",
  "steps",
  "uses",
  "with",
  "working-directory",
];
// The variables that env: sets for a job with a grant. A variable can change what the pinned script
// runs: where a program is found (PATH), what bash reads first (BASH_ENV), what the loader adds
// (LD_PRELOAD), which configuration Git or gh reads (HOME, GIT_*), so no other name is set.
const GRANTED_VARIABLES = new Set([
  "DOCUMENTS",
  "GH_REPO",
  "GH_TOKEN",
  "PUSH_TOKEN",
  "RELEASE_TAG",
]);
// The scripts are reviewed for bash; an ubuntu- runner's default shell is bash.
const GRANTED_RUNNER = /^ubuntu-[\w.-]+$/u;
// An input that names a cache, in lower case: `cache`, `cache-dependency-path`,
// `package-manager-cache`, `cache_…`.
const CACHE_INPUT = /(?:^|[-_])cache(?:$|[-_])/u;
// Folders whose names start with a letter or a digit. No folder of such a path is `.`, `..` or
// `.git`, so its text names neither a checkout's Git folder, whose hooks and configuration
// (core.fsmonitor) Git runs, nor a folder of runner.temp whose name starts with `_`, where the
// runner keeps its own files. A link in a checked-out tree could still lead it there, so a job
// with a grant checks out once and attests nothing beside a checkout (the header).
const NAMED_FOLDERS = String.raw`[A-Za-z0-9][\w.-]*(?:/[A-Za-z0-9][\w.-]*)*`;
// Where download-artifact writes in a job with a grant: below runner.temp, or below the workspace
// when the job has no checkout; checkout writes below the workspace.
const TEMPORARY_PATH = new RegExp(String.raw`^\$\{\{ runner\.temp \}\}/${NAMED_FOLDERS}$`, "u");
const WORKSPACE_PATH = new RegExp(`^${NAMED_FOLDERS}$`, "u");
// What attest covers in a job with a grant: a file of named folders of the workspace, or every file
// of the last one (`*`).
const SUBJECT_PATH = new RegExp(String.raw`^${NAMED_FOLDERS}(?:/\*)?$`, "u");
// The artifact IDs download-artifact takes: an output of an earlier job of the same run, which the
// job names in its `needs:` and which that job defines in its `outputs:`.
const ARTIFACT_IDS = /^\$\{\{ needs\.([A-Za-z_][\w-]*)\.outputs\.([A-Za-z_][\w-]*) \}\}$/u;
// What a pinned script may not hold: anything but printable ASCII, tabs and line breaks, such as a
// bidirectional control, a zero-width character or a letter of another script that looks like
// another, all of which a review can misread.
const NOT_SCRIPT_TEXT = /[^\t\n\x20-\x7e]/u;

// ---- Reading the parsed workflow (entry, text and workflowJobs come from workflow-yaml.mjs).

/** The repository (and path) of a `uses:` reference, lowercased, as GitHub compares it. */
const actionOf = (uses) => uses.split("@")[0].toLowerCase();
/** The jobs that `job` names in its `needs:`, in lower case, as GitHub compares job IDs. */
function needsOf(job) {
  const needs = entry(job.node, "needs");
  const names = needs?.kind === "sequence" ? needs.items.map(text) : [text(needs)];
  return names.filter((name) => name !== undefined).map((name) => name.toLowerCase());
}

/** The shell that `defaults: run:` of `owner`, the workflow or a job, gives its scripts. */
const defaultShell = (owner) => text(entry(entry(entry(owner, "defaults"), "run"), "shell"));

/**
 * The inputs of a `uses:` step by their names in lower case, as the runner hands them to the action
 * (`INPUT_<NAME>`); undefined when `with:` is not a mapping, such as one expression. The reader
 * refuses two names that differ only by case.
 */
function inputsOf(step) {
  const inputs = entry(step, "with");
  if (inputs === undefined) return new Map();
  if (inputs.kind !== "mapping") return undefined;
  return new Map([...inputs.entries].map(([name, { value }]) => [name.toLowerCase(), value]));
}

/** Every scalar below `node`, for the expressions they hold. */
function scalarsOf(node) {
  if (node === undefined) return [];
  if (node.kind === "scalar") return [node];
  if (node.kind === "sequence") return node.items.flatMap(scalarsOf);
  if (node.kind === "mapping")
    return [...node.entries.values()].flatMap((item) => scalarsOf(item.value));
  return [];
}

/**
 * The expressions of `text` as GitHub reads them: each starts at `${{` and ends at the first `}}`
 * outside a string (strings take single quotes, and `''` in one stands for a quote); one without
 * an end runs to the end of the text.
 */
function expressionsIn(text) {
  const expressions = [];
  for (let start = text.indexOf("${{"); start !== -1;) {
    let end = start + 3;
    for (let quoted = false; end < text.length && (quoted || !text.startsWith("}}", end)); end += 1)
      if (text[end] === "'") quoted = !quoted;
    expressions.push(text.slice(start + 3, end));
    start = text.indexOf("${{", end + 2);
  }
  return expressions;
}

/**
 * The repository secrets that the expressions of `nodes` name, or "every secret" for the whole
 * context; GITHUB_TOKEN is the job's token. Names are compared without regard to case, as GitHub
 * compares context and property names.
 */
function secretsIn(nodes) {
  const secrets = new Set();
  for (const scalar of nodes.flatMap(scalarsOf))
    for (const expression of expressionsIn(scalar.value)) {
      if (!/\bsecrets\b/iu.test(expression)) continue;
      const names = [...expression.matchAll(/\bsecrets\s*\.\s*([A-Za-z_]\w*)/giu)].map(
        (match) => match[1],
      );
      if (names.length === 0 || /\bsecrets\b(?!\s*\.)/iu.test(expression))
        secrets.add("every secret");
      for (const name of names) if (name.toUpperCase() !== "GITHUB_TOKEN") secrets.add(name);
    }
  return [...secrets];
}

/** The write scopes of a `permissions:` node: `write-all`, `read-all`, or its scopes. */
function writeScopes(node) {
  if (text(node) === "write-all") return ["all scopes"];
  if (text(node) === "read-all") return [];
  if (node?.kind !== "mapping") return ["permissions the gate cannot read"];
  const scopes = [];
  for (const [scope, { value }] of node.entries) {
    if (!["read", "write", "none"].includes(text(value)))
      return ["permissions the gate cannot read"];
    if (text(value) === "write") scopes.push(scope);
  }
  return scopes;
}

/**
 * The jobs of a parsed workflow, each `{ id, line, node, steps, stepsReadable, writes, secrets,
 * outputs }`, `outputs` the names of its `outputs:` in lower case, as GitHub compares them.
 */
function jobsOf(workflow) {
  const permissions = workflow.entries.get("permissions");
  // A workflow without permissions leaves the repository's default token, which may write.
  const workflowWrites =
    permissions === undefined ? ["the default token's scopes"] : writeScopes(permissions.value);
  return workflowJobs(workflow)?.map((job) => {
    const own = entry(job.node, "permissions");
    const outputs = entry(job.node, "outputs");
    return {
      ...job,
      writes: own === undefined ? workflowWrites : writeScopes(own),
      secrets: [
        ...new Set([
          ...secretsIn([entry(workflow, "env"), job.node].filter(Boolean)),
          ...(entry(job.node, "secrets") === undefined ? [] : ["the secrets it passes on"]),
        ]),
      ],
      outputs: new Set(
        outputs?.kind === "mapping" ? [...outputs.entries.keys()].map((n) => n.toLowerCase()) : [],
      ),
    };
  });
}

// ---- The rules.

/** Why download-artifact gets another input than artifact-ids and path, or undefined. */
function downloadInputProblem(inputs) {
  const other = [...inputs.keys()].find(
    (name) => !GRANTED_INPUTS.get("actions/download-artifact").includes(name),
  );
  if (other === undefined) return undefined;
  return `gives actions/download-artifact the input ${other}; the gate admits artifact-ids and path alone`;
}

/**
 * Why download-artifact takes its artifact otherwise than by an output that a job in `needs`, the
 * jobs the step's job needs, defines, or undefined; `outputs` maps each job of the workflow, in
 * lower case, to the names of its outputs.
 */
function artifactIdsProblem(inputs, { needs, outputs }) {
  const ids = text(inputs.get("artifact-ids"));
  if (ids === undefined || ids.trim() === "")
    return "takes an artifact without its ID (artifact-ids)";
  const ofJob = ARTIFACT_IDS.exec(ids);
  if (ofJob === null)
    return `takes the artifact ${ids}, not by an earlier job's output (\${{ needs.<job>.outputs.<name> }})`;
  const [, job, name] = ofJob;
  if (!needs.includes(job.toLowerCase()))
    return `takes an artifact of job ${job}, which its job does not need; an empty ID would download every artifact of the run`;
  if (!outputs.get(job.toLowerCase())?.has(name.toLowerCase()))
    return `takes an artifact by the output ${name} of job ${job}, which that job does not define; an empty ID would download every artifact of the run`;
  return undefined;
}

/** Why `uses`, an admitted action, names another ref than its pinned commit, or undefined. */
function refProblem(uses) {
  const action = actionOf(uses);
  const { commit } = ACTION_PINS.get(action);
  if (uses.slice(uses.indexOf("@") + 1) === commit) return undefined;
  return `uses ${uses}, while the gate admits ${action} only at ${commit} (CI-01)`;
}

/**
 * The problems of a job without grants of a workflow in which a job holds a write scope;
 * `outputs` maps each job of the workflow to the names of its outputs.
 */
function writingWorkflowProblems(job, outputs) {
  const problems = [];
  const uses = text(entry(job.node, "uses"));
  if (uses !== undefined) problems.push({ line: job.line, reason: `calls the workflow ${uses}` });
  for (const step of job.steps) {
    const action = text(entry(step, "uses"));
    if (action === undefined) continue;
    const at = (reason) => problems.push({ line: step.line, reason });
    if (!ACTION_PINS.has(actionOf(action))) {
      at(`uses ${action}, which is not on the list for a workflow with a write grant`);
      continue;
    }
    const unpinned = refProblem(action);
    if (unpinned !== undefined) at(unpinned);
    const inputs = inputsOf(step);
    if (inputs === undefined) {
      at(`gives ${actionOf(action)} inputs the gate cannot read`);
      continue;
    }
    for (const [name, value] of inputs)
      if (CACHE_INPUT.test(name) && name !== "package-manager-cache" && text(value) !== "false")
        at(`restores a cache (${name})`);
    if (
      actionOf(action) === "actions/setup-node" &&
      text(inputs.get("package-manager-cache")) !== "false"
    )
      at("runs setup-node without package-manager-cache: false, which may restore npm's cache");
    if (actionOf(action) === "actions/download-artifact") {
      const refused =
        downloadInputProblem(inputs) ??
        artifactIdsProblem(inputs, { needs: needsOf(job), outputs });
      if (refused !== undefined) at(refused);
    }
  }
  return problems;
}

/** The checkouts of a job that keep their credentials in .git/config. */
function checkoutProblems(job) {
  return job.steps
    .filter((step) => actionOf(text(entry(step, "uses")) ?? "") === "actions/checkout")
    .filter((step) => text(inputsOf(step)?.get("persist-credentials")) !== "false")
    .map((step) => ({ line: step.line, reason: "checks out without persist-credentials: false" }));
}

/**
 * Why a `run:` step of a job with a grant is refused, if it is; `pins` are the pinned scripts of
 * the repository, and the shell is the step's own or that of the job's or workflow's defaults.
 */
function scriptProblem(step, where, job, workflow, pins) {
  const name = text(entry(step, "name"));
  const script = text(entry(step, "run"));
  if (name === undefined) return "runs a script in a step without a name, which no pin can name";
  if (script === undefined) return "runs a script the gate cannot read";
  if (script.includes("${{")) return "has an expression in its script; pass it through env:";
  const unreadable = NOT_SCRIPT_TEXT.exec(script);
  if (unreadable !== null)
    return `has ${characterName(unreadable[0])} in its script, which a review can misread`;
  const sha256 = createHash("sha256").update(script).digest("hex");
  const shell =
    text(entry(step, "shell")) ?? defaultShell(job.node) ?? defaultShell(workflow) ?? null;
  const workingDirectory = text(entry(step, "working-directory")) ?? null;
  const pinned = pins.filter(
    (pin) => pin.workflow === basename(where) && pin.job === job.id && pin.step === name,
  );
  if (pinned.length === 0)
    return `runs the script of step "${name}", which no pin names (its SHA-256 is ${sha256})`;
  if (!pinned.some((pin) => pin.sha256 === sha256))
    return `runs a script in step "${name}" whose SHA-256 ${sha256} is not the pinned one`;
  if (!pinned.some((pin) => pin.sha256 === sha256 && pin.shell === shell))
    return `runs the pinned script of step "${name}" with another shell (${shell ?? "the default"})`;
  if (
    !pinned.some(
      (pin) =>
        pin.sha256 === sha256 && pin.shell === shell && pin.workingDirectory === workingDirectory,
    )
  )
    return `runs the pinned script of step "${name}" in another working directory`;
  return undefined;
}

/** Why download-artifact in a job with a grant writes where it may not, or undefined. */
function downloadPathProblem(path, checksOut) {
  if (path === undefined) return "downloads an artifact into the workspace itself (no path)";
  if (TEMPORARY_PATH.test(path) || (!checksOut && WORKSPACE_PATH.test(path))) return undefined;
  return checksOut
    ? `downloads an artifact into ${path} beside a checkout, outside runner.temp`
    : `downloads an artifact into ${path}, outside runner.temp and the workspace's named folders`;
}

/**
 * Why a `uses:` step of a job with a grant is refused, or undefined; `checksOut` says whether the
 * job checks out a repository, `needs` are the jobs it needs, and `outputs` maps each job of the
 * workflow to the names of its outputs.
 */
function actionProblem(step, uses, { checksOut, needs, outputs }) {
  const action = actionOf(uses);
  if (!GRANTED_INPUTS.has(action) || !ACTION_PINS.has(action))
    return `uses ${uses}, which a job with a grant may not use`;
  const unpinned = refProblem(uses);
  if (unpinned !== undefined) return unpinned;
  const inputs = inputsOf(step);
  if (inputs === undefined) return `gives ${action} inputs the gate cannot read`;
  if (action === "actions/download-artifact")
    return (
      downloadInputProblem(inputs) ??
      downloadPathProblem(text(inputs.get("path")), checksOut) ??
      artifactIdsProblem(inputs, { needs, outputs })
    );
  for (const [name, value] of inputs) {
    if (!GRANTED_INPUTS.get(action).includes(name))
      return `gives ${action} the input ${name}, which a job with a grant does not take`;
    const written = text(value);
    if (written === undefined || written.includes("${{"))
      return `gives ${action} the input ${name} other than written out`;
  }
  const path = text(inputs.get("path"));
  if (action === "actions/checkout" && path !== undefined && !WORKSPACE_PATH.test(path))
    return `checks out into ${path}, outside the workspace's named folders`;
  const subject = text(inputs.get("subject-path"));
  if (action === "actions/attest" && subject !== undefined && !SUBJECT_PATH.test(subject))
    return `attests ${subject}, outside the workspace's named folders`;
  return undefined;
}

/** The variables that the env: of `owner`, the workflow, a job or a step, sets off the list. */
function variableProblems(owner) {
  const env = entry(owner, "env");
  if (env === undefined) return [];
  if (env.kind !== "mapping")
    return [{ line: env.line, reason: "has an env: the gate cannot read" }];
  return [...env.entries]
    .filter(([name]) => !GRANTED_VARIABLES.has(name))
    .map(([name, { line }]) => ({ line, reason: `sets \`${name}\`, which is not on the list` }));
}

/** What a job with a grant does that the gate does not admit, each `{ line, reason }`. */
function grantedJobProblems(job, workflow, where, pins, outputs) {
  const problems = [];
  const at = (line, reason) => problems.push({ line, reason });
  const runner = text(entry(job.node, "runs-on")) ?? "";
  if (!GRANTED_RUNNER.test(runner))
    at(job.line, `runs on \`${runner || "no runner"}\`; such a job runs on an ubuntu- runner`);
  for (const [key, what] of [
    ["uses", "calls another workflow"],
    ["container", "runs its steps in a container image"],
    ["services", "runs service containers"],
  ])
    if (entry(job.node, key) !== undefined) at(job.line, what);
  for (const owner of [workflow, job.node]) {
    const defaults = entry(owner, "defaults");
    const run = entry(defaults, "run");
    if (
      defaults !== undefined &&
      !(run?.kind === "mapping" && run.entries.size === 1 && text(entry(run, "shell")) === "bash")
    )
      at(
        owner.line,
        "has defaults other than `run: shell: bash`, which change how its scripts run",
      );
    for (const { line, reason } of variableProblems(owner)) at(line, reason);
  }
  if (!job.stepsReadable) at(job.line, "has steps the gate cannot read");
  const using = (action) =>
    job.steps.filter((step) => actionOf(text(entry(step, "uses")) ?? "") === action);
  const checkouts = using("actions/checkout");
  const checksOut = checkouts.length > 0;
  // A link in a checked-out tree leads a path of named folders elsewhere: a second checkout into
  // the first one's `.git`, or attest out of the workspace.
  for (const step of checkouts.slice(1))
    at(step.line, "checks out a second time; such a job checks out once");
  if (checksOut)
    for (const step of using("actions/attest"))
      at(step.line, "attests in a job that checks out, whose tree could lead attest elsewhere");
  const scope = { checksOut, needs: needsOf(job), outputs };
  for (const step of job.steps) {
    if (step.kind !== "mapping") {
      at(step.line, "has a step that is not a mapping");
      continue;
    }
    for (const { line, reason } of variableProblems(step)) at(line, reason);
    const action = text(entry(step, "uses"));
    const hasRun = entry(step, "run") !== undefined;
    const refused =
      (action === undefined) === !hasRun
        ? "has a step with neither or both of uses: and run:"
        : action !== undefined
          ? actionProblem(step, action, scope)
          : scriptProblem(step, where, job, workflow, pins);
    if (refused !== undefined) at(step.line, refused);
  }
  return problems;
}

/**
 * The keys of the workflow, its jobs, their steps and their defaults that differ from a key the
 * gate reads only by case, each `{ line, reason }`: GitHub refuses such a key, and the gate refuses
 * it too rather than leave it unread.
 */
function caseProblems(workflow, jobs) {
  const defaultsOf = (owner) => [entry(owner, "defaults"), entry(entry(owner, "defaults"), "run")];
  const owners = [workflow, ...defaultsOf(workflow)];
  for (const job of jobs) owners.push(job.node, ...defaultsOf(job.node), ...job.steps);
  const problems = [];
  for (const owner of owners.filter((node) => node?.kind === "mapping"))
    for (const [key, { line }] of owner.entries) {
      const read = READ_KEYS.find((known) => known !== key && known === key.toLowerCase());
      if (read !== undefined)
        problems.push({
          line,
          reason: `has the key ${key}, which differs from ${read} only by case`,
        });
    }
  return problems;
}

/** The grants a job holds, as a message names them. */
function grantsOf(job) {
  const grants = [];
  if (job.writes.length > 0) grants.push(`write permission (${job.writes.join(", ")})`);
  if (job.secrets.length > 0) grants.push(`the secret ${job.secrets.join(", ")}`);
  return grants.join(" and ");
}

/**
 * The problems of one workflow, its text or its bytes, each `<where>:<line>: …`, empty when its
 * grants hold; `where` ends in the workflow's file name, which the pins name, and `pins` are the
 * pinned scripts of its repository (this repository's by default). A job without permissions of its
 * own takes the workflow's; a workflow without them leaves the repository's default token, which
 * may write, so it counts as writing. A job with a grant answers to the rules of such a job, which
 * hold every rule of a writing workflow; the other jobs of a writing workflow answer to that
 * workflow's rules.
 */
export function workflowGrantProblems(source, where, pins = pinsOf(THIS_REPOSITORY)) {
  let workflow;
  try {
    workflow = parseWorkflowYaml(source);
  } catch (cause) {
    if (!(cause instanceof WorkflowYamlError)) throw cause;
    return [
      `${where}:${cause.line}: holds ${cause.reason}, outside the plain YAML the gate reads (CORE-55)`,
    ];
  }
  const jobs = jobsOf(workflow);
  if (jobs === undefined || jobs.length === 0)
    return [`${where}:${workflow.line}: has no jobs mapping the gate can read`];
  const problems = [];
  const report = (line, message) => problems.push(`${where}:${line}: ${message}`);
  for (const { line, reason } of caseProblems(workflow, jobs)) report(line, `${reason} (CORE-55)`);
  // A job that holds a secret publishes as one that writes does.
  const writer = jobs.find((job) => job.writes.length > 0 || job.secrets.length > 0);
  const outputs = new Map(jobs.map((job) => [job.id.toLowerCase(), job.outputs]));
  for (const job of jobs) {
    if (job.node.kind !== "mapping") {
      report(job.line, `job ${job.id} is not a mapping`);
      continue;
    }
    for (const { line, reason } of checkoutProblems(job))
      report(
        line,
        `job ${job.id} ${reason}; give the token only to the step that pushes (CORE-55)`,
      );
    if (job.writes.length > 0 || job.secrets.length > 0)
      for (const { line, reason } of grantedJobProblems(job, workflow, where, pins, outputs))
        report(line, `job ${job.id} holds ${grantsOf(job)} and ${reason} (CORE-55)`);
    else if (writer !== undefined)
      for (const { line, reason } of writingWorkflowProblems(job, outputs))
        report(
          line,
          `job ${job.id} ${reason}; job ${writer.id} of this workflow holds ${grantsOf(writer)} (CORE-55)`,
        );
  }
  return problems;
}

/** The workflow files of a repository. */
function workflowFiles(repository) {
  const dir = join(repository, ".github", "workflows");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /\.ya?ml$/u.test(name))
    .map((name) => join(dir, name));
}

if (isMainScript(import.meta.url)) {
  const directories =
    process.argv.length > 2 ? process.argv.slice(2).map((dir) => resolve(dir)) : [root];
  const checked = directories.map((directory) => ({
    files: workflowFiles(directory),
    pins: pinsOf(directory === root ? THIS_REPOSITORY : DASH_DISTRIBUTION),
  }));
  const count = checked.reduce((sum, { files }) => sum + files.length, 0);
  if (count === 0) throw new Error(`No workflows found in ${directories.join(", ")}.`);
  const problems = checked.flatMap(({ files, pins }) =>
    files.flatMap((file) =>
      workflowGrantProblems(readFileSync(file), relative(process.cwd(), file), pins),
    ),
  );
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    console.error(
      `workflow-grants: ${problems.length} problem(s). A job with a grant runs only the scripts ` +
        "and the actions that tooling/workflow-grant-scripts.json pins, and RELEASING.md says " +
        "how a pin changes; run other code in a job without grants and hand its output on as " +
        "an artifact.",
    );
    process.exit(1);
  }
  console.log(
    `workflow-grants: ${count} workflow(s), only pinned scripts and actions beside a grant and no cache in a writing workflow`,
  );
}
