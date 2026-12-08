import { WASM_CATALOG } from "./wasm-modules.mjs";
import {
  checkMnemoCodeWasm,
  MNEMOCODE_WASM_SOURCE,
  mnemocodeWasmFiles,
} from "./sync-mnemocode-wasm.mjs";
import { MnemoCodeSskrSource } from "./sync-mnemocode-sskr.mjs";
import { MhfeIntegrationModules } from "./mhfe-integration.mjs";
import { isMainScript } from "./run-script.mjs";
import {
  MHFE_MANIFEST_SHA256,
  MHFE_SOURCE_MANIFEST,
  VendoredMhfePackage,
} from "./vendored-mhfe-package.mjs";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const defaultRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

// The MnemoCode pin is written by tooling/sync-mnemocode-wasm.mjs together with the vendored files.
const mnemocodeManifest = JSON.parse(
  readFileSync(resolve(defaultRoot, MNEMOCODE_WASM_SOURCE), "utf8"),
);
const mhfeManifest = new VendoredMhfePackage(defaultRoot).sourceIdentity();

export const GITHUB_SOURCES = [
  {
    id: "mnemocode-wasm",
    repository: mnemocodeManifest.repository,
    reference: `${mnemocodeManifest.version} page WebAssembly, ${mnemocodeManifest.tag ?? "commit"} ${mnemocodeManifest.commit.slice(0, 12)}`,
    commit: mnemocodeManifest.commit,
    ...(mnemocodeManifest.unreleased === undefined
      ? {}
      : { unreleased: mnemocodeManifest.unreleased }),
  },
  {
    id: "dash-orchard",
    repository: "dashpay/orchard",
    reference: "dashified-0.14.1",
    commit: "38ac9c19a2df7bf3eeadc22ab23053e8fd538828",
  },
  {
    id: "dash-zcash-note-encryption",
    repository: "dashpay/zcash_note_encryption",
    reference: "9f7e93d",
    commit: "9f7e93d42cef839d02b9d75918117941d453f8cb",
  },
  {
    id: "rust-codex32-0.1.0",
    repository: "apoelstra/rust-codex32",
    reference: "crates.io 0.1.0 VCS revision",
    commit: "305a5b3c1adaae7c3c35492d33946954213f16c7",
  },
  {
    id: "slip39-reference",
    repository: "trezor/python-shamir-mnemonic",
    reference: "source revision used by the local port and official vectors",
    commit: "4c63da0a50696e58b48f300737c4b540928d134c",
  },
  {
    id: "seedsigner-seedqr",
    repository: "SeedSigner/seedsigner",
    reference: "SeedQR documentation revision",
    commit: "995ce5c65df4bd333f61cd3dd992b39a49138a1d",
  },
  {
    id: "mhfe-browser-package",
    repository: mhfeManifest.repository,
    reference: `${mhfeManifest.version} browser package, ${mhfeManifest.reference}`,
    commit: mhfeManifest.commit,
    // A release's tag must name the commit recorded with it (checkGithubSource).
    ...(mhfeManifest.tag === undefined ? {} : { tag: mhfeManifest.tag }),
    ...(mhfeManifest.unreleased === undefined ? {} : { unreleased: mhfeManifest.unreleased }),
  },
  {
    id: "sskr-0.12.0",
    repository: "BlockchainCommons/bc-sskr-rust",
    reference: "crates.io 0.12.0 VCS revision",
    commit: "177cd9305c152b6cc1b9768651e65e7d563b4e8e",
  },
  {
    id: "bc-envelope-0.43.0",
    repository: "BlockchainCommons/bc-envelope-rust",
    reference: "crates.io 0.43.0 VCS revision",
    commit: "bae6880035bcd14c0d149d4eb42082b0069edb83",
  },
  {
    id: "bc-components-0.31.1",
    repository: "BlockchainCommons/bc-components-rust",
    reference: "crates.io 0.31.1 VCS revision",
    commit: "d843f5d8f66330eaa4471662d57f5c1bebfd0c7c",
  },
  {
    id: "zcash-orchard-0.16.0",
    repository: "zcash/orchard",
    reference: "crates.io 0.16.0 VCS revision",
    commit: "8190e4d9b7e9c0140964e88b71f95276d2b50470",
  },
  {
    id: "zcash-zip32-0.3.0",
    repository: "zcash/zip32",
    reference: "crates.io 0.3.0 VCS revision",
    commit: "83f2b2726bb81eede83c9bbfd9875225b6c23bff",
  },
];

