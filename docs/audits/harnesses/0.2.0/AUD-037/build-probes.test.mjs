import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { replaceFile } from "../../../../../tooling/replace-file.mjs";
import { parseBuildProfile } from "../../../../../tooling/build-profiles.mjs";

const sandbox = resolve("docs/audits/AUD-037-evidence/build-probe-sandbox");

describe("AUD-037 build and release probes", () => {
  it("refuses a documentation output whose parent is a symbolic link", () => {
    rmSync(sandbox, { recursive: true, force: true });
    const outside = resolve(sandbox, "outside");
    const output = resolve(sandbox, "output");
    mkdirSync(outside, { recursive: true });
    mkdirSync(dirname(output), { recursive: true });
    symlinkSync(relative(dirname(output), outside), output, "dir");
    const target = resolve(outside, "README.md");
    writeFileSync(target, "original bytes");
    try {
      expect(() => replaceFile(resolve(output, "README.md"), "replacement bytes")).toThrow(
        /symbolic link/u,
      );
      expect(readFileSync(target, "utf8")).toBe("original bytes");
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  });

  it("replaces a final symlink itself without changing its target", () => {
    rmSync(sandbox, { recursive: true, force: true });
    mkdirSync(sandbox, { recursive: true });
    const target = resolve(sandbox, "target");
    const output = resolve(sandbox, "output");
    writeFileSync(target, "original bytes");
    symlinkSync("target", output);
    try {
      replaceFile(output, "replacement bytes");
      expect(readFileSync(target, "utf8")).toBe("original bytes");
      expect(readFileSync(output, "utf8")).toBe("replacement bytes");
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  });

  it("rejects a misspelled profile option instead of selecting Multi-Chain", () => {
    expect(() => parseBuildProfile(["--profil", "dash-community"])).toThrow(/unknown/iu);
  });

  it("rejects repeated profile options instead of silently choosing one", () => {
    expect(() =>
      parseBuildProfile(["--profile", "dash-community", "--profile", "multi-chain"]),
    ).toThrow(/repeat|duplicate/iu);
  });
});
