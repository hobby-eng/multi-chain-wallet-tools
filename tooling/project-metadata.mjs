import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { englishList } from "../packages/crypto-core/src/listing.ts";

const VERSION_PATTERN = /^\d+\.\d+\.\d+$/u;

function versionOf(manifest, label) {
  const version = String(manifest.version ?? "");
  if (!VERSION_PATTERN.test(version)) throw new Error(`${label} version must use x.y.z.`);
  return version;
}

/** Application release metadata: every package of the project carries the release's version. */
export class ProjectMetadata {
  #release;

  constructor(root) {
    this.#release = readReleaseMetadata(root);
  }

  get release() {
    return this.#release;
  }
}

/** The GitHub repository of this project's sources and documents, for every edition. */
export const SOURCE_REPOSITORY_URL = "https://github.com/hobby-eng/multi-chain-wallet-tools";

/**
 * The address of `path`, from the repository root, at the tag that releases `version`: the release
 * version includes the candidate suffix, if any. Both editions use the same source tag.
 */
export function releaseSourceUrl(version, path) {
  return `${SOURCE_REPOSITORY_URL}/blob/v${version}/${path}`;
}

export const PRODUCT_FACTS = Object.freeze({
  // In the order of the coin lists: Bitcoin first, then alphabetical (coin-order.ts).
  multiChainCoins: Object.freeze(["Bitcoin", "Dash", "Ethereum"]),
  multiChainCoinIds: Object.freeze(["bitcoin", "dash", "ethereum"]),
  dashCommunityCapabilities: Object.freeze([
    "Dash Core",
    "Dash Platform payments",
    "Dash Platform Identity",
    "Dash Purpose48 P2SH multisig cosigner",
    "Dash Orchard",
  ]),
  tools: Object.freeze([
    "Wallet Key Derivation Tool",
    "Wallet Activity Viewer",
    "Wallet Discovery Scanner",
    "PSBT & Multisig Inspector",
  ]),
});

export function formatEnglishList(values) {
  return englishList(values, "and");
}

// pnpm's npm package and the packages of its program are pinned by the SHA-512 of their tarballs,
// in hex.
const SHA512_HEX = "[0-9a-f]{128}";
/** The platform of the canonical container (linux/amd64), as pnpm names its program packages. */
export const CONTAINER_PNPM_PLATFORM = "linux-x64";

/**
 * The pnpm that package.json pins: its exact version and the SHA-512 (hex) of its npm package
 * (`packageManager`, pnpm@<x.y.z>+sha512.<hex>), which Corepack checks before it runs pnpm, and the
 * SHA-512 (hex) of the npm package of its program for each platform (`pnpmExecutableSha512`,
 * keyed as pnpm names its `@pnpm/exe.<platform>` packages), of the same version. That package's
 * own code fetches the program on first use and checks it only against the npm registry's
 * signature; the canonical container checks it against this pin, so the container's platform must
 * have one. Refuses any other form. A pnpm update changes both pins.
 */
export function pinnedPnpm(manifest) {
  const pin = new RegExp(`^pnpm@(\\d+\\.\\d+\\.\\d+)\\+sha512\\.(${SHA512_HEX})$`, "u").exec(
    String(manifest.packageManager),
  );
  if (pin === null)
    throw new Error(
      "package.json packageManager must pin an exact pnpm version with the SHA-512 of its tarball: pnpm@<x.y.z>+sha512.<hex>.",
    );
  const executables = manifest.pnpmExecutableSha512;
  if (
    typeof executables !== "object" ||
    executables === null ||
    Array.isArray(executables) ||
    !Object.hasOwn(executables, CONTAINER_PNPM_PLATFORM) ||
    !Object.entries(executables).every(
      ([platform, sha512]) =>
        /^[a-z0-9]+-[a-z0-9-]+$/u.test(platform) &&
        new RegExp(`^${SHA512_HEX}$`, "u").test(String(sha512)),
    )
  )
    throw new Error(
      `package.json pnpmExecutableSha512 must pin the SHA-512 (hex) of the @pnpm/exe.<platform> tarball for the container's platform, ${CONTAINER_PNPM_PLATFORM}, and for any other platform it names.`,
    );
  return Object.freeze({
    version: pin[1],
    sha512: pin[2],
    executableSha512: Object.freeze({ ...executables }),
  });
}

/** Derive the exact documentation tag and the shared notes tag from committed build inputs. */
export function releaseTags(version, candidate) {
  if (!VERSION_PATTERN.test(version)) throw new Error("Release version must use x.y.z.");
  const notesTag = "v" + version;
  if (candidate === undefined) return { notesTag, tag: notesTag };
  if (!Number.isSafeInteger(candidate) || candidate < 0)
    throw new Error("package.json releaseCandidate must be a nonnegative safe integer.");
  return { notesTag, tag: notesTag + "-rc." + candidate };
}

export function readReleaseMetadata(root) {
  const manifest = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
  const version = versionOf(manifest, "package.json");
  const releaseDate = String(manifest.releaseDate ?? "");
  if (
    !/^\d{4}-\d{2}-\d{2}$/u.test(releaseDate) ||
    Number.isNaN(Date.parse(`${releaseDate}T00:00:00Z`))
  ) {
    throw new Error("package.json releaseDate must be a valid YYYY-MM-DD date.");
  }
  return Object.freeze({
    version,
    releaseDate,
    ...releaseTags(version, manifest.releaseCandidate),
  });
}
