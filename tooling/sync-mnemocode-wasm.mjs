// MnemoCode's WebAssembly files, one per page (MnemoCode ADR 0007), vendored unchanged into
// packages/recovery-mnemocode-wasm from the release archive mnemocode-<version>-wasm.tar, with the
// licence files of the same commit. source.json records the commit, the archive's SHA-256 and every
// vendored file's SHA-256; --check verifies the folder against it and each profile's modules.json.
//
//   node tooling/sync-mnemocode-wasm.mjs --archive <tar> --source <mnemocode checkout> [--ref <tag>] [--unreleased <phrase>]
//
// With --ref, the commit and the licence files come from that tag in the checkout's history, so
// the checkout's own working tree may hold other changes; without it, from a clean HEAD.
//   node tooling/sync-mnemocode-wasm.mjs --check
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isMainScript } from "./run-script.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const MNEMOCODE_WASM_DIRECTORY = "packages/recovery-mnemocode-wasm";
export const MNEMOCODE_WASM_SOURCE = `${MNEMOCODE_WASM_DIRECTORY}/source.json`;
export const MNEMOCODE_REPOSITORY = "hobby-eng/mnemocode";
/** The page profiles wallet-tools embeds; the Dash Community Scanner takes the multi-chain one. */
export const MNEMOCODE_PROFILES = Object.freeze([
  "multi-chain/key-derivation",
  "multi-chain/discovery-scanner",
  "dash-community/key-derivation",
]);
const PROFILE_FILES = Object.freeze(["mnemocode.d.ts", "mnemocode.js", "mnemocode.wasm"]);
/** What a profile folder holds and wallet-tools vendors: its manifest and its files. */
const PROFILE_MEMBERS = Object.freeze(["modules.json", ...PROFILE_FILES]);
const LEGAL_FILES = Object.freeze([
  "LICENSE-APACHE",
  "LICENSE-MIT",
  "NOTICE",
  "THIRD_PARTY_NOTICES.md",
]);
const SHA256 = /^[0-9a-f]{64}$/u;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function option(args, name) {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
}

/** The files of `directory`, relative, sorted; a link or another kind of entry is refused. */
function listFiles(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => {
      if (entry.isSymbolicLink() || (!entry.isFile() && !entry.isDirectory()))
        throw new Error(`MnemoCode WASM: ${entry.name} is not a regular file.`);
      return entry.isFile();
    })
    .map((entry) =>
      relative(directory, resolve(entry.parentPath, entry.name)).replaceAll("\\", "/"),
    )
    .sort();
}

/** Checks a profile folder against its modules.json: profile, files and their SHA-256. */
function checkProfile(folder, profile) {
  const manifest = JSON.parse(readFileSync(resolve(folder, "modules.json"), "utf8"));
  if (manifest.profile !== profile)
    throw new Error(`MnemoCode WASM: ${profile}/modules.json names ${manifest.profile}.`);
  if (!/^\d+\.\d+\.\d+$/u.test(manifest.version) || !/^[0-9a-f]{16}$/u.test(manifest.buildId))
    throw new Error(`MnemoCode WASM: ${profile}/modules.json has no version or build ID.`);
  const listed = Object.keys(manifest.files ?? {}).sort();
  if (JSON.stringify(listed) !== JSON.stringify([...PROFILE_FILES]))
    throw new Error(
      `MnemoCode WASM: ${profile} does not hold exactly ${PROFILE_FILES.join(", ")}.`,
    );
  for (const name of PROFILE_FILES) {
    const actual = sha256(readFileSync(resolve(folder, name)));
    if (actual !== manifest.files[name])
      throw new Error(`MnemoCode WASM: ${profile}/${name} does not match its modules.json.`);
  }
  return manifest;
}

/**
 * The member names of `archive` to extract: each profile's PROFILE_MEMBERS, as the archive spells
 * them. Refuses an archive whose profile folders hold any other entry, or that lacks one of them;
 * entries outside the profile folders are left in the archive.
 */
