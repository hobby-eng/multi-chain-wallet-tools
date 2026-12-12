// The installer checks of tooling/cloud-setup.sh, run by sourcing it for its functions: a download
// is kept only with its pinned SHA-256 or SHA-512 and leaves nothing when it fails or stalls,
// Corepack is installed only from a tarball with its pinned integrity and pnpm runs only through
// it, and the npm fallback installs only the official Node.js binary.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const NODE_VERSION = readFileSync(new URL("../.node-version", import.meta.url), "utf8").trim();
const folders = [];

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function temporary() {
  const folder = mkdtempSync(join(tmpdir(), "cloud-setup-test-"));
  folders.push(folder);
  return folder;
}

const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const sha512 = (text) => createHash("sha512").update(text).digest("hex");
/** The npm registry's integrity of `text`: its SHA-512 in base64. */
const integrity = (text) => `sha512-${createHash("sha512").update(text).digest("base64")}`;

/**
 * The setup script in a repository of its own below a temporary folder, with the files it reads,
 * so that its paths (the repository, its siblings, ../workingspace) lead nowhere real.
 */
function isolatedScript() {
  const repository = join(temporary(), "repository");
  mkdirSync(join(repository, "tooling"), { recursive: true });
  for (const path of [
    "tooling/cloud-setup.sh",
    "tooling/toolchain-pins.json",
    ".node-version",
    "Dockerfile.reproducible",
  ])
    cpSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), join(repository, path));
  return join(repository, "tooling", "cloud-setup.sh");
}

/** The arguments of bash that run `commands` after sourcing the setup script, `args` as $1, $2, … */
const setupArguments = (commands, args) => [
  "-c",
  `source "$1" && shift && ${commands}`,
  "cloud-setup-test",
  isolatedScript(),
  ...args,
];

/** Runs `commands` in bash after sourcing the setup script, with `args` as $1, $2, … */
function withSetup(commands, ...args) {
  return spawnSync("bash", setupArguments(commands, args), { encoding: "utf8" });
}

