import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACTION_PINS,
  PINNED_SCRIPTS,
  pinsOf,
  THIS_REPOSITORY,
  workflowGrantProblems,
} from "./verify-workflow-grants.mjs";

const CHECKOUT = "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1";
const DOWNLOAD = "actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333 # v8.0.2";
const ATTEST = "actions/attest@1e69f48acb82d1966a394da916b4c1698aa569d6 # v4.2.2";
const SETUP_NODE = "actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0";
const PNPM_SETUP = "pnpm/action-setup@ea17c68df8912ef543352723c149a84f56e3d413 # v6.1.0";
const SCRIPT = 'set -euo pipefail\ngh release create "$GITHUB_REF_NAME" assets/*';
// The sibling checkouts of the maintainer's machine: the workspace's CI-01 table and the Dash
// distribution. Other machines, the canonical container and CI have neither.
const CI_TABLE = new URL("../../.github/instructions/ci.instructions.md", import.meta.url);
const DASH_WORKFLOWS = new URL("../../dash-wallet-tools/.github/workflows/", import.meta.url);

/** A workflow of one job `build` with the given permission lines, job lines and steps. */
const workflow = ({
  top = "permissions:\n  contents: read",
  job = "",
  steps,
  runner = "ubuntu-24.04",
}) =>
  `name: Test\n\non:\n  push:\n\n${top}\n\njobs:\n  build:\n    runs-on: ${runner}\n${job}    steps:\n${steps}`;
/** A step `name` that runs `script` as a literal block, with `extra` step lines before `run:`. */
const run = (script, { name = "Step", extra = "" } = {}) =>
  `      - name: ${name}\n${extra}        run: |\n${script.replace(/^/gmu, "          ")}\n`;
/** A step `name` that uses `action` with the input lines `inputs`. */
const uses = (action, inputs = "", name = "Step") =>
  `      - name: ${name}\n        uses: ${action}\n${inputs === "" ? "" : `        with:\n${inputs}`}`;
const writeJob = "    permissions:\n      contents: write # push\n";
/** The pin of `script` (as YAML decodes it) for step `step` of job `build` in w.yml. */
const pin = (
  script,
  { step = "Step", job = "build", shell = null, workingDirectory = null } = {},
) => ({
  repository: "test",
  workflow: "w.yml",
  job,
  step,
  shell,
  workingDirectory,
  sha256: createHash("sha256").update(`${script}\n`).digest("hex"),
});
/** The problems of `text` as w.yml with `pins`. */
const problemsOf = (text, pins = [pin(SCRIPT)]) => workflowGrantProblems(text, "w.yml", pins);
/** This repository's workflow `name`. */
const ownWorkflow = (name) =>
  readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), "utf8");
/** `text` with `from` replaced once by `to`; `from` must be in it. */
function edited(text, from, to) {
  expect(text).toContain(from);
  return text.replace(from, to);
}

describe("workflow grant gate: the grants of a job", () => {
  it("counts write-all, a missing permissions block, id-token, attestations and a quoted write", () => {
    const steps = run("python3 check.py");
    for (const top of [
      "permissions: write-all",
      "",
      "permissions:\n  id-token: write",
      "permissions:\n  attestations: write",
      'permissions:\n  contents: "write"',
      "permissions:\n  contents: 'write'",
    ])
      expect(problemsOf(workflow({ top, steps })), top).toEqual([
        expect.stringContaining('in step "Step" whose SHA-256'),
      ]);
    for (const top of ["permissions: read-all", "permissions:\n  contents: read"])
      expect(problemsOf(workflow({ top, steps })), top).toEqual([]);
  });

  it("counts permissions it cannot read as a grant", () => {
    const top = "permissions:\n  contents: maybe";
    expect(problemsOf(workflow({ top, steps: run("node build.mjs") }))).toEqual([
      expect.stringContaining("holds write permission (permissions the gate cannot read)"),
    ]);
  });

  it("takes a job's own permissions over the workflow's, narrowing ones included", () => {
    const top = "permissions:\n  contents: write";
    const narrowed = "    permissions:\n      contents: read\n";
    expect(problemsOf(workflow({ top, job: narrowed, steps: run("node build.mjs") }))).toEqual([]);
  });

  /** A read-only job whose step gives `expression` to node through GH_TOKEN. */
  const secret = (expression) =>
    workflow({
      job: "    permissions:\n      contents: read\n",
      steps: `      - name: Step\n        env:\n          GH_TOKEN: ${expression}\n        run: |\n          node live.mjs\n`,
    });

  it("counts a repository secret as a grant, read across lines, but not the job's own token", () => {
    expect(problemsOf(secret("${{ secrets.BLOCKFROST_KEY }}"))).toEqual([
      expect.stringContaining("holds the secret BLOCKFROST_KEY and runs a script in step"),
    ]);
    for (const token of ["${{ secrets.GITHUB_TOKEN }}", "${{ Secrets.github_token }}"])
      expect(problemsOf(secret(token)), token).toEqual([]);
    const split = workflow({ steps: run("echo ${{\n  secrets.SPLIT_KEY }}") });
    expect(problemsOf(split)).toEqual(
      expect.arrayContaining([expect.stringContaining("holds the secret SPLIT_KEY")]),
    );
  });

  it("counts a secret in any case, and after a `}}` inside a string, as GitHub reads them", () => {
    for (const [expression, counted] of [
      ["${{ SECRETS.RELEASE_PAT }}", "RELEASE_PAT"],
      ["${{ toJSON(Secrets) }}", "every secret"],
      ["${{ format('}}{0}', secrets.RELEASE_PAT) }}", "RELEASE_PAT"],
      ["${{ format('it''s }}', secrets.RELEASE_PAT) }}", "RELEASE_PAT"],
    ])
      expect(problemsOf(secret(expression)), expression).toEqual([
        expect.stringContaining(`holds the secret ${counted} and runs a script`),
      ]);
  });
});

