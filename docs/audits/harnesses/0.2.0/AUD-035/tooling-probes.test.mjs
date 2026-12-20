import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseToolFeatureOptions,
  requestedArtifact,
} from "../../../../../tooling/tool-feature-options.mjs";
import { writeToolArtifact } from "../../../../../tooling/html-artifact.mjs";
import { parseKeyDerivationFeatures } from "../../../../../tooling/key-derivation-features.mjs";
import { BUILD_PROFILES } from "../../../../../tooling/build-profiles.mjs";

const sandbox = resolve(
  "docs/audits/AUD-035-evidence/tooling-sandbox",
);

describe("Build option admission", () => {
  it("refuses a custom output symlink to a canonical artifact and preserves its bytes", () => {
    rmSync(sandbox, { recursive: true, force: true });
    const canonical = resolve(
      sandbox,
      "dist/multi-chain-edition/activity-viewer/Wallet_Activity_Viewer.html",
    );
    mkdirSync(dirname(canonical), { recursive: true });
    writeFileSync(canonical, "original canonical bytes");
    const custom = resolve(sandbox, "dist/custom-builds/viewer.html");
    mkdirSync(dirname(custom), { recursive: true });
    symlinkSync(relative(dirname(custom), canonical), custom);
    try {
      const output = requestedArtifact(sandbox, custom);
      writeToolArtifact(
        sandbox,
        {
          artifactDirectory: "unused",
          artifactName: "unused.html",
          artifactRelativePath: "unused.html",
        },
        output,
        "replacement bytes",
        (path) => path.split("/").at(-1),
      );
      expect(readFileSync(canonical, "utf8")).toBe("original canonical bytes");
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  });

  it("rejects a misspelled coin option instead of selecting every Deriver coin", () => {
    const valid = parseKeyDerivationFeatures(BUILD_PROFILES["multi-chain"], [
      "--coins",
      "bitcoin",
    ]);
    expect(valid.coins).toEqual(["bitcoin"]);
    expect(valid.custom).toBe(true);
    expect(() =>
      parseKeyDerivationFeatures(BUILD_PROFILES["multi-chain"], ["--coin", "bitcoin"]),
    ).toThrow();
  });

  it("rejects an unknown generic feature option", () => {
    expect(() =>
      parseToolFeatureOptions("activity-viewer", BUILD_PROFILES["multi-chain"], [
        "--unknown-option",
      ]),
    ).toThrow();
  });
});
