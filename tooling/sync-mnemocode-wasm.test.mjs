// The MnemoCode WASM intake with synthetic fixtures: the archive step extracts and admits exactly
// each profile's manifest and files and refuses extra entries and links; the whole intake takes the
// licence files from a Git repository at a commit, ties the archive to its SHA256SUMS and refuses a
// tag of another version, an untagged commit without a reason and an option without a value.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkMnemoCodeWasm,
  extractMnemoCodeProfiles,
  MNEMOCODE_PROFILES,
  syncMnemoCodeWasm,
} from "./sync-mnemocode-wasm.mjs";

const FILES = ["mnemocode.d.ts", "mnemocode.js", "mnemocode.wasm"];
const folders = [];

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function temporary() {
  const folder = mkdtempSync(join(tmpdir(), "mnemocode-wasm-test-"));
  folders.push(folder);
  return folder;
}

/** A synthetic release tree: each profile's three files and the modules.json that lists them. */
function releaseTree() {
  const tree = temporary();
  for (const profile of MNEMOCODE_PROFILES) {
    const folder = join(tree, "wasm", profile);
    mkdirSync(folder, { recursive: true });
    const files = {};
    for (const name of FILES) {
      const bytes = Buffer.from(`synthetic ${profile} ${name}\n`);
      writeFileSync(join(folder, name), bytes);
      files[name] = createHash("sha256").update(bytes).digest("hex");
    }
    writeFileSync(
      join(folder, "modules.json"),
      JSON.stringify({ profile, version: "0.2.0", buildId: "0123456789abcdef", files }),
    );
  }
  return tree;
}

