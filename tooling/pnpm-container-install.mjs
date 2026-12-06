// How Dockerfile.reproducible installs pnpm, as the container check requires it: the RUN that binds
// pnpm's npm package and the package of its program to package.json's pins (packageManager,
// pnpmExecutableSha512), read as Docker reads it (docker-stage-graph.mjs). The held pnpm patch of
// the next canonical WASM build gives the Dockerfile that RUN and has
// tooling/verify-reproducible-container.mjs call this.
//
// What holds the file to its review is the SHA-256 of the whole of it, which the container check
// pins (reproducible-container.mjs) and checks on the host before Docker reads the file: any change
// fails until the reviewed commit pins its new hash. The rules below name what that review covers,
// and refuse these forms as written:
// - That RUN holds exactly PNPM_RUN_STEPS, in their order, joined by `&&`: no step stands between
//   the checks and the install, and no `||`, `;`, `&` or `export` changes one.
// - package.json alone is copied to /tmp/build-package.json, from which both pins are read.
// - No other instruction names npm, npx, Corepack, build-package.json or sha512sum; pnpm runs only
//   as the file's own three commands; no instruction is ADD, SHELL or ONBUILD; and no ENV or ARG
//   holds a backslash, sets a name that is not a plain identifier, or sets npm's or Corepack's
//   configuration, NODE_OPTIONS, BASH_ENV, a variable of the dynamic loader, or a PATH other than
//   the build's.
// They read the text as written, so these pass them and only the pin stops them: a name that the
// shell builds at run time or that quotes split (`n"p"m`); Docker's own expansion of `${...}` in a
// COPY or an ENV value, and the JSON of an exec-form instruction; a stage that the release target
// does not build; a COPY or a `RUN --mount` that writes over the program or brings an npmrc; and a
// variable outside the list, such as RUSTC_WRAPPER or pnpm's own pnpm_config_*.

import { dockerInstructions, shellWords, singleSpaced } from "./docker-stage-graph.mjs";
import { CONTAINER_PNPM_PLATFORM } from "./project-metadata.mjs";

/**
 * The steps of the pnpm RUN, in their order, as the shell splits their words: the pins read from
 * package.json, the Rust versions, the two tarballs packed and checked against their pins, both
 * installed without optional dependencies and removed, then the version tests.
 */
export const PNPM_RUN_STEPS = Object.freeze([
  `package_manager="$(node -p 'require("/tmp/build-package.json").packageManager')"`,
  'pnpm_version="${package_manager%%+*}"',
  'pnpm_version="${pnpm_version#pnpm@}"',
  'pnpm_sha512="${package_manager##*+sha512.}"',
  `pnpm_executable_sha512="$(node -p 'require("/tmp/build-package.json").pnpmExecutableSha512["${CONTAINER_PNPM_PLATFORM}"]')"`,
  `rust_version="$(node -p 'require("/tmp/toolchain-pins.json").rust')"`,
  `bindgen_version="$(node -p 'require("/tmp/toolchain-pins.json").wasmBindgen')"`,
  "git config --system http.version HTTP/1.1",
  `npm pack --silent --pack-destination /tmp "pnpm@\${pnpm_version}" "@pnpm/exe.${CONTAINER_PNPM_PLATFORM}@\${pnpm_version}"`,
  'echo "${pnpm_sha512}  /tmp/pnpm-${pnpm_version}.tgz" | sha512sum --check --strict',
  `echo "\${pnpm_executable_sha512}  /tmp/pnpm-exe.${CONTAINER_PNPM_PLATFORM}-\${pnpm_version}.tgz" | sha512sum --check --strict`,
  `npm install --global --omit=optional "/tmp/pnpm-exe.${CONTAINER_PNPM_PLATFORM}-\${pnpm_version}.tgz" "/tmp/pnpm-\${pnpm_version}.tgz"`,
  `rm "/tmp/pnpm-\${pnpm_version}.tgz" "/tmp/pnpm-exe.${CONTAINER_PNPM_PLATFORM}-\${pnpm_version}.tgz"`,
  'cargo install wasm-bindgen-cli --version "${bindgen_version}" --locked',
  'test "$(pnpm --version)" = "${pnpm_version}"',
  `test "$(cargo --version | cut -d ' ' -f 1-2)" = "cargo \${rust_version}"`,
  'test "$(wasm-bindgen --version)" = "wasm-bindgen ${bindgen_version}"',
]);
const INSTALL_COPY = "COPY package.json /tmp/build-package.json";
// The pnpm commands of the other instructions, each a whole step of its RUN.
const PNPM_COMMANDS = ["pnpm install --frozen-lockfile", "pnpm verify", "pnpm build:matrix:smoke"];
// The PATH the build sets: cargo's programs, then /usr/local/bin, where Node.js and pnpm live.
const BUILD_PATH = "/root/.cargo/bin:/usr/local/bin:/usr/local/sbin:/usr/sbin:/usr/bin:/sbin:/bin";
// What no ENV or ARG sets (an ARG reaches every later RUN's environment too): npm's and Corepack's
// configuration, Node.js's options, the dynamic loader's variables and the file bash reads first.
// A name is a plain identifier, and no ENV or ARG holds a backslash, which Docker's word splitter
// takes as an escape where shellWords would open a quote.
const VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/u;
const REFUSED_VARIABLE = /^(?:npm_config_|COREPACK_|LD_)|^(?:NODE_OPTIONS|BASH_ENV)$/iu;
const REFUSED_KEYWORDS = ["ADD", "SHELL", "ONBUILD"];

