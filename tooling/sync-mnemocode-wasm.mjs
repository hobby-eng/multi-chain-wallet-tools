// MnemoCode's WebAssembly files, one per page (MnemoCode ADR 0007), vendored unchanged into
// packages/recovery-mnemocode-wasm from the release archive mnemocode-<version>-wasm.tar, with the
// licence files of the same commit. source.json records the commit, the release (its tag, its page
// and the key that signs its SHA256SUMS) or why there is none, the archive's SHA-256, the SHA-256 of
// the SHA256SUMS that lists it and every vendored file's SHA-256; --check verifies the folder
// against it and each profile's modules.json.
//
//   node tooling/sync-mnemocode-wasm.mjs --archive <tar> --sums <SHA256SUMS> --source <git repository> --ref <tag or commit> (--signing-key <fingerprint> | --unreleased <phrase>)
//
// The licence files are read from the Git repository at that commit (git ls-tree, git cat-file),
// never from a working tree, so the repository may be a checkout with other changes or a bare one.
//   node tooling/sync-mnemocode-wasm.mjs --check
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assertUnlinkedFolders, replaceFiles } from "./replace-file.mjs";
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
/** An OpenPGP key's fingerprint, as `gpg --fingerprint` gives it without spaces. */
const KEY_FINGERPRINT = /^[0-9A-F]{40}$/u;

/** The page of a release of MnemoCode on GitHub. */
const releasePage = (tag) => `https://github.com/${MNEMOCODE_REPOSITORY}/releases/tag/${tag}`;

/**
 * Whether a record says where its files come from, as one of two kinds, as MHFE's record does: a
 * published release names its tag, its release page and the key that signs its SHA256SUMS; a build
 * that is not published says in words what it is, and claims no release.
 */