/** The same MHFE integration modules that composition gates own. */
function mhfePanelFiles(root) {
  return MhfeIntegrationModules.files(root);
}

/**
 * The Deriver's and the Scanner's own files that bind MnemoCode, found by their names as the MHFE
 * panel's are, so that a new one is never left out of the record (AUD-023-BLD006).
 */
function mnemocodeIntegrationFiles(root) {
  const groups = [
    {
      directory: "apps/key-derivation/src/ui",
      belongs: (name) => name.startsWith("recovery-mnemocode"),
    },
    {
      directory: "apps/key-derivation/tests",
      belongs: (name) => name.startsWith("recovery-mnemocode"),
    },
    {
      directory: "apps/key-derivation/src/workers",
      belongs: (name) => name.startsWith("mnemocode-"),
    },
    {
      directory: "packages/recovery-backup/src",
      belongs: (name) => name.startsWith("mnemocode") || name.startsWith("self-test-mnemocode"),
    },
    {
      directory: "packages/recovery-backup/tests",
      belongs: (name) => name.startsWith("mnemocode"),
    },
    {
      directory: "apps/discovery-scanner/src",
      belongs: (name) => name.startsWith("candidate-list"),
    },
    {
      directory: "apps/discovery-scanner/tests",
      belongs: (name) => name.startsWith("candidate-list"),
    },
  ];
  return groups.flatMap(({ directory, belongs }) =>
    readdirSync(resolve(root, directory))
      .filter((name) => /\.(?:ts|mjs)$/u.test(name) && belongs(name))
      .sort()
      .map((name) => `${directory}/${name}`),
  );
}

/** Binds the vendored MHFE files to the package's manifest, and the manifest to its pin. */
export function verifyMhfePackage(root, pinnedManifestSha256 = MHFE_MANIFEST_SHA256) {
  new VendoredMhfePackage(root).verify(pinnedManifestSha256);
}

export const LOCAL_IMPLEMENTATIONS = [
  {
    id: "seedqr-codec",
    upstream: "seedsigner-seedqr",
    files: [
      "packages/recovery-backup/src/seedqr.ts",
      "packages/recovery-backup/tests/seedqr.test.ts",
    ],
  },
  {
    id: "mnemocode-wasm-binding",
    upstream: "mnemocode-wasm",
    files: [...mnemocodeWasmFiles(defaultRoot), ...mnemocodeIntegrationFiles(defaultRoot)],
  },
  {
    id: "mhfe-browser-module",
    upstream: "mhfe-browser-package",
    files: [
      MHFE_SOURCE_MANIFEST,
      ...new VendoredMhfePackage(defaultRoot).files(),
      ...mhfePanelFiles(defaultRoot),
    ],
  },
  {
    id: "slip39-codec",
    upstream: "slip39-reference",
    files: [
      "packages/recovery-backup/src/slip39.ts",
      "packages/recovery-backup/src/slip39-wordlist.ts",
      "packages/recovery-backup/tests/slip39-official-vectors.json",
      "packages/recovery-backup/tests/slip39.test.ts",
    ],
  },
  {
    id: "codex32-codec",
    upstream: "rust-codex32-0.1.0",
    files: [
      "packages/recovery-codex32-wasm/rust/src/lib.rs",
      "packages/recovery-backup/src/codex32.ts",
      "packages/recovery-backup/tests/codex32.test.ts",
      "packages/recovery-backup/tests/fixtures/bip93-vectors.json",
    ],
  },
  {
    id: "sskr-codec",
    upstream: "sskr-0.12.0",
    files: [
      "packages/recovery-sskr-wasm/rust/src/lib.rs",
      "packages/recovery-backup/src/sskr.ts",
      "packages/recovery-backup/src/sskr-codec.ts",
      "packages/recovery-backup/src/self-test-sskr.ts",
    ],
  },
  {
    id: "gordian-seed-envelope",
    upstream: "bc-envelope-0.43.0",
    files: [
      "packages/recovery-envelope-wasm/rust/src/lib.rs",
      "packages/recovery-backup/src/gordian-envelope.ts",
      "packages/recovery-backup/src/self-test-gordian-envelope.ts",
    ],
  },
  {
    id: "zcash-orchard-keys",
    upstream: "zcash-orchard-0.16.0",
    files: [
      "packages/zcash-orchard-wasm/rust/src/lib.rs",
      "packages/zcash-orchard-wasm/rust/src/account.rs",
      "packages/zcash-orchard-wasm/rust/src/error.rs",
      "packages/zcash-orchard-wasm/rust/src/receivers.rs",
      "packages/zcash-orchard-wasm/rust/tests/vectors.rs",
    ],
  },
  {
    id: "qr-render-and-decode",
    upstream: null,
    files: [
      "packages/shared-ui/src/payment-qr.ts",
      "packages/shared-ui/src/qr-image-import.ts",
      "packages/shared-ui/src/qr-image-import.test.ts",
    ],
  },
];