describe("workflow grant gate: pinned scripts in a job with a grant", () => {
  it("admits a pinned script, and refuses any other, naming its SHA-256", () => {
    expect(problemsOf(workflow({ job: writeJob, steps: run(SCRIPT) }))).toEqual([]);
    const other = `${SCRIPT}\necho done`;
    const sha256 = createHash("sha256").update(`${other}\n`).digest("hex");
    expect(problemsOf(workflow({ job: writeJob, steps: run(other) }))).toEqual([
      expect.stringContaining(
        `runs a script in step "Step" whose SHA-256 ${sha256} is not the pinned one`,
      ),
    ]);
  });

  it("refuses the forms that bash itself would turn into code, since none is pinned", () => {
    for (const script of [
      'echo "${name@P}"',
      "[[ 'a[$(node x.mjs)]' -eq 0 ]]",
      "find . $'-\\x65xec' node {} \\;",
      "sort --compress-prog=sh SUMS",
      "set -k; git push GIT_CONFIG_GLOBAL=./x",
      'echo "${!name}"',
    ])
      expect(problemsOf(workflow({ job: writeJob, steps: run(script) })), script).toEqual([
        expect.stringContaining("is not the pinned one"),
      ]);
  });

  it("refuses a pinned script under another step, job or workflow, shell or working directory", () => {
    expect(problemsOf(workflow({ job: writeJob, steps: run(SCRIPT, { name: "Other" }) }))).toEqual([
      expect.stringContaining('step "Other", which no pin names'),
    ]);
    expect(
      problemsOf(workflow({ job: writeJob, steps: run(SCRIPT) }), [pin(SCRIPT, { job: "other" })]),
    ).toEqual([expect.stringContaining("which no pin names")]);
    expect(
      workflowGrantProblems(workflow({ job: writeJob, steps: run(SCRIPT) }), "other.yml", [
        pin(SCRIPT),
      ]),
    ).toEqual([expect.stringContaining("which no pin names")]);
    const bash = run(SCRIPT, { extra: "        shell: bash\n" });
    expect(problemsOf(workflow({ job: writeJob, steps: bash }))).toEqual([
      expect.stringContaining("with another shell (bash)"),
    ]);
    expect(
      problemsOf(workflow({ job: writeJob, steps: bash }), [pin(SCRIPT, { shell: "bash" })]),
    ).toEqual([]);
    const moved = run(SCRIPT, { extra: "        working-directory: publication\n" });
    expect(problemsOf(workflow({ job: writeJob, steps: moved }))).toEqual([
      expect.stringContaining("in another working directory"),
    ]);
  });

  it("takes the shell of the job's or the workflow's defaults as the step's own", () => {
    const defaults = "defaults:\n  run:\n    shell: bash";
    for (const text of [
      workflow({
        job: `${writeJob}    ${defaults.replaceAll("\n", "\n    ")}\n`,
        steps: run(SCRIPT),
      }),
      workflow({ top: `permissions:\n  contents: write\n${defaults}`, steps: run(SCRIPT) }),
    ]) {
      expect(problemsOf(text)).toEqual([expect.stringContaining("with another shell (bash)")]);
      expect(problemsOf(text, [pin(SCRIPT, { shell: "bash" })])).toEqual([]);
    }
  });

  it("refuses a pinned script that holds a character other than printable ASCII", () => {
    // A right-to-left override makes a review read the comparison backwards.
    const script = `set -euo pipefail\nif [ "$a" ${String.fromCodePoint(0x202e)}= "$b" ]; then exit 1; fi`;
    expect(problemsOf(workflow({ job: writeJob, steps: run(script) }), [pin(script)])).toEqual([
      expect.stringContaining("has the character U+202E in its script, which a review can misread"),
    ]);
  });

  it("refuses an expression in a pinned script and a step without a name", () => {
    const expression = "echo ${{ github.ref_name }}";
    expect(
      problemsOf(workflow({ job: writeJob, steps: run(expression) }), [pin(expression)]),
    ).toEqual([expect.stringContaining("has an expression in its script")]);
    const unnamed = `      - run: |\n${SCRIPT.replace(/^/gmu, "          ")}\n`;
    expect(problemsOf(workflow({ job: writeJob, steps: unnamed }))).toEqual([
      expect.stringContaining("in a step without a name"),
    ]);
  });

  it("admits today's workflows of this repository with its own pins, and no other's", () => {
    const directory = new URL("../.github/workflows/", import.meta.url);
    for (const name of readdirSync(directory))
      expect(
        workflowGrantProblems(readFileSync(new URL(name, directory), "utf8"), name),
        name,
      ).toEqual([]);
    expect(new Set(PINNED_SCRIPTS.map((entry) => entry.repository))).toEqual(
      new Set([THIS_REPOSITORY, "dash-wallet-tools"]),
    );
    // The Dash distribution's admission step is pinned with `shell: bash`, this repository's not.
    const bash = edited(
      ownWorkflow("release.yml"),
      "      - name: Admit exactly the listed regular files\n",
      "      - name: Admit exactly the listed regular files\n        shell: bash\n",
    );
    expect(workflowGrantProblems(bash, "release.yml")).toEqual([
      expect.stringContaining("with another shell (bash)"),
    ]);
    expect(
      workflowGrantProblems(ownWorkflow("release.yml"), "release.yml", pinsOf("dash-wallet-tools")),
    ).toEqual([
      expect.stringContaining('step "Admit exactly the listed regular files" with another shell'),
      expect.stringContaining("which no pin names"),
    ]);
  });

  it.skipIf(!existsSync(DASH_WORKFLOWS))(
    "admits the Dash distribution's workflows with its pins, where its checkout is beside this one",
    () => {
      for (const name of readdirSync(DASH_WORKFLOWS))
        expect(
          workflowGrantProblems(
            readFileSync(new URL(name, DASH_WORKFLOWS), "utf8"),
            name,
            pinsOf("dash-wallet-tools"),
          ),
          name,
        ).toEqual([]);
    },
  );
});

