import { spawnSync } from "node:child_process";
import { resolveRustToolchain } from "./rust-toolchain.mjs";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { assertUnlinkedFolders, replaceFile } from "./replace-file.mjs";
import { basename, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { admitBuildArguments } from "./build-arguments.mjs";
import { parseBuildProfile } from "./build-profiles.mjs";
import { sidecarPath, sidecarRecords } from "./page-sidecar.mjs";
import {
  assertLauncherFileEmbedsPage,
  CONTAINER_PLATFORMS,
  findLaunchers,
  hostPlatform,
  LAUNCHER_PLATFORMS,
  launcherName,
  removeLegacyLaunchers,
} from "./key-derivation-launchers.mjs";

// Builds the executable Key Derivation Tool for a profile's deriver page, which must already be
// built. Usage:
//   node tooling/build-key-derivation-launchers.mjs [--profile multi-chain] [--platforms <list>]
// <list> is "host" (the default: this computer), "container" (what Dockerfile.launchers builds)
// or platform names separated by commas, such as linux-x86_64,windows-x86_64.

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const dist = resolve(root, "dist");
const crate = resolve(root, "apps/key-derivation/launcher");
// Every option is known and given once: a typo fails before any work instead of choosing a
// narrower check (AUD-036-BLD002).
admitBuildArguments(process.argv.slice(2), { values: ["--profile", "--platforms"] });
const profile = parseBuildProfile();

function requestedPlatforms() {
  const index = process.argv.indexOf("--platforms");
  const inline = process.argv.find((argument) => argument.startsWith("--platforms="));
  const value =
    inline?.slice("--platforms=".length) ?? (index >= 0 ? process.argv[index + 1] : "host");
  if (value === "host") return [hostPlatform()];
  if (value === "container") return [...CONTAINER_PLATFORMS];
  const platforms = (value ?? "").split(",").filter((platform) => platform !== "");
  for (const platform of platforms) {
    if (!Object.hasOwn(LAUNCHER_PLATFORMS, platform)) {
      throw new Error(
        `Unknown platform "${platform}". Expected: ${Object.keys(LAUNCHER_PLATFORMS).join(", ")}.`,
      );
    }
  }
  if (platforms.length === 0) throw new Error("--platforms needs at least one platform.");
  return platforms;
}

/** The page's SHA-256, after checking it against the sidecar the HTML build wrote. */
function verifiedPageDigest(page) {
  if (!existsSync(page) || !existsSync(sidecarPath(page))) {
    throw new Error(
      `${relative(root, page)} or its .sha256 file is missing. Build the HTML first.`,
    );
  }
  const digest = createHash("sha256").update(readFileSync(page)).digest("hex");
  if (!sidecarRecords(page, digest, basename(page))) {
    throw new Error(`The .sha256 file next to ${relative(root, page)} does not match the page.`);
  }
  return digest;
}

const { page } = findLaunchers(dist, profile);
const digest = verifiedPageDigest(page);
removeLegacyLaunchers(page);
const { cargo, environment } = resolveRustToolchain(root);
for (const platform of requestedPlatforms()) {
  const { target, extension } = LAUNCHER_PLATFORMS[platform];
  const result = spawnSync(
    cargo,
    [
      "build",
      "--release",
      "--locked",
      "--offline",
      "--manifest-path",
      resolve(crate, "Cargo.toml"),
      "--target",
      target,
    ],
    {
      cwd: root,
      env: { ...environment, DERIVER_PAGE: page, DERIVER_PAGE_SHA256: digest },
      stdio: "inherit",
    },
  );
  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  const output = resolve(crate, "target", target, "release", `key-derivation-launcher${extension}`);
  const destination = resolve(page, "..", launcherName(basename(page), platform));
  // Written as a new executable file that takes the name, never through a link (AUD-036-BLD001).
  assertUnlinkedFolders(root, destination);
  replaceFile(destination, readFileSync(output), 0o755);
  assertLauncherFileEmbedsPage(destination, page);
  const launcherDigest = createHash("sha256").update(readFileSync(destination)).digest("hex");
  console.log(`Built ${relative(root, destination)}`);
  console.log(`SHA-256 ${launcherDigest}`);
}
