import { describe, expect, it } from "vitest";
import { pnpmInstallProblem } from "./pnpm-container-install.mjs";

// Dockerfile.reproducible as the held pnpm patch writes it, its later stages shortened.
const DOCKERFILE = `FROM base AS toolchain
ARG NODE_VERSION=26.13.0
ENV CARGO_HOME=/root/.cargo \\
    PATH=/root/.cargo/bin:/usr/local/bin:/usr/local/sbin:/usr/sbin:/usr/bin:/sbin:/bin \\
    CI=true
RUN curl --fail --output /tmp/node.tar.xz "https://nodejs.org/dist/v\${NODE_VERSION}/node.tar.xz" \\
    && echo "\${NODE_ARCHIVE_SHA256}  /tmp/node.tar.xz" | sha256sum --check --strict \\
    && node --version
COPY tooling/toolchain-pins.json /tmp/toolchain-pins.json
COPY package.json /tmp/build-package.json
ENV CARGO_BUILD_JOBS=1
# package.json pins pnpm's version and the SHA-512 of its npm package.
RUN package_manager="$(node -p 'require("/tmp/build-package.json").packageManager')" \\
    && pnpm_version="\${package_manager%%+*}" \\
    && pnpm_version="\${pnpm_version#pnpm@}" \\
    && pnpm_sha512="\${package_manager##*+sha512.}" \\
    && pnpm_executable_sha512="$(node -p 'require("/tmp/build-package.json").pnpmExecutableSha512["linux-x64"]')" \\
    && rust_version="$(node -p 'require("/tmp/toolchain-pins.json").rust')" \\
    && bindgen_version="$(node -p 'require("/tmp/toolchain-pins.json").wasmBindgen')" \\
    && git config --system http.version HTTP/1.1 \\
    && npm pack --silent --pack-destination /tmp "pnpm@\${pnpm_version}" "@pnpm/exe.linux-x64@\${pnpm_version}" \\
    && echo "\${pnpm_sha512}  /tmp/pnpm-\${pnpm_version}.tgz" | sha512sum --check --strict \\
    && echo "\${pnpm_executable_sha512}  /tmp/pnpm-exe.linux-x64-\${pnpm_version}.tgz" | sha512sum --check --strict \\
    && npm install --global --omit=optional \\
         "/tmp/pnpm-exe.linux-x64-\${pnpm_version}.tgz" "/tmp/pnpm-\${pnpm_version}.tgz" \\
    && rm "/tmp/pnpm-\${pnpm_version}.tgz" "/tmp/pnpm-exe.linux-x64-\${pnpm_version}.tgz" \\
    && cargo install wasm-bindgen-cli --version "\${bindgen_version}" --locked \\
    && test "$(pnpm --version)" = "\${pnpm_version}" \\
    && test "$(cargo --version | cut -d ' ' -f 1-2)" = "cargo \${rust_version}" \\
    && test "$(wasm-bindgen --version)" = "wasm-bindgen \${bindgen_version}"

FROM toolchain AS dependencies
WORKDIR /workspace
COPY . .
RUN pnpm install --frozen-lockfile \\
    && node tooling/wasm-catalog.mjs fetch

FROM dependencies AS built
RUN --network=none pnpm verify
RUN --network=none pnpm build:matrix:smoke
`;
const LAST_STEP = '    && test "$(wasm-bindgen --version)" = "wasm-bindgen ${bindgen_version}"\n';
const BEFORE_INSTALL = "    && npm install --global --omit=optional \\\n";
const PACK = "    && npm pack --silent";
const LATER = "\nFROM dependencies AS built\n";
const EARLIER = "COPY package.json /tmp/build-package.json\n";

/** DOCKERFILE with `old` replaced by `replacement`; `old` must be in it. */
function changed(old, replacement) {
  expect(DOCKERFILE).toContain(old);
  return DOCKERFILE.replace(old, replacement);
}
/** DOCKERFILE with `instruction` added before the built stage. */
const later = (instruction) => changed(LATER, `\n${instruction}\n${LATER}`);
/** DOCKERFILE with `instruction` added before the COPY of package.json. */
const earlier = (instruction) => changed(EARLIER, `${instruction}\n${EARLIER}`);

