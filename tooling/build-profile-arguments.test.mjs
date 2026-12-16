// A profile-aware command refuses a misspelled, repeated or empty --profile before any work, instead
// of choosing Multi-Chain or the first profile named (AUD-037-BLD002).
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseBuildProfile, profileOfCommand } from "./build-profiles.mjs";
import { signingArguments } from "./sign-release.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

describe("the --profile option", () => {
  it("reads one profile in either form, Multi-Chain without one", () => {
    expect(parseBuildProfile([]).id).toBe("multi-chain");
    expect(parseBuildProfile(["--profile", "dash-community"]).id).toBe("dash-community");
    expect(parseBuildProfile(["--profile=dash-community"]).id).toBe("dash-community");
    expect(profileOfCommand(["--", "--profile", "dash-community"]).id).toBe("dash-community");
  });

  it.each([
    [["--profile", "dash-community", "--profile", "multi-chain"], /repeated/u],
    [["--profile=dash-community", "--profile", "multi-chain"], /repeated/u],
    [["--profile"], /requires a value/u],
    [["--profile="], /requires a value/u],
    [["--profile", "--tag"], /requires a value/u],
    [["--profile", "dash"], /Unknown build profile/u],
    [["--profil", "dash-community"], /Unknown option --profil/u],
    [["--profiles=dash-community"], /Unknown option --profiles=/u],
    [["-profile", "dash-community"], /Unknown option -profile/u],
    [["--Profile", "dash-community"], /Unknown option --Profile/u],
    [["--coins", "dash", "--prof", "dash-community"], /Unknown option --prof/u],
  ])("refuses %j", (args, message) => {
    expect(() => parseBuildProfile(args)).toThrow(message);
  });

  it("leaves the other options to the command's own admission", () => {
    const args = ["--coins", "dash", "--output=out.html", "--profile", "dash-community"];
    expect(parseBuildProfile(args).id).toBe("dash-community");
  });

  it("refuses a misspelled option in a command whose one option is --profile", () => {
    expect(() => profileOfCommand(["--profil", "dash-community"])).toThrow(
      /Unknown build argument/u,
    );
    expect(() => profileOfCommand(["--profile", "dash-community", "--x"])).toThrow(
      /Unknown build argument/u,
    );
  });

  it("refuses a second --profile or --tag when signing", () => {
    expect(() =>
      signingArguments(["--profile", "dash-community", "--profile", "multi-chain"], "v0.1.5"),
    ).toThrow(/more than once/u);
    expect(() =>
      signingArguments(["--profile=dash-community", "--profile", "multi-chain"], "v0.1.5"),
    ).toThrow(/more than once/u);
    expect(() => signingArguments(["--tag", "v0.1.5", "--tag", "v0.1.6"], "v0.1.5")).toThrow(
      /more than once/u,
    );
    expect(() => signingArguments(["--profil", "dash-community"], "v0.1.5")).toThrow(
      /Unknown option/u,
    );
  });

  it.each([
    ["tooling/verify-release-manifest.mjs", ["--profil", "dash-community"]],
    [
      "tooling/create-github-release-assets.mjs",
      ["--profile", "dash-community", "--profile", "multi-chain"],
    ],
    ["tooling/build-launchers-reproducible.mjs", ["--profile", "dash-community"]],
  ])("%s exits before any work on %j", (script, args) => {
    const run = spawnSync(process.execPath, [resolve(root, script), ...args], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, PATH: "" },
    });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/Unknown build argument|more than once|repeated|Usage/u);
  });
});