/** The keyword of a single-spaced instruction, in upper case. */
const keywordOf = (instruction) => instruction.split(" ", 1)[0].toUpperCase();

/** The variables an ENV or ARG instruction sets, each `{ name, value }` as written. */
function variablesOf(instruction) {
  const [, ...words] = shellWords(instruction);
  // `ENV NAME value` is the older form of one variable whose value is the rest of the line.
  if (keywordOf(instruction) === "ENV" && words.length > 0 && !words[0].includes("="))
    return [{ name: words[0], value: words.slice(1).join(" ") }];
  return words.map((word) => {
    const equals = word.indexOf("=");
    return equals === -1
      ? { name: word, value: undefined }
      : { name: word.slice(0, equals), value: word.slice(equals + 1) };
  });
}

/** Why the steps of the pnpm RUN `run` are not PNPM_RUN_STEPS, or undefined. */
function runStepsProblem(run) {
  const steps = run.replace(/^RUN /iu, "").split(" && ");
  const length = Math.max(steps.length, PNPM_RUN_STEPS.length);
  for (let index = 0; index < length; index += 1)
    if (steps[index] !== singleSpaced(PNPM_RUN_STEPS[index] ?? ""))
      return `its pnpm RUN must hold exactly the reviewed steps, and its step ${index + 1} is ${steps[index] ?? "missing"}`;
  return undefined;
}

/** Why `instruction`, one outside the pnpm RUN and its COPY, is refused, or undefined. */
function otherInstructionProblem(instruction) {
  const keyword = keywordOf(instruction);
  if (REFUSED_KEYWORDS.includes(keyword)) return `it uses ${keyword}, which the check refuses`;
  if (keyword === "ENV" || keyword === "ARG") {
    if (instruction.includes("\\"))
      return `its ${keyword} holds a backslash, which Docker reads as an escape`;
    for (const { name, value } of variablesOf(instruction)) {
      if (!VARIABLE_NAME.test(name))
        return `its ${keyword} sets ${name}, which is not a plain name`;
      if (REFUSED_VARIABLE.test(name))
        return `its ${keyword} sets ${name}, which changes how npm, Corepack, Node.js or the shell runs`;
      if (name === "PATH" && (keyword !== "ENV" || value !== BUILD_PATH))
        return `its ${keyword} sets PATH, which only ENV PATH=${BUILD_PATH} may`;
    }
  }
  if (/(?<!\w)(?:npm|npx|corepack)/iu.test(instruction))
    return "it runs npm, npx or Corepack outside its pnpm RUN";
  if (instruction.includes("sha512sum")) return "it names sha512sum outside its pnpm RUN";
  for (const { index } of instruction.matchAll(/(?<![\w-])pnpm(?![\w-])/gu)) {
    const rest = instruction.slice(index);
    if (!PNPM_COMMANDS.some((command) => rest === command || rest.startsWith(`${command} && `)))
      return `it runs pnpm otherwise than as ${PNPM_COMMANDS.join(", ")}: ${rest}`;
  }
  return undefined;
}

/**
 * Why `dockerfile` does not install pnpm as PNPM_RUN_STEPS says, or undefined (see the head of this
 * module). Throws where the Dockerfile reader does, for a form it does not read.
 */
export function pnpmInstallProblem(dockerfile) {
  const instructions = dockerInstructions(dockerfile).map(singleSpaced);
  const runs = instructions.filter(
    (instruction) =>
      keywordOf(instruction) === "RUN" && instruction.includes("pnpm_executable_sha512="),
  );
  if (runs.length !== 1) return "it must install pnpm in one RUN";
  const others = instructions.filter((instruction) => instruction !== runs[0]);
  if (
    others.filter((instruction) => instruction.includes("build-package.json")).join("\n") !==
    INSTALL_COPY
  )
    return "it must copy package.json alone to /tmp/build-package.json, and name that file nowhere but there and in its pnpm RUN";
  return (
    runStepsProblem(runs[0]) ??
    others
      .filter((instruction) => instruction !== INSTALL_COPY)
      .map(otherInstructionProblem)
      .find((problem) => problem !== undefined)
  );
}
