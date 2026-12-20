// A custom build without --output writes its page under dist/custom-builds/<profile>/ with a name
// of its selection. The name and its checksum file's must fit one file name however many coins and
// features a selection holds, and two selections must never share it (AUD-039-BLD001).
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createBuildMatrixPlan } from "./build-matrix-plan.mjs";
import { BUILD_PROFILES, getToolBuild } from "./build-profiles.mjs";
import { CUSTOM_ARTIFACT_NAME_BYTES, defaultCustomArtifact } from "./custom-artifact-name.mjs";
import {
  customKeyDerivationArtifact,
  KEY_DERIVATION_COINS,
  KEY_DERIVATION_FEATURES,
  parseKeyDerivationFeatures,
} from "./key-derivation-features.mjs";
import { sidecarPath } from "./page-sidecar.mjs";
import { customToolArtifact } from "./tool-feature-options.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const multiChain = BUILD_PROFILES["multi-chain"];
/** The most bytes one file name may have on ext4, APFS and NTFS. */
const NAME_MAX = 255;

/** The bytes of the longest name a build writes for the page at `path`: its checksum file's. */
const longestNameBytes = (path) => Buffer.byteLength(basename(sidecarPath(path)));

/** The default page of a Deriver build of `coins` and `features`. */
const deriverPage = (profile, coins, features) =>
  customKeyDerivationArtifact(root, profile, { custom: true, coins, selected: features });

describe("the default page name of a custom build", () => {
  it("fits one file name for the Multi-Chain Deriver without MHFE, its checksum file included", () => {
    const features = parseKeyDerivationFeatures(multiChain, ["--exclude", "mhfe"]);
    const page = customKeyDerivationArtifact(root, multiChain, features);
    expect(dirname(page)).toBe(resolve(root, "dist", "custom-builds", "multi-chain"));
    expect(longestNameBytes(page)).toBeLessThanOrEqual(CUSTOM_ARTIFACT_NAME_BYTES);
    expect(CUSTOM_ARTIFACT_NAME_BYTES).toBeLessThanOrEqual(NAME_MAX);
  });

  it("keeps a short selection whole, followed by its digest", () => {
    expect(basename(deriverPage(multiChain, ["bitcoin"], ["derive"]))).toMatch(
      /^Key_Derivation_bitcoin__derive_[0-9a-f]{12}\.html$/u,
    );
    const page = defaultCustomArtifact(root, multiChain, "Wallet_Activity_Viewer", {
      coins: ["dash"],
      selected: [],
    });
    expect(basename(page)).toMatch(/^Wallet_Activity_Viewer_dash__base_[0-9a-f]{12}\.html$/u);
  });

  it("tells apart two long selections that differ only past the shortened part", () => {
    const all = deriverPage(multiChain, KEY_DERIVATION_COINS, KEY_DERIVATION_FEATURES);
    const fewer = deriverPage(
      multiChain,
      KEY_DERIVATION_COINS,
      KEY_DERIVATION_FEATURES.slice(0, -1),
    );
    expect(basename(all)).not.toBe(basename(fewer));
    const readable = (path) => basename(path).replace(/_[0-9a-f]{12}\.html$/u, "");
    expect(readable(all)).toBe(readable(fewer));
    for (const page of [all, fewer])
      expect(longestNameBytes(page)).toBeLessThanOrEqual(CUSTOM_ARTIFACT_NAME_BYTES);
  });

  it("gives every selection of the build matrix a name of its own within the limit", () => {
    const names = new Set();
    const tooLong = [];
    const shared = [];
    for (const job of createBuildMatrixPlan()) {
      const profile = BUILD_PROFILES[job.profileId];
      const page =
        job.toolId === "key-derivation"
          ? deriverPage(profile, job.coins, job.features)
          : customToolArtifact(root, profile, job.toolId, getToolBuild(profile, job.toolId), {
              custom: true,
              coins: job.coins,
              selected: job.features,
            });
      if (longestNameBytes(page) > CUSTOM_ARTIFACT_NAME_BYTES) tooLong.push(page);
      // Every job of the plan is a selection of its own, so a page named twice is shared.
      if (names.has(page)) shared.push(page);
      names.add(page);
    }
    // Counted, with the first offender, so that a failure stays short.
    expect({ tooLong: tooLong.length, first: tooLong[0] }).toEqual({ tooLong: 0 });
    expect({ shared: shared.length, first: shared[0] }).toEqual({ shared: 0 });
    expect(names.size).toBeGreaterThan(100_000);
  });
});
