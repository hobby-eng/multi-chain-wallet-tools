import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  canonicalBuildProblem,
  dockerfilePinProblem,
  dockerignoreProblem,
  ignoreFileProblem,
} from "./reproducible-container.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dockerfile = readFileSync(new URL("../Dockerfile.reproducible", import.meta.url));
const workflow = (name) =>
  readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), "utf8");
/** `text` with `from` replaced once by `to`; `from` must be in it. */
function edited(text, from, to) {
  expect(text).toContain(from);
  return text.replace(from, to);
}
/** `text` with `lines` after `anchor`, which must be in it. */
const after = (text, anchor, lines) => edited(text, anchor, `${anchor}${lines}`);

describe("the pin of Dockerfile.reproducible", () => {
  it("admits the reviewed file", () => {
    expect(dockerfilePinProblem(dockerfile)).toBeUndefined();
  });

  it("refuses a file changed in one byte, naming its new hash", () => {
    const changed = Buffer.from(dockerfile);
    changed[changed.indexOf("pnpm verify")] = "P".charCodeAt(0);
    const sha256 = createHash("sha256").update(changed).digest("hex");
    expect(dockerfilePinProblem(changed)).toContain(`has the SHA-256 ${sha256}, not the reviewed`);
  });

  it("refuses the reviewed file against a changed or an empty pin", () => {
    for (const pin of ["0".repeat(64), ""])
      expect(dockerfilePinProblem(dockerfile, pin), pin).toContain("not the reviewed");
  });
});