/** SHA-256 of the MHFE package manifest, generated/modules.json, which pins every other file. */

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function packageBlocks(lockfile) {
  const start = lockfile.indexOf("\npackages:\n");
  const end = lockfile.indexOf("\nsnapshots:\n", start);
  if (start < 0 || end < 0) throw new Error("pnpm-lock.yaml is missing packages or snapshots.");
  const section = lockfile.slice(start + "\npackages:\n".length, end);
  return [...section.matchAll(/^  (\S[^\n]*):\n([\s\S]*?)(?=^  \S[^\n]*:\n|\s*$)/gmu)];
}

export function verifyPnpmLock(lockfile) {
  const blocks = packageBlocks(lockfile);
  if (blocks.length === 0) throw new Error("pnpm-lock.yaml contains no external packages.");
  for (const [, name, body] of blocks) {
    if (!/resolution: \{integrity: sha512-[A-Za-z0-9+/]+={0,2}\}/u.test(body)) {
      throw new Error("pnpm dependency is missing a pinned SHA-512 integrity value: " + name);
    }
  }
  return blocks.length;
}

export function verifyCargoLock(lockfile, label) {
  const blocks = lockfile
    .split(/^\[\[package\]\]\s*$/mu)
    .slice(1)
    .map((body) => [undefined, body]);
  let external = 0;
  for (const [, body] of blocks) {
    const name = /^name = "([^"]+)"/mu.exec(body)?.[1] ?? "unknown";
    const source = /^source = "([^"]+)"/mu.exec(body)?.[1];
    if (source === undefined) continue;
    external += 1;
    if (source.startsWith("registry+")) {
      if (!/^checksum = "[a-f0-9]{64}"$/mu.test(body))
        throw new Error(label + " registry crate is missing its SHA-256 checksum: " + name);
    } else if (source.startsWith("git+")) {
      if (!/#[a-f0-9]{40}$/u.test(source))
        throw new Error(label + " git crate is not pinned to a full commit: " + name);
    } else {
      throw new Error(label + " uses an unsupported external Cargo source: " + source);
    }
  }
  if (external === 0) throw new Error(label + " contains no external Cargo packages.");
  return external;
}

/**
 * The commit GitHub resolves `ref` of `source`'s repository to, a commit or a tag; undefined with
 * the reason when GitHub does not answer.
 */
async function resolvedCommit(source, ref, fetchImpl, timeoutMs) {
  const url = "https://api.github.com/repos/" + source.repository + "/commits/" + ref;
  const response = await fetchImpl(url, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "ckd-provenance-check" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) return { detail: "GitHub returned HTTP " + response.status };
  return { sha: (await response.json()).sha };
}

