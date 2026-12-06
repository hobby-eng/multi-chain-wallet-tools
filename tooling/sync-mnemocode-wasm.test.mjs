// The archive step of the MnemoCode WASM intake, with synthetic fixture archives: it extracts and
// admits exactly each profile's manifest and files, and refuses extra entries and links.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { extractMnemoCodeProfiles, MNEMOCODE_PROFILES } from "./sync-mnemocode-wasm.mjs";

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