describe("how the canonical container installs pnpm", () => {
  it("admits the pinned install, read with its continuations joined", () => {
    expect(pnpmInstallProblem(DOCKERFILE)).toBeUndefined();
  });

  it("refuses any step added to, dropped from or changed in the pnpm RUN", () => {
    for (const dockerfile of [
      // R1 to R5: a second download, an overwritten tarball, an exported pin, a shadowed sha512sum,
      // and the whole chain sent to the background.
      changed(
        BEFORE_INSTALL,
        `    && npm pack --silent --pack-destination /tmp "pnpm@\${pnpm_version}" "@pnpm/exe.linux-x64@\${pnpm_version}" \\\n${BEFORE_INSTALL}`,
      ),
      changed(
        BEFORE_INSTALL,
        `    && curl -fsSL -o "/tmp/pnpm-exe.linux-x64-\${pnpm_version}.tgz" https://example.invalid/x \\\n${BEFORE_INSTALL}`,
      ),
      changed(PACK, `    && export pnpm_executable_sha512=${"b".repeat(128)} \\\n${PACK}`),
      changed(PACK, `    && ln -sf /bin/true /usr/local/bin/sha512sum \\\n${PACK}`),
      changed(LAST_STEP, `${LAST_STEP.trimEnd()} & wait\n`),
      // A check that may fail without failing the build, a step commented out or dropped, a pin
      // taken from a literal, and a pin set twice.
      changed("--strict \\\n    && echo", "--strict || true \\\n    && echo"),
      changed("--strict \\\n    && npm install", "--strict; true \\\n    && npm install"),
      changed('    && echo "${pnpm_executable_sha512}', '#    && echo "${pnpm_executable_sha512}'),
      changed('    && test "$(pnpm --version)" = "${pnpm_version}" \\\n', ""),
      changed(
        `RUN package_manager="$(node -p 'require("/tmp/build-package.json").packageManager')"`,
        "RUN package_manager=pnpm@12.18.0+sha512.0",
      ),
      changed(
        '    && pnpm_sha512="${package_manager##*+sha512.}" \\\n',
        '    && pnpm_sha512="${package_manager##*+sha512.}" \\\n    && pnpm_sha512=0 \\\n',
      ),
      // P1 to P3: Docker continues after a backslash and blanks, and across a line of blanks.
      changed(LAST_STEP, `${LAST_STEP.trimEnd()} \\ \n    || true\n`),
      changed(LAST_STEP, `${LAST_STEP.trimEnd()} \\\n\n    || true\n`),
      changed(
        LAST_STEP,
        `${LAST_STEP.trimEnd()} \\\n  \t\n    || npm ins -g "pnpm@\${pnpm_version}"\n`,
      ),
    ])
      expect(pnpmInstallProblem(dockerfile)).toMatch(
        /^its pnpm RUN must hold exactly the reviewed steps/u,
      );
  });

  it("refuses a heredoc, a parser directive and any character but printable ASCII and the tab", () => {
    // P4: BuildKit runs a heredoc's body as one script without -e.
    const heredoc = changed(`RUN package_manager=`, "RUN <<EOF\npackage_manager=").replace(
      LAST_STEP,
      `${LAST_STEP}true\nEOF\n`,
    );
    expect(() => pnpmInstallProblem(heredoc)).toThrow(/a heredoc/u);
    expect(() => pnpmInstallProblem(`# escape=\`\n${DOCKERFILE}`)).toThrow(/a parser directive/u);
    expect(() => pnpmInstallProblem(`# syntax=docker/dockerfile:1\n${DOCKERFILE}`)).toThrow(
      /a parser directive/u,
    );
    expect(() => pnpmInstallProblem(changed(LAST_STEP, `${LAST_STEP}\u00A0\n`))).toThrow(
      /the character U\+00A0 on its line/u,
    );
  });

  it("refuses another file at /tmp/build-package.json, by any instruction", () => {
    for (const dockerfile of [
      changed(EARLIER, `${EARLIER}COPY tooling/other.json /tmp/build-package.json\n`),
      earlier("COPY build-package.json /tmp/"),
      earlier(`RUN printf '{"packageManager":"pnpm@12.18.0"}' > /tmp/build-package.json`),
      later("RUN cp tooling/other.json /tmp/build-package.json"),
    ])
      expect(pnpmInstallProblem(dockerfile)).toMatch(/^it must copy package\.json alone/u);
  });

  it("refuses npm, npx and Corepack in every other instruction, in any spelling it can read", () => {
    for (const command of [
      'npm -g install "pnpm@12.18.0"',
      'npm --global install "pnpm@12.18.0"',
      'npm ins -g "pnpm@12.18.0"',
      'npm isntall -g "pnpm@12.18.0"',
      "npm up -g pnpm",
      '"npm" install -g "pnpm@12.18.0"',
      'npm i -g "pnpm@12.18.0"',
      "npx pnpm@12.18.0 install --frozen-lockfile",
      "corepack enable",
      "printf 'include=optional\\n' > /usr/local/etc/npmrc",
    ])
      expect(pnpmInstallProblem(later(`RUN ${command}`)), command).toBe(
        "it runs npm, npx or Corepack outside its pnpm RUN",
      );
    expect(
      pnpmInstallProblem(
        changed(
          "RUN pnpm install --frozen-lockfile",
          "RUN npm x --yes pnpm@12.18.0 -- install --frozen-lockfile",
        ),
      ),
    ).toBe("it runs npm, npx or Corepack outside its pnpm RUN");
    expect(
      pnpmInstallProblem(
        changed("    && node --version", "    && node --version \\\n    && npm --version"),
      ),
    ).toBe("it runs npm, npx or Corepack outside its pnpm RUN");
  });

  it("refuses pnpm outside its own commands, and sha512sum outside the pnpm RUN", () => {
    for (const command of [
      "curl -fsSL -o /usr/local/bin/pnpm https://example.invalid/pnpm",
      "pnpm self-update 12.18.0",
      "pnpm verify || true",
      "pnpm install --frozen-lockfile; pnpm dlx x",
    ])
      expect(pnpmInstallProblem(later(`RUN ${command}`)), command).toMatch(
        /^it runs pnpm otherwise/u,
      );
    expect(pnpmInstallProblem(earlier("RUN ln -sf /bin/true /usr/local/bin/sha512sum"))).toBe(
      "it names sha512sum outside its pnpm RUN",
    );
  });

  it("refuses ADD, SHELL and ONBUILD, and the variables that change npm, Corepack, Node.js or the shell", () => {
    for (const [instruction, refused] of [
      ["ADD tooling/other.json /tmp/other.json", "it uses ADD"],
      ['SHELL ["/bin/sh", "-c", "sh -c \\"$0\\" || true"]', "it uses SHELL"],
      ["ONBUILD RUN true", "it uses ONBUILD"],
      ["ENV npm_config_include=optional", "its ENV sets npm_config_include"],
      ["ENV NPM_CONFIG_REGISTRY=https://example.invalid", "its ENV sets NPM_CONFIG_REGISTRY"],
      ["ARG COREPACK_INTEGRITY_KEYS=0", "its ARG sets COREPACK_INTEGRITY_KEYS"],
      ["ENV COREPACK_NPM_REGISTRY https://example.invalid", "its ENV sets COREPACK_NPM_REGISTRY"],
      ['ENV NODE_OPTIONS="--import=data:text/javascript,0"', "its ENV sets NODE_OPTIONS"],
      ["ENV CI=true LD_PRELOAD=/tmp/x.so", "its ENV sets LD_PRELOAD"],
      ["ENV BASH_ENV=/tmp/x.sh", "its ENV sets BASH_ENV"],
      ["ENV PATH=/tmp/bin:/usr/local/bin:/usr/bin:/bin", "its ENV sets PATH"],
      ["ARG PATH=/tmp/bin", "its ARG sets PATH"],
      // E5 to E7, E1: Docker's word splitter takes a backslash as an escape, and an escaped quote
      // opens no quote, so a refused name would follow it.
      [String.raw`ENV A=\"x LD_PRELOAD=/tmp/x.so`, "its ENV holds a backslash"],
      [
        String.raw`ENV A=\"x PATH=/tmp/bin:/usr/local/bin:/usr/bin:/bin`,
        "its ENV holds a backslash",
      ],
      [String.raw`ARG A=\"x NODE_OPTIONS=--require=/tmp/x.js`, "its ARG holds a backslash"],
      [String.raw`ENV n\pm_config_script_shell=/tmp/sh`, "its ENV holds a backslash"],
      // E4: Docker expands an ARG in the name of an ENV.
      ["ARG L=LD_PRELOAD\nENV ${L}=/tmp/x.so", "its ENV sets ${L}, which is not a plain name"],
    ])
      expect(pnpmInstallProblem(earlier(instruction)), instruction).toMatch(
        new RegExp(`^${refused.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}`, "u"),
      );
  });
});
