import { verifyToolchainProjections } from "./toolchain-pins.mjs";
import { DockerStageGraph, missingInstructions } from "./docker-stage-graph.mjs";
import { assertNoHostNetwork } from "./docker-network.mjs";
import { CANONICAL_WORKSPACE } from "./verify-wasm-integrity.mjs";
import { pinnedPnpm } from "./project-metadata.mjs";
import {
  canonicalBuildProblem,
  dockerfilePinProblem,
  ignoreFileProblem,
} from "./reproducible-container.mjs";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const read = (path) => readFileSync(resolve(root, path), "utf8");
verifyToolchainProjections(root);
// Read once: its bytes are hashed for the pin below, and their text is read by the rules after it.
const dockerfileBytes = readFileSync(resolve(root, "Dockerfile.reproducible"));
const dockerfile = dockerfileBytes.toString("utf8");

// The pin holds the file to its review (reproducible-container.mjs). This check runs on the host
// before Docker reads the file, in `pnpm check` and first in build-reproducible.mjs, through which
// ci.yml, full-wasm.yml and release.yml build the file: inside the image, a changed file would
// choose what runs this check. The text rules below name what the review covers; a form they do
// not read changes the hash all the same.
const pinProblem = dockerfilePinProblem(dockerfileBytes);
if (pinProblem !== undefined) throw new Error(pinProblem);
// Docker would read Dockerfile.reproducible.dockerignore in place of the .dockerignore below.
const ignoreProblem = ignoreFileProblem(root);
if (ignoreProblem !== undefined) throw new Error(ignoreProblem);
const shellWrapper = read("tooling/build-reproducible.sh");
const orchestrator = read("tooling/build-reproducible.mjs");
const manifest = JSON.parse(read("package.json"));
const nodeVersion = read(".node-version").trim();
const expectedNodeEngine = `>=${nodeVersion}`;
if (manifest.engines?.node !== expectedNodeEngine) {
  throw new Error(`package.json engines.node must be ${expectedNodeEngine}.`);
}
// An exact pnpm version with the SHA-512 of its npm package, which Corepack checks, and the SHA-512
// of the package of its program for the container's platform (pnpmExecutableSha512).
pinnedPnpm(manifest);
if (!String(manifest.scripts.verify).includes("node tooling/verify-dependency-provenance.mjs")) {
  throw new Error("The canonical pnpm verify command must enforce dependency provenance.");
}

function requireMatch(text, pattern, message) {
  if (!pattern.test(text)) throw new Error(message);
}

// The canonical WASM record writer recognizes the container by this checkout location.
if (!dockerfile.split("\n").includes(`WORKDIR ${CANONICAL_WORKSPACE}`))
  throw new Error(`Dockerfile.reproducible must build in WORKDIR ${CANONICAL_WORKSPACE}.`);

requireMatch(
  dockerfile,
  /^FROM buildpack-deps:noble@sha256:[a-f0-9]{64} AS toolchain$/m,
  "The canonical base image must be pinned by an immutable SHA-256 digest.",
);
// What the review of the pinned file covers, by name; the pin above is what holds. Whole
// instructions, matched exactly, blanks outside quotes aside: a gate followed by `|| true` or by
// another step is not the gate.
const missing = missingInstructions(dockerfile, [
  `ARG NODE_VERSION=${nodeVersion}`,
  "ARG NODE_ARCHIVE_SHA256=d28a96af6c38596f6d9d97c0ee531c13d238d757742387d1928de822d959e997",
  "ARG RUSTUP_VERSION=1.29.3",
  "ARG RUSTUP_INIT_SHA256=b1c8cb14e30889e7e2999e6b69e62d9e9b9ffc0f4df8180564d306d9680e6c55",
  "ARG CLANG_VERSION=1:18.0-59~exp2",
  "ARG WASI_LIBC_VERSION=0.0~git20230113.4362b18-3",
  "ARG SOURCE_COMMIT=unavailable",
  "ARG SOURCE_DIRTY=false",
  "RUN --network=none node tooling/build-all-wasm.mjs && node tooling/verify-wasm-integrity.mjs --write && node tooling/wasm-catalog.mjs snapshot /tmp/wasm-artifacts",
  "RUN --network=none pnpm verify",
  "RUN --network=none pnpm build:matrix:smoke",
  "RUN node tooling/wasm-catalog.mjs snapshot /tmp/committed-generated",
  "RUN node tooling/wasm-catalog.mjs verify /tmp/committed-generated",
  "COPY --from=wasm-built /tmp/wasm-artifacts /generated",
  "FROM scratch AS artifacts",
  "FROM scratch AS wasm-artifacts",
]);
if (missing.length > 0) throw new Error(`Missing canonical container instruction: ${missing[0]}`);
// Parts of longer instructions.
for (const expected of [
  "CARGO_NET_GIT_FETCH_WITH_CLI=true",
  'apt-get install --yes --no-install-recommends "clang=${CLANG_VERSION}" "wasi-libc=${WASI_LIBC_VERSION}"',
  'CFLAGS_wasm32_unknown_unknown="-I/usr/include/wasm32-wasi -include /usr/include/wasm32-wasi/string.h"',
  "git config --system http.version HTTP/1.1",
  'npm install --global "${package_manager}"',
  'cargo install wasm-bindgen-cli --version "${bindgen_version}" --locked',
  "for attempt in 1 2 3 4 5",
  "Cargo fetch attempt ${attempt} failed",
  "node tooling/wasm-catalog.mjs fetch",
  "VERIFICATION_COMMIT=${SOURCE_COMMIT}",
  "VERIFICATION_DIRTY=${SOURCE_DIRTY}",
]) {
  if (!dockerfile.includes(expected))
    throw new Error(`Missing canonical container assertion: ${expected}`);
}