describe("the ignore file that Docker reads for Dockerfile.reproducible", () => {
  const IGNORE = "Dockerfile.reproducible.dockerignore";

  it("admits this tree and a tree without it", () => {
    const empty = mkdtempSync(join(tmpdir(), "ignore-file-"));
    try {
      expect(ignoreFileProblem(root)).toBeUndefined();
      expect(ignoreFileProblem(empty)).toBeUndefined();
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  it("refuses a file, a folder or a link of that name, whatever the link leads to", () => {
    for (const make of [
      (path) => writeFileSync(path, "*\n"),
      (path) => mkdirSync(path),
      (path) => symlinkSync("nowhere", path),
    ]) {
      const tree = mkdtempSync(join(tmpdir(), "ignore-file-"));
      try {
        make(join(tree, IGNORE));
        expect(ignoreFileProblem(tree)).toBe(`${IGNORE} would replace the checked .dockerignore.`);
      } finally {
        rmSync(tree, { recursive: true, force: true });
      }
    }
  });
});

describe("the .dockerignore of the build context", () => {
  const ignore = readFileSync(new URL("../.dockerignore", import.meta.url), "utf8");
  // What cargo-fuzz writes from the repository's root, named here independently of the list.
  const FUZZ_OUTPUTS = ["corpus", "artifacts", "coverage"].map(
    (name) => `packages/zcash-orchard-wasm/fuzz/${name}`,
  );
  const without = (entry) =>
    ignore
      .split("\n")
      .filter((line) => line !== entry)
      .join("\n");

  it("admits this tree's .dockerignore", () => {
    expect(dockerignoreProblem(ignore)).toBeUndefined();
  });

  it("refuses a file that lets a fuzz run's outputs or another required folder into the context", () => {
    for (const entry of [
      ".git",
      "node_modules",
      ".pnpm-store",
      "dist",
      "**/target",
      ...FUZZ_OUTPUTS,
    ])
      expect(dockerignoreProblem(without(entry)), entry).toBe(
        `.dockerignore must exclude ${entry}`,
      );
  });

  it("refuses a file that keeps the GitHub workflows out", () => {
    for (const entry of [".github", ".github/**"])
      expect(dockerignoreProblem(`${ignore}${entry}\n`), entry).toBe(
        ".dockerignore must include the GitHub workflows verified inside the canonical container.",
      );
  });
});

const STEP = "        run: ./tooling/build-reproducible.sh\n";
const NAME = "      - name: Verify sources and build release assets in the canonical container\n";
const JOB = "  release:\n    needs: browser\n";
const CHECKOUT =
  "      - name: Check out the tagged revision\n" +
  "        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n" +
  "        with:\n" +
  "          persist-credentials: false\n";
const NODE =
  "      - name: Install the pinned Node runtime\n" +
  "        uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0\n" +
  "        with:\n" +
  "          node-version-file: .node-version\n" +
  "          package-manager-cache: false\n";
const COMMENT = "      # The script runs the container check";
const LAUNCHERS = "      - name: Build the Linux and Windows executables";
const ONLY = "a workflow builds Dockerfile.reproducible only in the step";

describe("the step that builds Dockerfile.reproducible", () => {
  it("admits the one build step of each workflow that builds the file", () => {
    for (const name of ["ci.yml", "full-wasm.yml", "release.yml"])
      expect(canonicalBuildProblem(workflow(name)), name).toBeUndefined();
  });

  it("refuses Docker and the build script in any other line, in any job", () => {
    for (const [step, shown] of [
      ["        run: docker images\n", "docker images"],
      [
        "        run: |\n          docker build --file Dockerfile.reproducible .\n",
        "docker build --file Dockerfile.reproducible .",
      ],
      // A line joined with the next at a backslash before its line break, as the shell joins them.
      ["        run: |\n          dock\\\n          er build .\n", "docker build ."],
      ["        run: node tooling/build-reproducible.mjs\n", "node tooling/build-reproducible.mjs"],
      [
        "        run: ./tooling/build-reproducible.sh --wasm\n",
        "./tooling/build-reproducible.sh --wasm",
      ],
      [
        "        run: cd next && ./tooling/build-reproducible.sh\n",
        "cd next && ./tooling/build-reproducible.sh",
      ],
    ]) {
      const source = edited(
        workflow("release.yml"),
        LAUNCHERS,
        `      - name: Build again\n${step}\n${LAUNCHERS}`,
      );
      expect(canonicalBuildProblem(source), step).toBe(
        `job release runs \`${shown}\`; ${ONLY} \`run: ./tooling/build-reproducible.sh\``,
      );
    }
    const check = after(
      workflow("ci.yml"),
      "        run: pnpm format:check\n",
      "      - name: Show\n        run: docker images\n",
    );
    expect(canonicalBuildProblem(check)).toMatch(/^job check runs `docker images`; /u);
    for (const action of [
      "docker/build-push-action@v6",
      "Docker/Build-Push-Action@v6",
      "docker://alpine",
    ]) {
      const source = after(
        workflow("full-wasm.yml"),
        STEP,
        `\n      - name: Build again\n        uses: ${action}\n`,
      );
      expect(canonicalBuildProblem(source), action).toBe(
        `job verify uses \`${action}\`; ${ONLY} \`run: ./tooling/build-reproducible.sh\``,
      );
    }
  });

  it("refuses the build step in another text, twice, or not at all", () => {
    const block = edited(
      workflow("release.yml"),
      STEP,
      "        run: |\n          ./tooling/build-reproducible.sh\n",
    );
    expect(canonicalBuildProblem(block)).toMatch(
      /^job release runs `\.\/tooling\/build-reproducible\.sh`; /u,
    );
    expect(
      canonicalBuildProblem(after(workflow("release.yml"), STEP, `\n      - name: Again\n${STEP}`)),
    ).toBe(
      "it runs `./tooling/build-reproducible.sh` in 2 steps; it builds Dockerfile.reproducible in one",
    );
    expect(canonicalBuildProblem(workflow("upstream-versions.yml"))).toBe(
      "it runs `./tooling/build-reproducible.sh` in 0 steps; it builds Dockerfile.reproducible in one",
    );
  });

  it("refuses a key of the build step that changes whether, where or how it runs", () => {
    for (const [key, lines] of [
      ["if", "        if: false\n"],
      ["continue-on-error", "        continue-on-error: true\n"],
      ["shell", "        shell: sh\n"],
      ["working-directory", "        working-directory: next\n"],
      ["env", "        env:\n          NODE_OPTIONS: --import=./x.mjs\n"],
      ["id", "        id: build\n"],
    ])
      expect(canonicalBuildProblem(after(workflow("release.yml"), NAME, lines)), key).toBe(
        `its build step sets \`${key}:\`; that step has a name and \`run: ./tooling/build-reproducible.sh\` alone`,
      );
  });

  it("names the line at which the strict reader refuses a workflow", () => {
    const flow = edited(workflow("release.yml"), "    needs: browser\n", "    needs: [browser]\n");
    expect(canonicalBuildProblem(flow)).toMatch(
      /^line \d+ holds a flow collection, outside the plain YAML that the check reads$/u,
    );
  });
});

describe("the job that builds Dockerfile.reproducible", () => {
  it("refuses a job or a workflow that sets the environment, shell, container, matrix or grants", () => {
    for (const [key, lines] of [
      ["env", "    env:\n      BASH_ENV: tooling/env.sh\n"],
      ["defaults", "    defaults:\n      run:\n        working-directory: next\n"],
      ["container", "    container: ubuntu:24.04\n"],
      ["services", "    services:\n      cache:\n        image: example/cache\n"],
      ["strategy", "    strategy:\n      matrix:\n        tree:\n          - next\n"],
      ["permissions", "    permissions:\n      contents: write\n"],
      ["continue-on-error", "    continue-on-error: true\n"],
      ["environment", "    environment: release\n"],
    ])
      expect(canonicalBuildProblem(after(workflow("release.yml"), JOB, lines)), key).toMatch(
        new RegExp(
          `^job release, which builds, sets \`${key}:\`; such a job sets only name, `,
          "u",
        ),
      );
    const runner = edited(
      workflow("release.yml"),
      `${JOB}    runs-on: ubuntu-24.04\n`,
      `${JOB}    runs-on: self-hosted\n`,
    );
    expect(canonicalBuildProblem(runner)).toBe(
      "job release, which builds, runs on `self-hosted`, not on ubuntu-24.04",
    );
    for (const [key, lines] of [
      ["env", "env:\n  NODE_OPTIONS: --import=./x.mjs\n\n"],
      ["defaults", "defaults:\n  run:\n    shell: sh\n\n"],
    ])
      expect(canonicalBuildProblem(edited(workflow("ci.yml"), "jobs:\n", `${lines}jobs:\n`))).toBe(
        `it sets \`${key}:\` for every job, the one that builds among them`,
      );
  });

  it("admits only the checkout and the pinned Node before the build, each as written", () => {
    const release = workflow("release.yml");
    // The browser job sets up the same Node first, so the release job's step is found by its checkout.
    const BOTH = `${CHECKOUT}\n${NODE}`;
    const prepare = "      - name: Prepare\n        run: echo prepared\n\n";
    const position = (step) =>
      `job release builds in its step ${step}; before it, it runs the checkout and the pinned Node alone, in this order`;
    const checkout = `step 1 of job release is not \`uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1\` with persist-credentials: false alone`;
    const node = `step 2 of job release is not \`uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce\` with node-version-file: .node-version and package-manager-cache: false alone`;
    for (const [source, refused] of [
      [edited(release, COMMENT, `${prepare}${COMMENT}`), position(4)],
      [edited(release, CHECKOUT, `${prepare}${CHECKOUT}`), position(4)],
      [edited(release, `${BOTH}\n`, `${CHECKOUT}\n`), position(2)],
      [edited(release, BOTH, `${NODE}\n${CHECKOUT}`), checkout],
      [after(release, CHECKOUT, "          ref: main\n"), checkout],
      [after(release, CHECKOUT, "          path: next\n"), checkout],
      [edited(release, CHECKOUT, CHECKOUT.replace(/@[0-9a-f]{40}/u, "@v7")), checkout],
      [after(release, BOTH, "          node-version: 26\n"), node],
      [edited(release, BOTH, BOTH.replace("cache: false", "cache: true")), node],
      [after(release, BOTH, "        env:\n          BASH_ENV: tooling/env.sh\n"), node],
      [after(release, BOTH, "        if: false\n"), node],
    ])
      expect(canonicalBuildProblem(source), refused).toBe(refused);
  });
});