describe("workflow grant gate: the variables and steps of a job with a grant", () => {
  it("refuses runners, containers, called workflows, defaults and variables off the lists", () => {
    const steps = run(SCRIPT);
    for (const [job, ...refused] of [
      [`${writeJob}    container:\n      image: node:26\n`, "runs its steps in a container image"],
      [
        `${writeJob}    services:\n      db:\n        image: postgres:17\n        options: --privileged\n`,
        "runs service containers",
      ],
      [
        `${writeJob}    defaults:\n      run:\n        shell: python {0}\n`,
        "has defaults other than",
        "with another shell (python {0})",
      ],
      [
        `${writeJob}    defaults:\n      run:\n        working-directory: tooling\n`,
        "has defaults other than",
      ],
      [
        `${writeJob}    env:\n      BASH_ENV: tooling/env.sh\n`,
        "sets `BASH_ENV`, which is not on the list",
      ],
    ])
      expect(problemsOf(workflow({ job, steps })), job).toEqual(
        refused.map((reason) => expect.stringContaining(reason)),
      );
    expect(problemsOf(workflow({ job: writeJob, steps, runner: "windows-2025" }))).toEqual([
      expect.stringContaining("runs on `windows-2025`"),
    ]);
    const top = "permissions:\n  contents: write\nenv:\n  LD_PRELOAD: ./x.so";
    expect(problemsOf(workflow({ top, steps }))).toEqual([
      expect.stringContaining("sets `LD_PRELOAD`"),
    ]);
    const stepEnv = run(SCRIPT, { extra: "        env:\n          PATH: ./bin\n" });
    expect(problemsOf(workflow({ job: writeJob, steps: stepEnv }))).toEqual([
      expect.stringContaining("sets `PATH`"),
    ]);
    const reusable = `name: T\non:\n  push:\npermissions:\n  contents: write\njobs:\n  call:\n    uses: other/repository/.github/workflows/x.yml@0123456789abcdef0123456789abcdef01234567\n`;
    expect(problemsOf(reusable)).toEqual(
      expect.arrayContaining([expect.stringContaining("calls another workflow")]),
    );
  });

  it("refuses an env: that is not a mapping, at the workflow, the job or a step", () => {
    const expression = '${{ fromJSON(\'{"GH_TOKEN":"x","BASH_ENV":"$(id)"}\') }}';
    for (const text of [
      workflow({ top: `permissions:\n  contents: write\nenv: ${expression}`, steps: run(SCRIPT) }),
      workflow({ job: `${writeJob}    env: \${{ matrix.vars }}\n`, steps: run(SCRIPT) }),
      workflow({
        job: writeJob,
        steps: run(SCRIPT, { extra: `        env: ${expression}\n` }),
      }),
      workflow({ job: writeJob, steps: run(SCRIPT, { extra: "        env:\n" }) }),
    ])
      expect(problemsOf(text), text).toEqual([
        expect.stringContaining("has an env: the gate cannot read"),
      ]);
  });

  it("refuses steps it cannot read, a step that is no mapping, and a step with uses: and run:", () => {
    expect(
      problemsOf(workflow({ job: writeJob, steps: "" }).replace("steps:\n", "steps: x\n")),
    ).toEqual([expect.stringContaining("has steps the gate cannot read")]);
    expect(problemsOf(workflow({ job: writeJob, steps: "      - echo\n" }))).toEqual([
      expect.stringContaining("has a step that is not a mapping"),
    ]);
    const both = `      - name: Step\n        uses: ${DOWNLOAD}\n        run: echo\n`;
    const neither = "      - name: Step\n        shell: bash\n";
    // The download-artifact step without a path or its ID breaks the artifact rules as well.
    for (const steps of [both, neither])
      expect(problemsOf(workflow({ job: writeJob, steps }))).toEqual(
        expect.arrayContaining([expect.stringContaining("neither or both of uses: and run:")]),
      );
  });
});