const stages = new DockerStageGraph(dockerfile);
const wasmCommands = stages.runCommands("wasm-artifacts").join("\n");
if (/\bpnpm\s+(?:verify\b|build:matrix:smoke\b)/u.test(wasmCommands))
  throw new Error("WASM regeneration must not execute release verification or the build matrix.");
const releaseCommands = stages.runCommands("artifacts").join("\n");
for (const required of [
  "pnpm verify",
  "pnpm build:matrix:smoke",
  "verify /tmp/committed-generated",
])
  if (!releaseCommands.includes(required))
    throw new Error(`The release target lost its mandatory gate: ${required}`);

for (const expected of [
  'spawnSync("git", ["rev-parse", "HEAD"]',
  'spawnSync("git", ["status", "--porcelain"]',
  "`SOURCE_COMMIT=${sourceCommit}`",
  "`SOURCE_DIRTY=${String(sourceDirty)}`",
]) {
  if (!orchestrator.includes(expected)) {
    throw new Error(
      `The local reproducible-build wrapper is missing provenance binding: ${expected}`,
    );
  }
}

// The cloud setup installs Node.js and rustup-init only against the pins above, and its pin of the
// Node.js binary, for the npm fallback, is of the same version. It installs Corepack only from the
// tarball with its own pinned SHA-512 integrity, without package scripts.
const cloudSetup = read("tooling/cloud-setup.sh");
for (const expected of [
  'dockerfile_arg() { sed -n "s/^ARG $1=//p" "$repository/Dockerfile.reproducible"; }',
  'node_archive_sha256="$(dockerfile_arg NODE_ARCHIVE_SHA256)"',
  'rustup_version="$(dockerfile_arg RUSTUP_VERSION)"',
  'rustup_init_sha256="$(dockerfile_arg RUSTUP_INIT_SHA256)"',
  `node_binary="${nodeVersion} `,
  'corepack_integrity="sha512-',
  'verified_download "$corepack_tarball_url" "$hex" "$work/corepack-$corepack_version.tgz" 512',
  'npm install --global --prefix "$tools/node" --ignore-scripts',
])
  if (!cloudSetup.includes(expected))
    throw new Error(`tooling/cloud-setup.sh lost its pinned installer check: ${expected}`);

if (!shellWrapper.includes('exec node "$root/tooling/build-reproducible.mjs" "$@"'))
  throw new Error("The shell entry point must delegate to the catalog-based build orchestrator.");

// ci.yml, full-wasm.yml and release.yml build the pinned file only through build-reproducible.mjs,
// in one step of fixed text after the checkout and the pinned Node alone, and no other line of
// theirs names Docker or the orchestrator.
for (const path of [
  ".github/workflows/ci.yml",
  ".github/workflows/full-wasm.yml",
  ".github/workflows/release.yml",
]) {
  const problem = canonicalBuildProblem(read(path));
  if (problem !== undefined) throw new Error(`${path}: ${problem}.`);
}

assertNoHostNetwork(
  [
    ".github/workflows/ci.yml",
    ".github/workflows/full-wasm.yml",
    ".github/workflows/release.yml",
    ".github/workflows/launchers.yml",
    "tooling/build-reproducible.mjs",
    "tooling/build-launchers-reproducible.mjs",
    "Dockerfile.reproducible",
    "Dockerfile.launchers",
  ].map((path) => ({ path, text: read(path) })),
);

for (const path of [".github/workflows/ci.yml", ".github/workflows/release.yml"]) {
  const workflow = read(path);
  for (const expected of [
    "playwright install --with-deps chromium firefox",
    "pnpm test:browser:files",
    "pnpm test:browser:regressions",
    "pnpm test:browser:selective",
  ]) {
    if (!workflow.includes(expected))
      throw new Error(`${path} is missing the browser release gate: ${expected}`);
  }
}

for (const path of [
  ".github/workflows/ci.yml",
  ".github/workflows/full-wasm.yml",
  ".github/workflows/release.yml",
  ".github/workflows/vectors.yml",
]) {
  const workflow = read(path);
  if (!workflow.includes("node-version-file: .node-version")) {
    throw new Error(`${path} must read Node.js from .node-version.`);
  }
  if (/\n\s+version:\s+\d+\.\d+\.\d+\s*$/mu.test(workflow)) {
    throw new Error(`${path} must read pnpm from package.json packageManager.`);
  }
}
if (!read(".github/workflows/release.yml").includes("needs: browser")) {
  throw new Error("The release job must wait for the browser gate.");
}

const ignored = read(".dockerignore").split(/\r?\n/u);
for (const expected of [".git", "node_modules", ".pnpm-store", "dist", "**/target"]) {
  if (!ignored.includes(expected)) throw new Error(`.dockerignore must exclude ${expected}`);
}
if (ignored.includes(".github") || ignored.includes(".github/**")) {
  throw new Error(
    ".dockerignore must include the GitHub workflows verified inside the canonical container.",
  );
}

console.log("Canonical reproducible-container configuration verified.");