async function checkGithubSource(source, fetchImpl, timeoutMs) {
  try {
    // The commit itself, then the release tag recorded with it, which must name the same commit.
    const refs = [source.commit, ...(source.tag === undefined ? [] : [source.tag])];
    for (const ref of refs) {
      const resolved = await resolvedCommit(source, ref, fetchImpl, timeoutMs);
      if (resolved.sha === undefined)
        return { ...source, status: "unavailable", detail: resolved.detail };
      if (resolved.sha !== source.commit) {
        throw new Error(
          "GitHub provenance mismatch for " +
            source.id +
            (ref === source.commit ? "" : " at " + ref) +
            ": expected " +
            source.commit +
            ", received " +
            String(resolved.sha),
        );
      }
    }
    return {
      ...source,
      status: "verified",
      detail:
        source.tag === undefined
          ? "Exact commit is available from GitHub."
          : "Exact commit is available from GitHub, and its release tag names it.",
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("GitHub provenance mismatch"))
      throw error;
    return {
      ...source,
      status: "unavailable",
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * An upstream marked `unreleased` is vendored from a build that is not published yet, so that the
 * tools can be checked with it before its release. Local builds go on with a warning; CI and the
 * reproducible container (both set CI=true) refuse, so that no release carries an upstream that
 * cannot be checked.
 */
export function assertReleasedUpstreams(
  logger,
  sources = GITHUB_SOURCES,
  ci = process.env.CI === "true",
) {
  const unreleased = sources.filter((source) => source.unreleased !== undefined);
  for (const source of unreleased)
    logger.warn(
      `WARNING: ${source.id} is ${source.unreleased}. Vendor its published release before any release of these tools.`,
    );
  if (unreleased.length > 0 && ci)
    throw new Error(
      `Unreleased upstream sources cannot be built in CI: ${unreleased.map((source) => source.id).join(", ")}.`,
    );
}

export async function verifyDependencyProvenance({
  root = defaultRoot,
  fetchImpl = fetch,
  timeoutMs = 5000,
  writeReport = true,
  verifyFixedSources = true,
  logger = console,
} = {}) {
  if (verifyFixedSources) {
    checkMnemoCodeWasm(root);
    new MnemoCodeSskrSource(root).verify();
    verifyMhfePackage(root);
  }
  const pnpmPackages = verifyPnpmLock(readFileSync(resolve(root, "pnpm-lock.yaml"), "utf8"));
  const cargoLockPaths = WASM_CATALOG.nativeCrates().map(({ lockPath }) => lockPath);
  const cargoPackages = cargoLockPaths.reduce(
    (count, path) => count + verifyCargoLock(readFileSync(resolve(root, path), "utf8"), path),
    0,
  );
  const localSources = LOCAL_IMPLEMENTATIONS.map((entry) => ({
    ...entry,
    files: entry.files.map((path) => ({ path, sha256: sha256(readFileSync(resolve(root, path))) })),
  }));
  const github = await Promise.all(
    GITHUB_SOURCES.map((source) => checkGithubSource(source, fetchImpl, timeoutMs)),
  );
  for (const result of github) {
    if (result.status === "unavailable") {
      logger.warn(
        "WARNING: upstream commit availability verification was unavailable for " +
          result.id +
          " (" +
          result.commit +
          "): " +
          result.detail +
          ". Package-manager integrity pins remain mandatory, and local source hashes are recorded in the verification evidence.",
      );
    }
  }
  assertReleasedUpstreams(logger);
  const report = {
    schemaVersion: 1,
    lockedDependencies: {
      pnpmPackages,
      cargoPackages,
      policy:
        "Every pnpm archive has a SHA-512 integrity pin; every crates.io archive has a SHA-256 checksum; every Cargo git source has a full commit pin.",
    },
    github,
    localSources,
  };
  if (writeReport) {
    const target = resolve(root, "dist/dependency-provenance.json");
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, JSON.stringify(report, null, 2) + "\n");
  }
  logger.log(
    "Validated package-manager integrity pins for " +
      pnpmPackages +
      " pnpm packages and " +
      cargoPackages +
      " Cargo packages; GitHub exact commits verified " +
      github.filter((item) => item.status === "verified").length +
      "/" +
      github.length +
      ".",
  );
  return report;
}

if (isMainScript(import.meta.url)) {
  await verifyDependencyProvenance();
}