/** The problems of a job with a write grant that runs `steps`. */
/** A read-only job `id` whose outputs `artifact` and `dist` name what its step made. */
const maker = (id) =>
  `\n  ${id}:\n    runs-on: ubuntu-24.04\n    outputs:\n` +
  "      artifact: ${{ steps.made.outputs.artifact-id }}\n" +
  "      dist: ${{ steps.made.outputs.artifact-id }}\n    steps:\n" +
  run("echo made", { name: "Make", extra: "        id: made\n" });
const granted = (steps) =>
  problemsOf(`${workflow({ job: `${writeJob}    needs: make\n`, steps })}${maker("make")}`);
const IDS = "          artifact-ids: ${{ needs.make.outputs.artifact }}\n";
const take = (path) =>
  uses(DOWNLOAD, `${IDS}${path === undefined ? "" : `          path: ${path}\n`}`);
const checkout = uses(CHECKOUT, "          persist-credentials: false\n", "Check out");
/** A checkout of a pull request's head into `path`. */
const into = (path, name = "Check out the helpers") =>
  uses(
    CHECKOUT,
    `          ref: refs/pull/1/head\n          path: ${path}\n          persist-credentials: false\n`,
    name,
  );

describe("workflow grant gate: the actions of a job with a grant and their inputs", () => {
  it("admits only checkout, download-artifact by ID and attest, without other inputs", () => {
    for (const [steps, refused] of [
      [uses(SETUP_NODE), "which a job with a grant may not use"],
      [uses(PNPM_SETUP, "          run_install: true\n"), "may not use"],
      [uses(DOWNLOAD, "          name: publication\n"), "the input name"],
      [uses(DOWNLOAD, `${IDS}          run-id: '2'\n`), "the input run-id"],
      [uses(DOWNLOAD, `${IDS}          Repository: other/repository\n`), "the input repository"],
      [uses(DOWNLOAD, `${IDS}          github-token: x\n`), "the input github-token"],
      [
        uses(DOWNLOAD, "          artifact-ids: ''\n          path: publication\n"),
        "without its ID",
      ],
      [
        uses(DOWNLOAD, "          artifact-ids: '4242424242'\n          path: publication\n"),
        "not by an earlier job's output",
      ],
      [
        `      - name: Step\n        uses: ${DOWNLOAD}\n        with: \${{ fromJSON('{"path":"x"}') }}\n`,
        "inputs the gate cannot read",
      ],
      [
        uses(CHECKOUT, "          persist-credentials: false\n          repository: a/b\n"),
        "the input repository",
      ],
      [
        uses(CHECKOUT, "          persist-credentials: false\n          Token: x\n"),
        "the input token",
      ],
      [
        uses(CHECKOUT, "          persist-credentials: false\n          ref: ${{ inputs.ref }}\n"),
        "the input ref other than written out",
      ],
      [
        uses(ATTEST, "          subject-name: other.exe\n          subject-digest: sha256:00\n"),
        "the input subject-name",
      ],
      [
        uses(ATTEST, "          subject-path: ${{ needs.assemble.outputs.path }}\n"),
        "the input subject-path other than written out",
      ],
    ])
      expect(granted(steps), steps).toEqual(
        expect.arrayContaining([expect.stringContaining(refused)]),
      );
    expect(
      granted(
        uses(
          CHECKOUT,
          "          persist-credentials: false\n          ref: main\n          path: source\n",
        ),
      ),
    ).toEqual([]);
    expect(
      granted(uses(ATTEST, '          subject-path: "publication/assets/*"\n', "Attest")),
    ).toEqual([]);
  });

  it("checks out only into named folders of the workspace", () => {
    for (const path of [".git", ".git/hooks", "./.git/hooks", "/home/runner/work/repository/.git"])
      expect(granted(into(path)), path).toEqual([
        expect.stringContaining(`checks out into ${path}, outside the workspace's named folders`),
      ]);
    expect(granted(into("helpers"))).toEqual([]);
  });

  it("checks out once, and attests nothing in a job that checks out", () => {
    // The tree of one checkout can hold a link, such as `link -> ../.git` or `bin -> /usr/bin`,
    // which leads a later path of named folders into the Git folder or out of the workspace.
    for (const [steps, refused] of [
      [
        `${checkout}${into("helpers")}${into("helpers/link/hooks", "Again")}`,
        "checks out a second time",
      ],
      [`${into("helpers")}${into("link/hooks", "Again")}`, "checks out a second time"],
      [
        `${checkout}${into("helpers")}${into("helpers/cfg/git", "Again")}`,
        "checks out a second time",
      ],
      [
        `${into("helpers")}${uses(ATTEST, '          subject-path: "helpers/bin/*"\n', "Attest")}`,
        "attests in a job that checks out",
      ],
    ])
      expect(granted(steps), steps).toEqual(
        expect.arrayContaining([expect.stringContaining(refused)]),
      );
    expect(granted(`${checkout}${into("helpers", "Again")}`)).toEqual([
      expect.stringContaining("checks out a second time; such a job checks out once"),
    ]);
  });
});

