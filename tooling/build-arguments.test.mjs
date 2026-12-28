import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  admitBuildArguments,
  admitBuildModes,
  optionValue,
  TOOL_BUILD_OPTIONS,
} from "./build-arguments.mjs";
import { BUILD_PROFILES } from "./build-profiles.mjs";
import { parseToolFeatureOptions } from "./tool-feature-options.mjs";
import { parseKeyDerivationFeatures } from "./key-derivation-features.mjs";

const TOOL = { values: TOOL_BUILD_OPTIONS };
const MATRIX = {
  values: ["--tool", ...TOOL_BUILD_OPTIONS],
  flags: ["--matrix", "--smoke", "--plan"],
};

describe("a builder admits its whole command line first (AUD-035-BLD003)", () => {
  it.each([
    [["--coin", "bitcoin"], /Unknown build argument "--coin"/u],
    [["--coins=bitcoin", "--featurez", "derive"], /Unknown build argument "--featurez"/u],
    [["bitcoin"], /Unknown build argument "bitcoin"/u],
    [["--coins", "bitcoin", "--coins", "dash"], /--coins is given more than once/u],
    [["--coins=bitcoin", "--coins", "dash"], /--coins is given more than once/u],
    [["--coins"], /--coins requires a value/u],
    [["--coins", "--features", "derive"], /--coins requires a value/u],
    [["--output="], /--output requires a value/u],
  ])("refuses %j", (args, message) => {
    expect(() => admitBuildArguments(args, TOOL)).toThrow(message);
  });

  it("admits the separator that pnpm hands on, as the documented commands give it", () => {
    // docs/dev/RELEASING.md#custom-builds: pnpm build:html -- --profile multi-chain --tool key-derivation ...
    expect(() =>
      admitBuildArguments(
        ["--", "--profile", "multi-chain", "--tool", "key-derivation", "--coins", "bitcoin"],
        MATRIX,
      ),
    ).not.toThrow();
    // A script with arguments of its own gets the separator after them (pnpm 12).
    expect(() =>
      admitBuildArguments(
        ["--matrix", "--smoke", "--plan", "--", "--tool", "psbt-inspector"],
        MATRIX,
      ),
    ).not.toThrow();
    expect(() => admitBuildArguments(["--coins", "bitcoin", "--"], TOOL)).not.toThrow();
    expect(() => admitBuildArguments(["--", "--"], TOOL)).toThrow(/Unknown build argument "--"/u);
  });

  it("refuses a flag with a value and an unknown planner option", () => {
    expect(() => admitBuildArguments(["--matrix=yes"], MATRIX)).toThrow(/--matrix takes no value/u);
    expect(() => admitBuildArguments(["--matrix", "--unknown-option"], MATRIX)).toThrow(
      /Unknown build argument "--unknown-option"/u,
    );
  });

  it("admits every valid form", () => {
    expect(() =>
      admitBuildArguments(
        [
          "--profile",
          "multi-chain",
          "--coins=bitcoin,dash",
          "--features",
          "derive",
          "--output=a.html",
        ],
        TOOL,
      ),
    ).not.toThrow();
    expect(() =>
      admitBuildArguments(["--matrix", "--smoke", "--plan", "--tool=key-derivation"], MATRIX),
    ).not.toThrow();
    expect(() => admitBuildArguments([], TOOL)).not.toThrow();
  });

  it("stops both selection parsers before a typo can select the full build", () => {
    const profile = BUILD_PROFILES["multi-chain"];
    expect(() => parseKeyDerivationFeatures(profile, ["--coin", "bitcoin"])).toThrow(/--coin/u);
    expect(() => parseToolFeatureOptions("psbt-inspector", profile, ["--coin", "bitcoin"])).toThrow(
      /--coin/u,
    );
    expect(parseKeyDerivationFeatures(profile, ["--coins", "bitcoin"]).coins).toEqual(["bitcoin"]);
  });
});

describe("the profile builder admits each option only in the mode that reads it (AUD-035-BLD003)", () => {
  it.each([["--plan"], ["--check"], ["--smoke"], ["--smoke", "--plan"]])(
    "refuses %s without --matrix instead of building the canonical pages",
    (...flags) => {
      expect(() => admitBuildModes(flags)).toThrow(/only with --matrix/u);
    },
  );

  it.each([
    ["--coins", "bitcoin"],
    ["--features=derive"],
    ["--exclude-coins", "dash"],
    ["--exclude", "bip85"],
    ["--output", "out.html"],
  ])("refuses %s with --matrix instead of building its whole plan", (...option) => {
    expect(() => admitBuildModes(["--matrix", "--smoke", ...option])).toThrow(/takes no --/u);
  });

  it("is how the profile builder starts: --plan alone builds nothing", () => {
    // The unknown profile would stop a canonical build before it writes; the mode refusal comes first.
    const run = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("build-html-profiles.mjs", import.meta.url)),
        "--plan",
        "--profile",
        "no-such-profile",
      ],
      { encoding: "utf8" },
    );
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("--plan works only with --matrix");
  });

  it("admits each mode's own options", () => {
    for (const args of [
      ["--matrix", "--smoke", "--plan", "--profile", "multi-chain", "--tool", "psbt-inspector"],
      ["--matrix", "--check"],
      ["--profile", "multi-chain", "--tool", "key-derivation", "--coins", "bitcoin"],
      [],
    ])
      expect(() => admitBuildModes(args)).not.toThrow();
  });
});

// AUD-036-BLD002: every release and acceptance command admits its whole command line first.
describe("the release and acceptance commands admit their command lines", () => {
  it.each([
    ["verify-github-release-assets.mjs", "--all-launcher"],
    ["build-key-derivation-launchers.mjs", "--platform=host"],
    ["verify-reproducible-build.mjs", "--reuse-generated"],
    ["create-verification-record.mjs", "--modes"],
    ["verify-key-derivation-launcher.mjs", "--ful"],
    ["create-release-manifest.mjs", "--profil"],
    ["sync-project-metadata.mjs", "--chek"],
    ["linked-licenses.mjs", "--check-lock"],
    ["javascript-licenses.mjs", "--chek"],
    ["generate-unicode-nfkd.mjs", "--chek"],
  ])("%s refuses %s before any work", (script, typo) => {
    const run = spawnSync(
      process.execPath,
      [fileURLToPath(new URL(`./${script}`, import.meta.url)), typo],
      { encoding: "utf8" },
    );
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain(`Unknown build argument ${JSON.stringify(typo)}`);
    expect(run.stdout).toBe("");
  });

  it("refuses an option given twice", () => {
    const run = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("./verify-github-release-assets.mjs", import.meta.url)),
        "--all-launchers",
        "--all-launchers",
      ],
      { encoding: "utf8" },
    );
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("--all-launchers is given more than once.");
  });
});

// Both forms that the admission takes are read: `--mode=bundle` is the bundle mode, never "full".
describe("optionValue", () => {
  it("reads a value given as --name value or --name=value", () => {
    expect(optionValue(["--mode", "bundle"], "--mode")).toBe("bundle");
    expect(optionValue(["--mode=ci"], "--mode")).toBe("ci");
    expect(optionValue(["--launcher=/a/b"], "--launcher")).toBe("/a/b");
    expect(optionValue(["--modes=ci"], "--mode")).toBeUndefined();
    expect(optionValue([], "--mode")).toBeUndefined();
  });
});