function originFits(record) {
  if (record.tag === undefined)
    return (
      typeof record.unreleased === "string" &&
      record.unreleased.trim() !== "" &&
      record.release === undefined &&
      record.archive?.signingKey === undefined
    );
  return (
    record.unreleased === undefined &&
    record.tag === `v${record.version}` &&
    record.release === releasePage(record.tag) &&
    KEY_FINGERPRINT.test(record.archive?.signingKey ?? "")
  );
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** The value of `name` in `args`; refused where the option is given without one. */
function option(args, name) {
  const at = args.indexOf(name);
  if (at === -1) return undefined;
  const value = args[at + 1];
  if (value === undefined || value.startsWith("--"))
    throw new Error(`MnemoCode WASM: ${name} needs a value.`);
  return value;
}

/** Git at the commit `ref` names in the repository `source`; nothing of a working tree is read. */
class GitCommit {
  /** The full commit ID. */
  commit;
  #source;

  constructor(source, ref) {
    this.#source = source;
    this.commit = this.#git("rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`)
      .toString("utf8")
      .trim();
  }

  #git(...args) {
    return execFileSync("git", ["-C", this.#source, ...args]);
  }

  /** The release tag (vX.Y.Z) that points at the commit, if one does. */
  releaseTag() {
    return this.#git("tag", "--points-at", this.commit)
      .toString("utf8")
      .split("\n")
      .find((name) => /^v\d+\.\d+\.\d+$/u.test(name));
  }

  /** The bytes of the regular file `path` of the commit; a link, a folder or no entry is refused. */
  file(path) {
    const entry = this.#git("ls-tree", "-z", "--full-tree", this.commit, "--", path)
      .toString("utf8")
      .split("\0")
      .filter(Boolean);
    const [, mode, type, object] = /^(\d{6}) (\w+) ([0-9a-f]{40,64})\t/u.exec(entry[0] ?? "") ?? [];
    if (entry.length !== 1 || type !== "blob" || (mode !== "100644" && mode !== "100755"))
      throw new Error(`MnemoCode WASM: ${path} is no regular file of ${this.commit.slice(0, 12)}.`);
    return this.#git("cat-file", "blob", object);
  }
}

/**
 * Refuses `archive` unless the SHA256SUMS file `sums` lists its SHA-256 under its name, and gives
 * the SHA-256 of both: the archive is then tied to the release's signed list of sums.
 */
export function archiveInSums(archive, sums) {
  const name = archive.split("/").at(-1);
  const archiveHash = sha256(readFileSync(archive));
  const sumsBytes = readFileSync(sums);
  const listed = sumsBytes
    .toString("utf8")
    .split("\n")
    .map((line) => /^([0-9a-f]{64}) [ *](.+)$/u.exec(line.trimEnd()))
    .filter((match) => match !== null && match[2] === name);
  if (listed.length !== 1 || listed[0][1] !== archiveHash)
    throw new Error(`MnemoCode WASM: ${sums} does not list ${name} with its SHA-256.`);
  return { archive: archiveHash, sums: sha256(sumsBytes) };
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

/**
 * Copies the profiles out of `archive`, which `sums` must list, and the licence files of the
 * commit `ref` of the Git repository `source`, then writes source.json. A release tag of the
 * archive's version needs `signingKey`, the fingerprint of the key whose signature of `sums` was
 * checked; a commit without one is refused unless `unreleased` says what it is.
 */
export function syncMnemoCodeWasm({
  archive,
  sums,
  source,
  ref,
  signingKey,
  unreleased,
  root = ROOT,
}) {
  if ([archive, sums, source, ref].includes(undefined))
    throw new Error("MnemoCode WASM: an archive, its sums, a repository and a commit are needed.");
  const hashes = archiveInSums(archive, sums);
  const commit = new GitCommit(source, ref);
  const tag = commit.releaseTag();
  if (tag === undefined && unreleased === undefined)
    throw new Error("MnemoCode WASM: the commit has no release tag; say why with --unreleased.");
  if (tag !== undefined && !KEY_FINGERPRINT.test(signingKey ?? ""))
    throw new Error(
      "MnemoCode WASM: a release needs --signing-key, the fingerprint of the key that signs its SHA256SUMS.",
    );
  if (tag === undefined && signingKey !== undefined)
    throw new Error("MnemoCode WASM: a build that is not released has no signing key.");
  const staging = mkdtempSync(resolve(root, "../tmp/mnemocode-wasm-"));
  try {
    const version = extractMnemoCodeProfiles(resolve(archive), staging);
    if (tag !== undefined && tag !== `v${version}`)
      throw new Error(`MnemoCode WASM: tag ${tag} is not version ${version}.`);
    // Every file is read before the folder is touched, so that a refusal leaves it as it was.
    const legal = LEGAL_FILES.map((name) => [name, commit.file(name)]);
    const directory = resolve(root, MNEMOCODE_WASM_DIRECTORY);
    const target = resolve(directory, "generated");
    // The vendored folder lies behind no linked folder (AUD-036-BLD001).
    assertUnlinkedFolders(root, target);
    // The new generated folder is made whole beside the old one, which it replaces only with the
    // legal files and source.json, or not at all (AUD-037-BLD003).
    const next = `${target}.next`;
    rmSync(next, { recursive: true, force: true });
    // Exactly the checked files, read and written as bytes: nothing else of the archive is copied.
    for (const profile of MNEMOCODE_PROFILES) {
      mkdirSync(resolve(next, profile), { recursive: true });
      for (const name of PROFILE_MEMBERS)
        writeFileSync(
          resolve(next, profile, name),
          readFileSync(resolve(staging, "wasm", profile, name)),
          { flag: "wx" },
        );
    }
    const files = Object.fromEntries([
      ...legal.map(([name, bytes]) => [name, sha256(bytes)]),
      ...listFiles(next).map((path) => [
        `generated/${path}`,
        sha256(readFileSync(resolve(next, path))),
      ]),
    ]);
    const record = {
      schemaVersion: 1,
      repository: MNEMOCODE_REPOSITORY,
      commit: commit.commit,
      version,
      ...(tag === undefined ? { unreleased } : { tag, release: releasePage(tag) }),
      archive: {
        name: archive.split("/").at(-1),
        sha256: hashes.archive,
        ...(tag === undefined ? {} : { signingKey }),
      },
      sums: { sha256: hashes.sums },
      files,
    };
    installTogether(target, next, [
      ...legal.map(([name, bytes]) => ({ path: resolve(directory, name), data: bytes })),
      {
        path: resolve(root, MNEMOCODE_WASM_SOURCE),
        data: `${JSON.stringify(record, null, 2)}\n`,
      },
    ]);
    return record;
  } finally {
    rmSync(staging, { recursive: true, force: true });
    rmSync(`${resolve(root, MNEMOCODE_WASM_DIRECTORY, "generated")}.next`, {
      recursive: true,
      force: true,
    });
  }
}

/**
 * Puts the complete folder `next` in the place of `target` and writes `entries` with it: the
 * previous folder waits under `<target>.previous` until every file is written, and comes back if
 * one is not, so that a failure the process survives leaves the vendored folder and the record
 * that names its files as they were (AUD-037-BLD003). A process killed meanwhile leaves
 * `<target>.previous`, and no next run guesses which side was whole: it refuses until a person
 * kept one of the two, while the record's checks refuse the folder as it stands.
 */
function installTogether(target, next, entries) {
  const previous = `${target}.previous`;
  if (existsSync(previous))
    throw new Error(
      `MnemoCode WASM: ${previous} is left from an install that was cut off; keep it or ${target}, remove the other and run the sync again.`,
    );
  const existed = existsSync(target);
  if (existed) renameSync(target, previous);
  let placed = false;
  try {
    renameSync(next, target);
    placed = true;
    replaceFiles(entries);
  } catch (error) {
    if (placed) rmSync(target, { recursive: true, force: true });
    if (existed) renameSync(previous, target);
    throw error;
  }
  rmSync(previous, { recursive: true, force: true });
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
    !SHA256.test(record.sums?.sha256 ?? "") ||
    !originFits(record)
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
    const record = syncMnemoCodeWasm({
      archive: option(args, "--archive"),
      sums: option(args, "--sums"),
      source: option(args, "--source"),
      ref: option(args, "--ref"),
      signingKey: option(args, "--signing-key"),
      unreleased: option(args, "--unreleased"),
    });
    console.log(`Vendored MnemoCode WASM ${record.version} from ${record.commit.slice(0, 12)}.`);
  }
}