describe("workflow grant gate: the paths and refs of the actions of a job with a grant", () => {
  it("takes an artifact only by an output that a job its job needs defines", () => {
    for (const ids of ["${{ needs.release.outputs.dist }}", "${{ needs.nowhere.outputs.dist }}"])
      expect(
        granted(uses(DOWNLOAD, `          artifact-ids: ${ids}\n          path: publication\n`)),
        ids,
      ).toEqual([expect.stringContaining("which its job does not need")]);
    expect(
      granted(
        uses(
          DOWNLOAD,
          "          artifact-ids: ${{ needs.Make.outputs.dist }}\n          path: publication\n",
        ),
      ),
    ).toEqual([]);
    // An output that its job does not define is empty at run time, and so is the ID.
    const undefinedOutput =
      "          artifact-ids: ${{ needs.make.outputs.publications }}\n          path: publication\n";
    expect(granted(uses(DOWNLOAD, undefinedOutput))).toEqual([
      expect.stringContaining("by the output publications of job make, which that job does not"),
    ]);
  });

  it("attests only files of named folders of the workspace", () => {
    const attest = (subject) => uses(ATTEST, `          subject-path: ${subject}\n`);
    for (const subject of [
      "/home/runner/work/_temp/other/*",
      "publication/../x",
      ".git/config",
      '"*"',
      "publication/*/x",
      "|\n            publication/assets/*\n            /usr/bin/*",
    ])
      expect(granted(attest(subject)), subject).toEqual([expect.stringContaining("attests ")]);
    for (const subject of ["publication/assets/*", '"publication/assets/*"', "dist/Wallet.html"])
      expect(granted(attest(subject)), subject).toEqual([]);
  });

  it("refuses a download into the workspace itself, `.`, `..` or `.git`, or by the runner's files", () => {
    for (const path of [
      undefined,
      ".",
      "./x",
      ".git",
      "a/.git",
      "../outside",
      "/home/runner/.config",
      "${{ runner.temp }}/_runner_file_commands",
      "${{ runner.temp }}/../work/repository/.git",
      "${{ runner.temp }}",
    ])
      expect(granted(take(path)), path).toEqual([
        expect.stringContaining("downloads an artifact into"),
      ]);
    for (const path of ["publication", "a/b.c", "${{ runner.temp }}/documentation"])
      expect(granted(take(path)), path).toEqual([]);
  });

  it("takes artifacts only into runner.temp in a job with a checkout", () => {
    expect(granted(`${checkout}${take("publication")}`)).toEqual([
      expect.stringContaining("downloads an artifact into publication beside a checkout"),
    ]);
    expect(granted(`${checkout}${take("${{ runner.temp }}/documentation")}`)).toEqual([]);
  });

  it("admits an action only at its pinned commit", () => {
    for (const [steps, ref] of [
      [uses("actions/checkout@main", "          persist-credentials: false\n"), "@main"],
      [
        uses(
          `actions/attest@${"0123456789abcdef".repeat(2)}01234567`,
          "          subject-path: a\n",
        ),
        "@0123",
      ],
      [take("publication").replace("@9000827c", "@9000827d"), "@9000827d"],
    ])
      expect(granted(steps), steps).toEqual([
        expect.stringMatching(
          new RegExp(`uses actions/[a-z-]+${ref}.*, while the gate admits`, "u"),
        ),
      ]);
    expect(
      granted(
        uses(
          CHECKOUT.replace("actions/checkout", "Actions/Checkout"),
          "          persist-credentials: false\n",
        ),
      ),
    ).toEqual([]);
  });
});