function profileMembers(archive) {
  const members = new Map();
  for (const member of execFileSync("tar", ["--list", "--file", archive], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean)) {
    const path = member.replace(/^\.\//u, "").replace(/\/$/u, "");
    const profile = MNEMOCODE_PROFILES.find((name) => path.startsWith(`wasm/${name}/`));
    if (profile === undefined) continue;
    if (!PROFILE_MEMBERS.includes(path.slice(`wasm/${profile}/`.length)) || members.has(path))
      throw new Error(`MnemoCode WASM: the archive holds ${path}, which ${profile} does not list.`);
    members.set(path, member);
  }
  for (const profile of MNEMOCODE_PROFILES)
    for (const name of PROFILE_MEMBERS)
      if (!members.has(`wasm/${profile}/${name}`))
        throw new Error(`MnemoCode WASM: the archive lacks wasm/${profile}/${name}.`);
  return [...members.values()];
}

/**
 * Extracts from `archive` into the empty folder `staging` exactly each profile's manifest and
 * files, and checks them: each a regular file with one link, as its modules.json lists it, and
 * every profile of one version, which it returns. Links and other entries are refused.
 */
export function extractMnemoCodeProfiles(archive, staging) {
  execFileSync("tar", [
    "--extract",
    "--file",
    archive,
    "--directory",
    staging,
    "--",
    ...profileMembers(archive),
  ]);
  let version;
  for (const profile of MNEMOCODE_PROFILES) {
    const folder = resolve(staging, "wasm", profile);
    for (const name of PROFILE_MEMBERS) {
      const entry = lstatSync(resolve(folder, name));
      if (!entry.isFile() || entry.nlink !== 1)
        throw new Error(`MnemoCode WASM: ${profile}/${name} is not a regular file.`);
    }
    const manifest = checkProfile(folder, profile);
    if (version !== undefined && manifest.version !== version)
      throw new Error("MnemoCode WASM: the profiles are of different versions.");
    version = manifest.version;
  }
  return version;
}

/** Copies the profiles out of `archive` and the licence files of `source`, then writes source.json. */
export function syncMnemoCodeWasm({ archive, source, ref, unreleased, root = ROOT }) {
  const git = (...args) => execFileSync("git", ["-C", source, ...args], { encoding: "utf8" });
  const commit = git("rev-parse", "--verify", `${ref ?? "HEAD"}^{commit}`).trim();
  if (ref === undefined && git("status", "--porcelain") !== "")
    throw new Error("MnemoCode WASM: the source checkout has uncommitted changes.");
  const tag = git("tag", "--points-at", commit)
    .split("\n")
    .find((name) => /^v\d+\.\d+\.\d+$/u.test(name));
  if (tag === undefined && unreleased === undefined)
    throw new Error("MnemoCode WASM: the commit has no release tag; say why with --unreleased.");
  const staging = mkdtempSync(resolve(root, "../tmp/mnemocode-wasm-"));
  try {
    const version = extractMnemoCodeProfiles(resolve(archive), staging);
    const target = resolve(root, MNEMOCODE_WASM_DIRECTORY, "generated");
    rmSync(target, { recursive: true, force: true });
    // Exactly the checked files, read and written as bytes: nothing else of the archive is copied.
    for (const profile of MNEMOCODE_PROFILES) {
      mkdirSync(resolve(target, profile), { recursive: true });
      for (const name of PROFILE_MEMBERS)
        writeFileSync(
          resolve(target, profile, name),
          readFileSync(resolve(staging, "wasm", profile, name)),
        );
    }
    if (tag !== undefined && tag !== `v${version}`)
      throw new Error(`MnemoCode WASM: tag ${tag} is not version ${version}.`);
    // The licence files of the commit itself, not of whatever the working tree holds.
    for (const name of LEGAL_FILES)
      writeFileSync(
        resolve(root, MNEMOCODE_WASM_DIRECTORY, name),
        execFileSync("git", ["-C", source, "show", `${commit}:${name}`]),
      );
    const files = Object.fromEntries(
      [...LEGAL_FILES, ...listFiles(target).map((path) => `generated/${path}`)].map((path) => [
        path,
        sha256(readFileSync(resolve(root, MNEMOCODE_WASM_DIRECTORY, path))),
      ]),
    );
    const record = {
      schemaVersion: 1,
      repository: MNEMOCODE_REPOSITORY,
      commit,
      version,
      ...(tag === undefined ? { unreleased } : { tag }),
      archive: { name: archive.split("/").at(-1), sha256: sha256(readFileSync(archive)) },
      files,
    };
    writeFileSync(resolve(root, MNEMOCODE_WASM_SOURCE), `${JSON.stringify(record, null, 2)}\n`);
    return record;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/** The vendored files, source.json first, from the repository root. */
export function mnemocodeWasmFiles(root = ROOT) {
  const record = JSON.parse(readFileSync(resolve(root, MNEMOCODE_WASM_SOURCE), "utf8"));
  return [
    MNEMOCODE_WASM_SOURCE,
    ...Object.keys(record.files)
      .sort()
      .map((path) => `${MNEMOCODE_WASM_DIRECTORY}/${path}`),
  ];
}

/** Verifies the vendored folder against source.json and each profile's modules.json. */
export function checkMnemoCodeWasm(root = ROOT) {
  const record = JSON.parse(readFileSync(resolve(root, MNEMOCODE_WASM_SOURCE), "utf8"));
  if (
    record.repository !== MNEMOCODE_REPOSITORY ||
    !/^[0-9a-f]{40}$/u.test(record.commit ?? "") ||
    !SHA256.test(record.archive?.sha256 ?? "") ||
    (record.tag === undefined) === (record.unreleased === undefined)
  )
    throw new Error("MnemoCode WASM: source.json is incomplete.");
  const folder = resolve(root, MNEMOCODE_WASM_DIRECTORY);
  const present = listFiles(folder).filter(
    (path) => path !== "source.json" && path !== "README.md",
  );
  if (JSON.stringify(present) !== JSON.stringify(Object.keys(record.files).sort()))
    throw new Error("MnemoCode WASM: the folder does not hold exactly the files of source.json.");
  for (const [path, hash] of Object.entries(record.files)) {
    if (
      lstatSync(resolve(folder, path)).isSymbolicLink() ||
      sha256(readFileSync(resolve(folder, path))) !== hash
    )
      throw new Error(`MnemoCode WASM: ${path} does not match source.json.`);
  }
  for (const profile of MNEMOCODE_PROFILES) {
    const manifest = checkProfile(resolve(folder, "generated", profile), profile);
    if (manifest.version !== record.version)
      throw new Error(`MnemoCode WASM: ${profile} is not version ${record.version}.`);
  }
  return record;
}

if (isMainScript(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes("--check")) {
    const record = checkMnemoCodeWasm();
    console.log(`MnemoCode WASM ${record.version} (${record.commit.slice(0, 12)}) verified.`);
  } else {
    const archive = option(args, "--archive");
    const source = option(args, "--source");
    if (archive === undefined || source === undefined)
      throw new Error(
        "Usage: --archive <mnemocode-<version>-wasm.tar> --source <checkout> [--ref <tag>] [--unreleased <phrase>]",
      );
    const record = syncMnemoCodeWasm({
      archive,
      source,
      ref: option(args, "--ref"),
      unreleased: option(args, "--unreleased"),
    });
    console.log(`Vendored MnemoCode WASM ${record.version} from ${record.commit.slice(0, 12)}.`);
  }
}