/** As withSetup, without blocking, so that a server of this process can answer the script. */
function withSetupAsync(commands, ...args) {
  return new Promise((resolve) => {
    const child = spawn("bash", setupArguments(commands, args), {
      env: { ...process.env, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1" },
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("close", (status) => resolve({ status, stderr }));
  });
}

describe("the cloud setup's downloads", () => {
  it("keeps a download with its pinned SHA-256 and removes a tampered one", () => {
    const folder = temporary();
    const source = join(folder, "rustup-init");
    writeFileSync(source, "synthetic installer\n");
    const url = pathToFileURL(source).href;
    const kept = join(folder, "kept");
    expect(
      withSetup('verified_download "$1" "$2" "$3"', url, sha256("synthetic installer\n"), kept)
        .status,
    ).toBe(0);
    expect(readFileSync(kept, "utf8")).toBe("synthetic installer\n");
    const tampered = join(folder, "tampered");
    const result = withSetup(
      'verified_download "$1" "$2" "$3"',
      url,
      sha256("the installer as pinned\n"),
      tampered,
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("does not have its pinned SHA-256");
    expect(existsSync(tampered)).toBe(false);
  });

  it("keeps a download with its pinned SHA-512 and removes a tampered one", () => {
    const folder = temporary();
    const source = join(folder, "corepack.tgz");
    writeFileSync(source, "synthetic tarball\n");
    const url = pathToFileURL(source).href;
    const kept = join(folder, "kept");
    expect(
      withSetup('verified_download "$1" "$2" "$3" 512', url, sha512("synthetic tarball\n"), kept)
        .status,
    ).toBe(0);
    expect(readFileSync(kept, "utf8")).toBe("synthetic tarball\n");
    const tampered = join(folder, "tampered");
    const result = withSetup(
      'verified_download "$1" "$2" "$3" 512',
      url,
      sha512("the tarball as pinned\n"),
      tampered,
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("does not have its pinned SHA-512");
    expect(existsSync(tampered)).toBe(false);
  });

  it("leaves no file of a download that is cut off or stalls past its deadline", async () => {
    // Each answer promises 100 bytes and sends 5: /cut then closes the connection, /stall keeps it.
    const server = createServer((request, response) => {
      response.writeHead(200, { "content-length": "100" });
      response.write("first", () => {
        if (request.url === "/cut") response.socket.destroy();
      });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      for (const path of ["/cut", "/stall"]) {
        const target = join(temporary(), "rustup-init");
        const result = await withSetupAsync(
          'download_seconds=2 verified_download "$1" "$2" "$3"',
          `http://127.0.0.1:${server.address().port}${path}`,
          sha256("first"),
          target,
        );
        expect(result.status, path).not.toBe(0);
        expect(existsSync(target), path).toBe(false);
      }
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});

describe("the cloud setup's Corepack and pnpm", () => {
  it("reads an npm SHA-512 integrity as hex, its pinned Corepack's included", () => {
    expect(withSetup('integrity_hex "$1"', integrity("synthetic tarball\n")).stdout.trim()).toBe(
      sha512("synthetic tarball\n"),
    );
    expect(withSetup('integrity_hex "$corepack_integrity"').stdout.trim()).toMatch(
      /^[0-9a-f]{128}$/u,
    );
    for (const refused of [
      `sha256-${createHash("sha256").update("x").digest("base64")}`,
      "sha512-not base64",
      sha512("synthetic tarball\n"),
    ])
      expect(withSetup('integrity_hex "$1"', refused).status, refused).not.toBe(0);
  });

  /**
   * Runs install_corepack with the tarball at `url` pinned to `pinned` (an integrity), and a
   * stand-in npm that writes its arguments to a file; returns the result and those arguments.
   */
  function installCorepack(url, pinned) {
    const folder = temporary();
    const bin = join(folder, "bin");
    mkdirSync(bin);
    const calls = join(folder, "npm-calls");
    writeFileSync(join(bin, "npm"), `#!/bin/sh\nprintf '%s\\n' "$@" > "${calls}"\n`, {
      mode: 0o755,
    });
    const result = withSetup(
      'corepack_tarball_url="$1" corepack_integrity="$2" tools="$3" PATH="$4:$PATH" install_corepack',
      url,
      pinned,
      join(folder, "tools"),
      bin,
    );
    return { result, npm: existsSync(calls) ? readFileSync(calls, "utf8").split("\n") : undefined };
  }

  it("installs Corepack only from a tarball with its pinned integrity, without its scripts", () => {
    const tarball = join(temporary(), "corepack.tgz");
    writeFileSync(tarball, "synthetic corepack tarball\n");
    const url = pathToFileURL(tarball).href;
    const installed = installCorepack(url, integrity("synthetic corepack tarball\n"));
    expect(installed.result.status).toBe(0);
    expect(installed.npm).toEqual(
      expect.arrayContaining([
        "install",
        "--global",
        "--ignore-scripts",
        expect.stringMatching(/\/corepack-0\.37\.0\.tgz$/u),
      ]),
    );

    const tampered = installCorepack(url, integrity("the corepack tarball as pinned\n"));
    expect(tampered.result.status).not.toBe(0);
    expect(tampered.result.stderr).toContain("does not have its pinned SHA-512");
    expect(tampered.npm).toBeUndefined();
  });

  /**
   * Runs install_pnpm with a stand-in Corepack of `version` in the tools folder, the Corepack
   * tarball at `url` pinned to `pinned`, and stand-in npm and pnpm; returns the result and the
   * calls of the stand-ins.
   */
  function installPnpm(version, url, pinned) {
    const folder = temporary();
    const bin = join(folder, "bin");
    const tools = join(folder, "tools");
    mkdirSync(bin);
    mkdirSync(join(tools, "node", "bin"), { recursive: true });
    const calls = join(folder, "calls");
    const standIn = (path, script) =>
      writeFileSync(path, `#!/bin/sh\n${script}\n`, { mode: 0o755 });
    standIn(
      join(tools, "node", "bin", "corepack"),
      `if [ "$1" = --version ]; then echo ${version}; else echo "corepack $*" >> "${calls}"; fi`,
    );
    standIn(join(bin, "npm"), `echo "npm $*" >> "${calls}"`);
    standIn(
      join(bin, "pnpm"),
      `echo "pnpm $* keys=\${COREPACK_INTEGRITY_KEYS-unset} registry=\${COREPACK_NPM_REGISTRY-unset}" >> "${calls}"`,
    );
    const result = withSetup(
      "export COREPACK_INTEGRITY_KEYS=0 COREPACK_NPM_REGISTRY=https://registry.example && " +
        'tools="$1" corepack_tarball_url="$2" corepack_integrity="$3" PATH="$4:$PATH" install_pnpm',
      tools,
      url,
      pinned,
      bin,
    );
    return { result, calls: existsSync(calls) ? readFileSync(calls, "utf8") : "" };
  }

  it("stops before Corepack runs pnpm when the pinned Corepack cannot be installed", () => {
    const tarball = join(temporary(), "corepack.tgz");
    writeFileSync(tarball, "synthetic corepack tarball\n");
    const url = pathToFileURL(tarball).href;
    const refused = installPnpm("0.30.0", url, integrity("the corepack tarball as pinned\n"));
    expect(refused.result.status).toBe(1);
    expect(refused.result.stdout).toContain("Not ready: Corepack 0.37.0");
    expect(refused.calls).toBe("");

    const pinned = installPnpm("0.37.0", url, integrity("the corepack tarball as pinned\n"));
    expect(pinned.result.status).toBe(0);
    expect(pinned.calls).toContain("corepack enable");
    expect(pinned.calls).toContain("pnpm install --frozen-lockfile");
    // The caller's COREPACK_INTEGRITY_KEYS=0 would turn the program's signature check off.
    expect(pinned.calls).toContain("pnpm --version keys=unset registry=unset");
  });
});

describe("the cloud setup's Node.js and rustup-init", () => {
  it("reads the Node.js and rustup-init pins of the canonical Dockerfile", () => {
    const dockerfile = readFileSync(new URL("../Dockerfile.reproducible", import.meta.url), "utf8");
    const arg = (name) => new RegExp(`^ARG ${name}=(.+)$`, "mu").exec(dockerfile)?.[1];
    const result = withSetup(
      'printf "%s\\n" "$node_archive_sha256" "$rustup_version" "$rustup_init_sha256" "$node_binary"',
    );
    expect(result.stdout.trim().split("\n")).toEqual([
      arg("NODE_ARCHIVE_SHA256"),
      arg("RUSTUP_VERSION"),
      arg("RUSTUP_INIT_SHA256"),
      expect.stringMatching(
        new RegExp(`^${NODE_VERSION.replaceAll(".", "\\.")} [0-9a-f]{64}$`, "u"),
      ),
    ]);
  });

  /** An npm package whose bin/ holds `node` with `text` and a `corepack` beside it. */
  function npmPackage(text) {
    const folder = temporary();
    mkdirSync(join(folder, "package", "bin"), { recursive: true });
    writeFileSync(join(folder, "package", "bin", "node"), text);
    writeFileSync(join(folder, "package", "bin", "corepack"), "not installed\n");
    const archive = join(folder, "node-linux-x64.tgz");
    spawnSync("tar", ["-czf", archive, "-C", folder, "package"]);
    return archive;
  }

  it("installs only bin/node of the npm package, and only the official binary", () => {
    const tools = temporary();
    const pin = (text) => `node_binary="${NODE_VERSION} ${sha256(text)}" tools="$2"`;
    const official = npmPackage("official binary\n");
    expect(
      withSetup(`${pin("official binary\n")} install_npm_node "$1"`, official, tools).status,
    ).toBe(0);
    expect(readFileSync(join(tools, "node", "bin", "node"), "utf8")).toBe("official binary\n");
    expect(existsSync(join(tools, "node", "bin", "corepack"))).toBe(false);

    const other = temporary();
    const tampered = npmPackage("tampered binary\n");
    const result = withSetup(`${pin("official binary\n")} install_npm_node "$1"`, tampered, other);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("is not the official Node.js");
    expect(existsSync(join(other, "node"))).toBe(false);
  });
});

describe("the cloud setup's Docker daemon", () => {
  it("starts Docker's daemon without the lock that the start hook hands the setup", () => {
    const folder = temporary();
    const bin = join(folder, "bin");
    mkdirSync(bin);
    const seen = join(folder, "dockerd-descriptor-9");
    // A daemon that reports whether it holds descriptor 9, and a client that answers once it ran.
    writeFileSync(
      join(bin, "dockerd"),
      `#!/bin/sh\nif [ -e /proc/self/fd/9 ]; then echo open > "${seen}"; else echo closed > "${seen}"; fi\n`,
      { mode: 0o755 },
    );
    writeFileSync(join(bin, "docker"), `#!/bin/sh\n[ "$1" = info ] && [ -e "${seen}" ]\n`, {
      mode: 0o755,
    });
    const result = withSetup(
      'exec 9>>"$1" && tools="$2" PATH="$3:$PATH" start_docker',
      join(folder, "cloud-setup.lock"),
      folder,
      bin,
    );
    expect(result.status).toBe(0);
    expect(readFileSync(seen, "utf8")).toBe("closed\n");
  });
});

/** A repository whose cloud-setup.sh records that it ran after `delay` seconds, with the hook. */
function hookRepository(delay = 0) {
  const parent = temporary();
  const tooling = join(parent, "repository", "tooling");
  mkdirSync(tooling, { recursive: true });
  cpSync(
    fileURLToPath(new URL("./cloud-session-start.sh", import.meta.url)),
    join(tooling, "cloud-session-start.sh"),
  );
  writeFileSync(
    join(tooling, "cloud-setup.sh"),
    `sleep ${delay}\necho ran >> "${join(parent, "setup-runs")}"\n`,
  );
  const tools = join(parent, "workingspace");
  mkdirSync(tools);
  return {
    parent,
    hook: join(tooling, "cloud-session-start.sh"),
    status: join(tools, "cloud-setup.status"),
    lock: join(tools, "cloud-setup.lock"),
    runs: join(parent, "setup-runs"),
  };
}

const hookEnv = (env) => ({
  ...process.env,
  CLAUDE_CODE_REMOTE: "true",
  CLAUDE_ENV_FILE: "",
  ...env,
});
const startHook = (hook, env = {}) =>
  spawnSync("bash", [hook], { env: hookEnv(env), encoding: "utf8" });

/** Waits up to `limit` milliseconds for `condition`. */
async function until(condition, limit = 5000) {
  for (let waited = 0; !condition() && waited < limit; waited += 50)
    await new Promise((resolve) => setTimeout(resolve, 50));
  return condition();
}
const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const ready = (status) => existsSync(status) && readFileSync(status, "utf8") === "ready\n";

/** Starts `script` in a session of its own that holds `lock` on descriptor 9, as a setup does. */
const lockHolder = (lock, script) =>
  spawn("bash", ["-c", `exec 9>>"$1" && flock 9 && ${script}`, "holder", lock], {
    detached: true,
    stdio: "ignore",
  });

/** Expects the hook to start no setup while `script`, holding the lock, runs. */
async function expectNoSecondSetup(script, env = {}) {
  const { hook, status, lock, runs } = hookRepository();
  const holder = lockHolder(lock, script);
  try {
    await pause(300);
    writeFileSync(status, `running ${holder.pid}\n`);
    expect(startHook(hook, env).status).toBe(0);
    await pause(500);
    expect(existsSync(runs)).toBe(false);
    expect(readFileSync(status, "utf8")).toBe(`running ${holder.pid}\n`);
  } finally {
    if (holder.pid !== undefined) process.kill(-holder.pid, "SIGKILL");
  }
}

/** A folder of links to the programs that the hook runs, without those named in `without`. */
function programs(without) {
  const bin = join(temporary(), "bin");
  mkdirSync(bin);
  for (const program of ["bash", "dirname", "mkdir", "rm", "setsid", "flock", "sleep"]) {
    if (without.includes(program)) continue;
    const target = spawnSync("bash", ["-c", `command -v ${program}`], { encoding: "utf8" });
    symlinkSync(target.stdout.trim(), join(bin, program));
  }
  return bin;
}

describe("the cloud session's start hook and the lock of its setup", () => {
  it("starts the setup when no setup holds the lock, whatever the status says", async () => {
    for (const status of ["running 2147483647\n", "running\n", "running 0 1\n", "failed\n", ""]) {
      const repository = hookRepository();
      if (status !== "") writeFileSync(repository.status, status);
      expect(startHook(repository.hook).status).toBe(0);
      expect(await until(() => ready(repository.status)), status).toBe(true);
      expect(readFileSync(repository.runs, "utf8")).toBe("ran\n");
    }
  });

  it("starts no second setup while a setup holds the lock", async () => {
    await expectNoSecondSetup("sleep 30");
  });

  it("starts no second setup while a process of that setup runs after its wrapper ended", async () => {
    // The wrapper leaves a process that inherited the lock's descriptor behind, and ends.
    await expectNoSecondSetup("sleep 30 & exit 0");
  });

  it("starts one setup when two starts come at the same moment", async () => {
    const { hook, status, runs } = hookRepository(2);
    const both = spawnSync("bash", ["-c", 'bash "$1" & bash "$1" & wait', "two-starts", hook], {
      env: hookEnv({}),
      encoding: "utf8",
    });
    expect(both.status).toBe(0);
    expect(await until(() => ready(status), 8000)).toBe(true);
    expect(readFileSync(runs, "utf8")).toBe("ran\n");
  });

  it("starts the setup again when the last process that held the lock stays a zombie", async () => {
    const { hook, status, lock, runs } = hookRepository();
    // A child takes the lock and ends under a parent that never waits for it, as sleep does once
    // bash has become it: the child stays a zombie, which holds no descriptor.
    const parent = spawn(
      "bash",
      ["-c", '(exec 9>>"$1"; flock 9; exit 0) & exec sleep 30', "zombie", lock],
      { detached: true, stdio: "ignore" },
    );
    try {
      await pause(300);
      const zombies = readdirSync("/proc").filter((pid) => {
        if (!/^\d+$/u.test(pid) || !existsSync(`/proc/${pid}/stat`)) return false;
        const fields = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1]?.split(" ") ?? [];
        return fields[0] === "Z" && fields[1] === String(parent.pid);
      });
      expect(zombies).toHaveLength(1);
      writeFileSync(status, `running ${zombies[0]}\n`);
      expect(startHook(hook).status).toBe(0);
      expect(await until(() => ready(status))).toBe(true);
      expect(readFileSync(runs, "utf8")).toBe("ran\n");
    } finally {
      if (parent.pid !== undefined) process.kill(-parent.pid, "SIGKILL");
    }
  });
});

describe("the cloud session's start hook on other systems and for the session", () => {
  it("tells a running setup without procps on PATH", async () => {
    // An image without procps has no pgrep and no ps; the hook needs neither.
    await expectNoSecondSetup("sleep 30", { PATH: programs([]) });
  });

  it("starts no setup without setsid, says so, and the next start runs it", async () => {
    const { hook, status, runs } = hookRepository();
    const started = startHook(hook, { PATH: programs(["setsid"]) });
    expect(started.status).toBe(0);
    expect(started.stdout).toContain("Cloud setup was not started: setsid is missing.");
    await pause(500);
    expect(existsSync(status)).toBe(false);
    expect(existsSync(runs)).toBe(false);
    expect(startHook(hook).status).toBe(0);
    expect(await until(() => ready(status))).toBe(true);
    expect(readFileSync(runs, "utf8")).toBe("ran\n");
  });

  it("starts no setup without flock, says so, and leaves the status as it was", async () => {
    const { hook, status, runs } = hookRepository();
    writeFileSync(status, "failed\n");
    const started = startHook(hook, { PATH: programs(["flock"]) });
    expect(started.status).toBe(0);
    expect(started.stdout).toMatch(
      /Cloud setup was not started: flock could not take \S+ \(127\)\./u,
    );
    await pause(500);
    expect(existsSync(runs)).toBe(false);
    expect(readFileSync(status, "utf8")).toBe("failed\n");
  });

  it("runs no second setup when a second start comes before setsid has run", async () => {
    // A setsid that starts a second late: the setup's process holds the lock all the same.
    const { parent, hook, status, runs } = hookRepository();
    const slow = join(parent, "slow-bin");
    mkdirSync(slow);
    const setsid = spawnSync("bash", ["-c", "command -v setsid"], {
      encoding: "utf8",
    }).stdout.trim();
    writeFileSync(join(slow, "setsid"), `#!/bin/sh\nsleep 1\nexec "${setsid}" "$@"\n`, {
      mode: 0o755,
    });
    const env = { PATH: `${slow}:${process.env.PATH}` };
    expect(startHook(hook, env).status).toBe(0);
    expect(startHook(hook, env).status).toBe(0);
    expect(await until(() => ready(status))).toBe(true);
    expect(readFileSync(runs, "utf8")).toBe("ran\n");
  });

  it("gives the session's commands the toolchains and no Corepack variables", async () => {
    const { parent, hook, status } = hookRepository();
    const envFile = join(parent, "session-env");
    expect(startHook(hook, { CLAUDE_ENV_FILE: envFile }).status).toBe(0);
    const session = spawnSync(
      "bash",
      [
        "-c",
        'export COREPACK_INTEGRITY_KEYS=0 COREPACK_NPM_REGISTRY=https://registry.example; source "$1"; printf "%s %s %s" "${COREPACK_INTEGRITY_KEYS-unset}" "${COREPACK_NPM_REGISTRY-unset}" "$PATH"',
        "session",
        envFile,
      ],
      { encoding: "utf8" },
    );
    expect(session.stdout).toMatch(
      new RegExp(`^unset unset ${join(parent, "workingspace", "node", "bin")}:`, "u"),
    );
    expect(await until(() => ready(status))).toBe(true);
  });
});