describe("workflow grant gate: caches, artifacts and actions in a workflow with a write grant", () => {
  /** A workflow whose read-only job `build` runs `steps` and whose job `publish` writes. */
  const withPublisher = (steps) =>
    `${workflow({ job: "    needs: release\n", steps })}\n  publish:\n    runs-on: ubuntu-24.04\n    permissions:\n      contents: write\n    steps:\n${run(SCRIPT)}${maker("release")}`;
  const publishPins = [{ ...pin(SCRIPT), job: "publish" }];
  const setupNode = (inputs) =>
    `      - uses: ${SETUP_NODE}\n        with:\n          node-version-file: .node-version\n${inputs}`;
  const download = (inputs) => `      - uses: ${DOWNLOAD}\n        with:\n${inputs}`;

  it("refuses an action off the list or off its commit, a cache and an artifact by name in any job", () => {
    for (const [steps, refused] of [
      [
        "      - uses: actions/setup-go@0123456789abcdef0123456789abcdef01234567\n",
        "uses actions/setup-go@",
      ],
      [
        "      - uses: Actions/Cache@0123456789abcdef0123456789abcdef01234567\n",
        "uses Actions/Cache@",
      ],
      ["      - uses: ./.github/actions/setup\n", "uses ./.github/actions/setup"],
      ["      - uses: docker://alpine:3.20\n", "uses docker://alpine:3.20"],
      [
        setupNode("          cache: pnpm\n          package-manager-cache: false\n"),
        "restores a cache (cache)",
      ],
      [setupNode(""), "without package-manager-cache: false"],
      [
        `      - uses: ${PNPM_SETUP}\n        with:\n          cache: true\n`,
        "restores a cache (cache)",
      ],
      [download("          name: canonical-dist\n"), "the input name"],
      [
        setupNode("          package-manager-cache: false\n").replace("@949feb24", "@v7.1.0 #"),
        "while the gate admits actions/setup-node only at 949feb24",
      ],
    ])
      expect(workflowGrantProblems(withPublisher(steps), "w.yml", publishPins), steps).toEqual([
        expect.stringMatching(
          new RegExp(
            `job build .*${refused.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}.*job publish of this workflow`,
            "u",
          ),
        ),
      ]);
  });

  it("reads input names in any case, and refuses inputs that are not a mapping", () => {
    for (const [steps, refused] of [
      [
        setupNode("          package-manager-cache: false\n          Cache: pnpm\n"),
        "restores a cache (cache)",
      ],
      [
        setupNode("          package-manager-cache: false\n          CACHE: npm\n"),
        "restores a cache (cache)",
      ],
      [
        `      - uses: ${PNPM_SETUP}\n        with:\n          Cache: true\n`,
        "restores a cache (cache)",
      ],
      [
        `      - uses: ${PNPM_SETUP}\n        with: \${{ fromJSON('{"cache":"true"}') }}\n`,
        "gives pnpm/action-setup inputs the gate cannot read",
      ],
    ])
      expect(workflowGrantProblems(withPublisher(steps), "w.yml", publishPins), steps).toEqual([
        expect.stringContaining(refused),
      ]);
  });

  it("counts a secret as a grant that makes the workflow a writing one", () => {
    // The publisher's only grant is a secret; the build job may then restore no cache either.
    const secretOnly = `${workflow({ job: "    needs: release\n", steps: setupNode("          cache: pnpm\n          package-manager-cache: false\n") })}\n  publish:\n    runs-on: ubuntu-24.04\n    steps:\n      - name: Step\n        env:\n          GH_TOKEN: \${{ secrets.NPM_TOKEN }}\n        run: |\n${SCRIPT.replace(/^/gmu, "          ")}\n`;
    expect(workflowGrantProblems(secretOnly, "w.yml", publishPins)).toEqual([
      expect.stringContaining(
        "job build restores a cache (cache); job publish of this workflow holds the secret NPM_TOKEN",
      ),
    ]);
  });

  it("takes in every job only artifacts of this run, by an earlier job's output", () => {
    for (const [steps, refused] of [
      [
        download(
          "          artifact-ids: '4242424242'\n          run-id: '1234567890'\n          github-token: ${{ github.token }}\n",
        ),
        "the input run-id",
      ],
      [
        download(
          "          artifact-ids: ${{ needs.release.outputs.dist }}\n          repository: someone/fork\n",
        ),
        "the input repository",
      ],
      [download("          artifact-ids: '4242424242'\n"), "not by an earlier job's output"],
      [
        download(
          "          artifact-ids: ${{ needs.release.outputs.made }}\n          path: dist\n",
        ),
        "by the output made of job release, which that job does not define",
      ],
    ])
      expect(workflowGrantProblems(withPublisher(steps), "w.yml", publishPins), steps).toEqual([
        expect.stringContaining(refused),
      ]);
    const own = download(
      "          artifact-ids: ${{ needs.release.outputs.dist }}\n          path: dist\n",
    );
    expect(workflowGrantProblems(withPublisher(own), "w.yml", publishPins)).toEqual([]);
  });

  it("admits setup-node without a cache, and caches and names in a read-only workflow", () => {
    expect(
      workflowGrantProblems(
        withPublisher(setupNode("          package-manager-cache: false\n")),
        "w.yml",
        publishPins,
      ),
    ).toEqual([]);
    const free = `${setupNode("          cache: pnpm\n")}      - uses: ${DOWNLOAD}\n        with:\n          name: dist\n`;
    expect(problemsOf(workflow({ steps: free }))).toEqual([]);
  });

  it.skipIf(!existsSync(CI_TABLE))(
    "pins every action at the commit and version of the workspace's CI-01 table",
    () => {
      // The row form that the workspace's .github/scripts/verify-action-pins.mjs reads (TABLE_ROW);
      // a change of the table's form goes to both.
      const rows = readFileSync(CI_TABLE, "utf8").matchAll(
        /^\|\s*`([^`]+)`\s*\|\s*(v[\w.-]+)\s*\|\s*`([0-9a-f]{40})`\s*\|/gmu,
      );
      const table = new Map(
        [...rows].map(([, action, version, commit]) => [action, { version, commit }]),
      );
      for (const [action, pinned] of ACTION_PINS) expect(table.get(action), action).toEqual(pinned);
    },
  );
});

describe("workflow grant gate: reading workflows strictly, and checkouts", () => {
  it("refuses a workflow in any form the strict reader does not read", () => {
    const base = workflow({ job: writeJob, steps: run(SCRIPT) });
    for (const [text, refused] of [
      [base.replace("jobs:", '"jobs":'), "a line the reader does not understand"],
      [base.replace("jobs:", "jobs :"), "a line the reader does not understand"],
      [`\uFEFF${base}`, "a byte order mark"],
      [
        base
          .replace("    steps:\n", "    steps: [{run: node x.mjs}]\n")
          .replace(/\n {6}- [\s\S]*$/u, "\n"),
        "a flow collection",
      ],
      [
        base.replace("    steps:\n", "    defaults:\n      run: {shell: python}\n    steps:\n"),
        "a flow collection",
      ],
      [
        base.replace("        run: |", '        "shell": python\n        run: |'),
        "a line the reader does not understand",
      ],
      [base.replace("        run: |", "        run: >"), "a folded scalar"],
      [
        workflow({ job: writeJob, steps: '      - name: Step\n        run: "a\\nb"\n' }),
        "an escape in a double-quoted value",
      ],
      [
        base.replace("    steps:\n", "    steps: *steps\n").replace(/\n {6}- [\s\S]*$/u, "\n"),
        "an alias",
      ],
      [
        base.replace("    steps:\n", '    "env":\n      BASH_ENV: x\n    steps:\n'),
        "a line the reader does not understand",
      ],
      [
        '{"on": "push", "permissions": {"contents": "write"}, "jobs": {}}',
        "a line the reader does not understand",
      ],
      [base.replace("name: Test", "name: &n Test"), "an anchor"],
      [base.replace("name: Test", "name: !!str Test"), "a tag"],
    ])
      expect(problemsOf(text), refused).toEqual([expect.stringContaining(`holds ${refused}`)]);
  });

  it("refuses each line break of YAML 1.1 that would hide a grant in a comment", () => {
    for (const [character, code] of [
      ["\u0085", "U+0085"],
      ["\u2028", "U+2028"],
      ["\u2029", "U+2029"],
    ]) {
      // PyYAML and libyaml read the comment's tail as three lines: a write grant for the job.
      const hidden = workflow({ steps: run("node build.mjs") }).replace(
        "  build:\n",
        `  build:\n    # Read-only.${character}    permissions:${character}      contents: write\n`,
      );
      expect(problemsOf(hidden), code).toEqual([
        `w.yml:11: holds the line break ${code}, outside the plain YAML the gate reads (CORE-55)`,
      ]);
    }
  });

  it("refuses a key that differs from one the gate reads only by case", () => {
    for (const [text, key] of [
      [
        workflow({
          job: "    Permissions:\n      contents: write\n",
          steps: run("node build.mjs"),
        }),
        "Permissions",
      ],
      [
        workflow({
          job: writeJob,
          steps: run(SCRIPT, { extra: "        Env:\n          BASH_ENV: x\n" }),
        }),
        "Env",
      ],
      [
        workflow({
          steps:
            "      - name: Step\n        Uses: actions/setup-go@0123456789abcdef0123456789abcdef01234567\n",
        }),
        "Uses",
      ],
    ])
      expect(problemsOf(text), key).toEqual([
        expect.stringContaining(
          `has the key ${key}, which differs from ${key.toLowerCase()} only by case`,
        ),
      ]);
  });

  it("reads a workflow's bytes as strict UTF-8, and refuses a byte that is not UTF-8 by its line", () => {
    const text = workflow({ steps: run("echo Z") });
    expect(problemsOf(Buffer.from(text, "utf8"))).toEqual([]);
    const bytes = Buffer.from(text, "utf8");
    // A lone 0x85, which a Latin-1 reading would take for NEL, a line break of YAML 1.1.
    bytes[bytes.indexOf("Z")] = 0x85;
    expect(problemsOf(bytes)).toEqual([
      "w.yml:15: holds bytes that are not UTF-8, outside the plain YAML the gate reads (CORE-55)",
    ]);
  });

  it("refuses a checkout that keeps its credentials, in any job", () => {
    const keeps = `      - uses: ${CHECKOUT}\n        with:\n          ref: main\n`;
    const drops = `      - uses: ${CHECKOUT}\n        with:\n          persist-credentials: false\n`;
    expect(problemsOf(workflow({ steps: keeps }))).toEqual([
      expect.stringMatching(
        /^w\.yml:\d+: job build checks out without persist-credentials: false/u,
      ),
    ]);
    expect(problemsOf(workflow({ job: writeJob, steps: drops }))).toEqual([]);
  });
});
