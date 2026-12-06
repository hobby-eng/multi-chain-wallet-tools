import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createBuildInfo } from "./build-metadata.mjs";
import { BUILD_PROFILES } from "./build-profiles.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

describe("build metadata profiles", () => {
  it("records the edition and names the release's one checksum file", () => {
    const multi = BUILD_PROFILES["multi-chain"];
    const dash = BUILD_PROFILES["dash-community"];
    const multiInfo = createBuildInfo(root, multi);
    const dashInfo = createBuildInfo(root, dash);

    expect(multiInfo).toMatchObject({
      profile: "multi-chain",
      edition: "Multi-Chain Edition",
      releaseRepository: "hobby-eng/multi-chain-wallet-tools",
      checksumFile: "SHA256SUMS",
    });
    expect(dashInfo).toMatchObject({
      profile: "dash-community",
      edition: "Dash Community Edition",
      releaseRepository: "hobby-eng/dash-wallet-tools",
      checksumFile: "SHA256SUMS",
    });
    expect(dashInfo.fingerprint).toBe(multiInfo.fingerprint);
  });
});

describe("the source fingerprint", () => {
  it("leaves out the corpus, artifacts and coverage of a local fuzz run, and nothing beside them", () => {
    const tree = mkdtempSync(join(tmpdir(), "build-metadata-"));
    try {
      for (const file of [
        ".dockerignore",
        "Dockerfile.reproducible",
        "pnpm-lock.yaml",
        "pnpm-workspace.yaml",
        "tsconfig.json",
        "vitest.config.ts",
      ])
        writeFileSync(join(tree, file), file);
      writeFileSync(
        join(tree, "package.json"),
        JSON.stringify({ version: "0.1.5", releaseDate: "2026-10-01" }),
      );
      for (const folder of ["apps", "packages", "test", "tooling"]) mkdirSync(join(tree, folder));
      const fuzz = join(tree, "packages/zcash-orchard-wasm/fuzz");
      mkdirSync(join(fuzz, "fuzz_targets"), { recursive: true });
      writeFileSync(join(fuzz, "fuzz_targets/receivers.rs"), "source");
      const fingerprint = () => createBuildInfo(tree, BUILD_PROFILES["multi-chain"]).fingerprint;
      const clean = fingerprint();

      // What cargo-fuzz writes from the repository's root, named here independently of the list.
      for (const folder of ["corpus/receivers", "artifacts/receivers", "coverage/receivers"]) {
        mkdirSync(join(fuzz, folder), { recursive: true });
        writeFileSync(join(fuzz, folder, "input"), folder);
        expect(fingerprint(), folder).toBe(clean);
      }
      // A folder of another name beside them is source.
      mkdirSync(join(fuzz, "corpora"));
      writeFileSync(join(fuzz, "corpora/input"), "source");
      expect(fingerprint()).not.toBe(clean);
    } finally {
      rmSync(tree, { recursive: true, force: true });
    }
  });
});
