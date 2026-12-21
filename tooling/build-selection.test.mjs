// A selective build is admitted for every profile it builds before the first page is written
// (AUD-042-BLD002).
import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { admitProfileSelections, parseBuildSelection } from "./build-selection.mjs";
import { BUILD_PROFILES, getToolBuild } from "./build-profiles.mjs";
import { customToolArtifact } from "./tool-feature-options.mjs";

const PROFILES = Object.values(BUILD_PROFILES);

describe("the selection of a build in every profile it builds", () => {
  it("reads each tool's selection with the parser of its build script", () => {
    const multiChain = BUILD_PROFILES["multi-chain"];
    expect(parseBuildSelection("key-derivation", multiChain, ["--coins", "bitcoin"]).coins).toEqual(
      ["bitcoin"],
    );
    expect(
      parseBuildSelection("activity-viewer", multiChain, ["--coins", "base,usdc"]).coins,
    ).toEqual(["base", "usdc"]);
  });

  it("refuses a selection that one profile does not allow, naming that profile", () => {
    expect(() =>
      admitProfileSelections("activity-viewer", PROFILES, ["--coins", "bitcoin"]),
    ).toThrow(/^Profile dash-community: Dash Community builds may include only Dash\./u);
  });

  it("admits a selection that every profile allows", () => {
    expect(() =>
      admitProfileSelections("activity-viewer", PROFILES, ["--coins", "dash"]),
    ).not.toThrow();
    expect(() =>
      admitProfileSelections("discovery-scanner", PROFILES, ["--coins", "dash"]),
    ).not.toThrow();
  });

  it("writes no page of the first profile when the second refuses the request", () => {
    // The Multi-Chain Viewer page this request would write first, before the Dash Community
    // build refused it.
    const multiChain = BUILD_PROFILES["multi-chain"];
    const args = ["--coins", "bitcoin"];
    const page = customToolArtifact(
      fileURLToPath(new URL("..", import.meta.url)),
      multiChain,
      "activity-viewer",
      getToolBuild(multiChain, "activity-viewer"),
      parseBuildSelection("activity-viewer", multiChain, args),
    );
    const before = existsSync(page) ? statSync(page).mtimeMs : undefined;
    const run = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("build-html-profiles.mjs", import.meta.url)),
        "--tool",
        "activity-viewer",
        ...args,
      ],
      { encoding: "utf8" },
    );
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("Profile dash-community: Dash Community builds may include only");
    expect(existsSync(page) ? statSync(page).mtimeMs : undefined).toBe(before);
  });
});