/** The tar archive of `tree`, as a release names it. */
function archiveOf(tree) {
  const archive = join(temporary(), "mnemocode-0.2.0-wasm.tar");
  execFileSync("tar", ["--create", "--file", archive, "--directory", tree, "wasm"]);
  return archive;
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const LEGAL = ["LICENSE-APACHE", "LICENSE-MIT", "NOTICE", "THIRD_PARTY_NOTICES.md"];
/** A synthetic OpenPGP fingerprint, of no real key. */
const KEY = "0123456789ABCDEF0123456789ABCDEF01234567";

/** A SHA256SUMS file beside `archive` that lists it, or `hash` in place of its own. */
function sumsOf(archive, hash = sha256(readFileSync(archive))) {
  const sums = join(temporary(), "SHA256SUMS");
  writeFileSync(sums, `${hash}  ${archive.split("/").at(-1)}\n${"0".repeat(64)}  other.log\n`);
  return sums;
}

/**
 * A Git repository with one commit of the licence files (`link` a symbolic link in place of one),
 * tagged `tag` where one is given. git fast-import writes the commit, so that no commit is made and
 * no signing key is asked for; the working tree then holds other licence texts, which the intake
 * must not read.
 */
function repository({ tag, link } = {}) {
  const folder = temporary();
  execFileSync("git", ["init", "--quiet", folder]);
  const entries = LEGAL.map((name) => {
    const text = name === link ? "../outside" : `committed ${name}\n`;
    return `M ${name === link ? "120000" : "100644"} inline ${name}\ndata ${Buffer.byteLength(text)}\n${text}`;
  });
  const message = "fixture\n";
  const stream = [
    "commit refs/heads/main",
    "committer Fixture <fixture@example.invalid> 0 +0000",
    `data ${message.length}\n${message}`,
    ...entries,
    ...(tag === undefined ? [] : [`reset refs/tags/${tag}`, "from refs/heads/main"]),
    "",
  ].join("\n");
  execFileSync("git", ["-C", folder, "fast-import", "--quiet"], { input: stream });
  for (const name of LEGAL) writeFileSync(join(folder, name), "uncommitted working tree\n");
  const commit = execFileSync("git", ["-C", folder, "rev-parse", "refs/heads/main"], {
    encoding: "utf8",
  }).trim();
  return { folder, commit };
}

/** A repository root for the intake to write into, with the workspace's tmp folder beside it. */
function wallet() {
  const parent = temporary();
  const root = join(parent, "wallet-tools");
  mkdirSync(join(parent, "tmp"));
  mkdirSync(join(root, "packages/recovery-mnemocode-wasm"), { recursive: true });
  return root;
}

describe("the MnemoCode WASM archive step", () => {
  it("extracts exactly each profile's manifest and files, and nothing else of the archive", () => {
    const tree = releaseTree();
    writeFileSync(join(tree, "wasm", "README.md"), "not vendored\n");
    mkdirSync(join(tree, "wasm", "other-profile"));
    writeFileSync(join(tree, "wasm", "other-profile", "mnemocode.js"), "not vendored\n");
    const staging = temporary();
    expect(extractMnemoCodeProfiles(archiveOf(tree), staging)).toBe("0.2.0");
    expect(existsSync(join(staging, "wasm", "README.md"))).toBe(false);
    expect(existsSync(join(staging, "wasm", "other-profile"))).toBe(false);
    for (const profile of MNEMOCODE_PROFILES)
      expect(readdirSync(join(staging, "wasm", profile)).sort()).toEqual([
        "mnemocode.d.ts",
        "mnemocode.js",
        "mnemocode.wasm",
        "modules.json",
      ]);
  });

  it("refuses an extra file in a profile folder", () => {
    const tree = releaseTree();
    writeFileSync(join(tree, "wasm", MNEMOCODE_PROFILES[0], "extra.js"), "extra\n");
    expect(() => extractMnemoCodeProfiles(archiveOf(tree), temporary())).toThrow(
      `holds wasm/${MNEMOCODE_PROFILES[0]}/extra.js`,
    );
  });

  it("refuses a symbolic link in place of a listed file", () => {
    const tree = releaseTree();
    const folder = join(tree, "wasm", MNEMOCODE_PROFILES[1]);
    rmSync(join(folder, "mnemocode.js"));
    symlinkSync("../../../outside.js", join(folder, "mnemocode.js"));
    expect(() => extractMnemoCodeProfiles(archiveOf(tree), temporary())).toThrow(
      `${MNEMOCODE_PROFILES[1]}/mnemocode.js is not a regular file`,
    );
  });

  it("refuses a hard link between listed files", () => {
    const tree = releaseTree();
    const folder = join(tree, "wasm", MNEMOCODE_PROFILES[2]);
    rmSync(join(folder, "mnemocode.d.ts"));
    linkSync(join(folder, "mnemocode.js"), join(folder, "mnemocode.d.ts"));
    expect(() => extractMnemoCodeProfiles(archiveOf(tree), temporary())).toThrow(
      "is not a regular file",
    );
  });

  it("refuses an archive that lacks a listed file", () => {
    const tree = releaseTree();
    rmSync(join(tree, "wasm", MNEMOCODE_PROFILES[0], "mnemocode.wasm"));
    expect(() => extractMnemoCodeProfiles(archiveOf(tree), temporary())).toThrow(
      `lacks wasm/${MNEMOCODE_PROFILES[0]}/mnemocode.wasm`,
    );
  });
});

describe("the MnemoCode WASM intake from a Git repository", () => {
  it("takes the licence files of the tagged commit, not the working tree, and records the sums", () => {
    const archive = archiveOf(releaseTree());
    const sums = sumsOf(archive);
    const { folder, commit } = repository({ tag: "v0.2.0" });
    const root = wallet();
    const record = syncMnemoCodeWasm({
      archive,
      sums,
      source: folder,
      ref: "v0.2.0",
      signingKey: KEY,
      root,
    });
    expect(record).toMatchObject({
      commit,
      version: "0.2.0",
      tag: "v0.2.0",
      release: "https://github.com/hobby-eng/mnemocode/releases/tag/v0.2.0",
      archive: {
        name: "mnemocode-0.2.0-wasm.tar",
        sha256: sha256(readFileSync(archive)),
        signingKey: KEY,
      },
      sums: { sha256: sha256(readFileSync(sums)) },
    });
    expect(record.unreleased).toBeUndefined();
    for (const name of LEGAL)
      expect(readFileSync(join(root, "packages/recovery-mnemocode-wasm", name), "utf8")).toBe(
        `committed ${name}\n`,
      );
    expect(checkMnemoCodeWasm(root).commit).toBe(commit);
  });

  it("records an untagged commit only with the reason it is vendored", () => {
    const archive = archiveOf(releaseTree());
    const { folder, commit } = repository();
    const options = { archive, sums: sumsOf(archive), source: folder, ref: commit };
    expect(() => syncMnemoCodeWasm({ ...options, root: wallet() })).toThrow(
      "the commit has no release tag",
    );
    const record = syncMnemoCodeWasm({ ...options, unreleased: "a local build", root: wallet() });
    expect(record.unreleased).toBe("a local build");
    expect(record.tag).toBeUndefined();
    expect(record.release).toBeUndefined();
    expect(record.archive.signingKey).toBeUndefined();
    // A build that is not released claims no key that signed it.
    expect(() =>
      syncMnemoCodeWasm({
        ...options,
        unreleased: "a local build",
        signingKey: KEY,
        root: wallet(),
      }),
    ).toThrow("a build that is not released has no signing key");
  });

  it("refuses a release tag of another version than the archive's", () => {
    const archive = archiveOf(releaseTree());
    const { folder } = repository({ tag: "v0.1.9" });
    const root = wallet();
    expect(() =>
      syncMnemoCodeWasm({
        archive,
        sums: sumsOf(archive),
        source: folder,
        ref: "v0.1.9",
        signingKey: KEY,
        root,
      }),
    ).toThrow("tag v0.1.9 is not version 0.2.0");
    expect(existsSync(join(root, "packages/recovery-mnemocode-wasm/source.json"))).toBe(false);
  });

  it("refuses an archive that the sums do not list with its SHA-256", () => {
    const archive = archiveOf(releaseTree());
    const { folder } = repository({ tag: "v0.2.0" });
    expect(() =>
      syncMnemoCodeWasm({
        archive,
        sums: sumsOf(archive, "f".repeat(64)),
        source: folder,
        ref: "v0.2.0",
        signingKey: KEY,
        root: wallet(),
      }),
    ).toThrow("does not list mnemocode-0.2.0-wasm.tar");
  });

  it("refuses a licence file that the commit holds as a link", () => {
    const archive = archiveOf(releaseTree());
    const { folder } = repository({ tag: "v0.2.0", link: "NOTICE" });
    const root = wallet();
    expect(() =>
      syncMnemoCodeWasm({
        archive,
        sums: sumsOf(archive),
        source: folder,
        ref: "v0.2.0",
        signingKey: KEY,
        root,
      }),
    ).toThrow("NOTICE is no regular file");
    expect(existsSync(join(root, "packages/recovery-mnemocode-wasm/generated"))).toBe(false);
  });

  it("refuses a release without the key that signs its sums, and a record that names no release page", () => {
    const archive = archiveOf(releaseTree());
    const { folder } = repository({ tag: "v0.2.0" });
    const root = wallet();
    const options = { archive, sums: sumsOf(archive), source: folder, ref: "v0.2.0", root };
    for (const signingKey of [undefined, "0123"])
      expect(() => syncMnemoCodeWasm({ ...options, signingKey })).toThrow(
        "a release needs --signing-key",
      );
    syncMnemoCodeWasm({ ...options, signingKey: KEY });
    const path = join(root, "packages/recovery-mnemocode-wasm/source.json");
    const record = JSON.parse(readFileSync(path, "utf8"));
    for (const changed of [
      { ...record, release: undefined },
      { ...record, archive: { ...record.archive, signingKey: undefined } },
      { ...record, unreleased: "also a local build" },
    ]) {
      writeFileSync(path, JSON.stringify(changed));
      expect(() => checkMnemoCodeWasm(root)).toThrow("source.json is incomplete");
    }
  });

  it("refuses an option given without its value instead of falling back to HEAD", () => {
    const script = fileURLToPath(new URL("./sync-mnemocode-wasm.mjs", import.meta.url));
    const run = () =>
      execFileSync(process.execPath, [script, "--archive", "a.tar", "--ref", "--unreleased", "x"], {
        stdio: "pipe",
      });
    expect(run).toThrow("--ref needs a value");
  });
});
