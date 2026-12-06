import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTAINER_PNPM_PLATFORM, pinnedPnpm } from "./project-metadata.mjs";

const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
// The SHA-512 of pnpm 12.18.0's npm tarball and of @pnpm/exe.linux-x64 12.18.0's, as the npm
// registry's dist.integrity gives them, decoded to hex.
const PNPM_SHA512 =
  "9d7882d5dc82147ecfc4e062aa34834e0ad0296710a1837a1115ae012127d36b7109e321ac1598a1dd0a65597681b1e99917e12ed0d749eae91187943363beb3";
const EXECUTABLE_SHA512 =
  "389f97db072b6a5742c23ef9a4221ead601141246975f8f47814ecff6383ca17de5b8eb294e9e34c813f18aadae8c9fa13bdbf8019974bc8a0ad48a86be17d7d";

describe("the pnpm pins of package.json", () => {
  it("reads the pinned version and the SHA-512 of pnpm's package and of its Linux program", () => {
    expect(pinnedPnpm(manifest)).toEqual({
      version: "12.18.0",
      sha512: PNPM_SHA512,
      executableSha512: { [CONTAINER_PNPM_PLATFORM]: EXECUTABLE_SHA512 },
    });
  });

  it("refuses a packageManager without an exact version and a full SHA-512", () => {
    for (const packageManager of [
      "pnpm@12.18.0",
      "pnpm@^12.18.0",
      `pnpm@12.18.0+sha224.${"a".repeat(56)}`,
      `pnpm@12.18.0+sha512.${PNPM_SHA512.slice(1)}`,
      `pnpm@12.18.0+sha512.${PNPM_SHA512.toUpperCase()}`,
      `npm@11.0.0+sha512.${PNPM_SHA512}`,
    ])
      expect(() => pinnedPnpm({ ...manifest, packageManager }), packageManager).toThrow(
        /packageManager must pin an exact pnpm version/u,
      );
  });

  it("refuses a program pin that is missing, lacks the container's platform or is no SHA-512", () => {
    for (const pnpmExecutableSha512 of [
      undefined,
      [EXECUTABLE_SHA512],
      { "darwin-arm64": EXECUTABLE_SHA512 },
      { [CONTAINER_PNPM_PLATFORM]: EXECUTABLE_SHA512.slice(1) },
      { [CONTAINER_PNPM_PLATFORM]: EXECUTABLE_SHA512, "darwin-arm64": "not a hash" },
      { [CONTAINER_PNPM_PLATFORM]: `sha512-${EXECUTABLE_SHA512}` },
    ])
      expect(
        () => pinnedPnpm({ ...manifest, pnpmExecutableSha512 }),
        JSON.stringify(pnpmExecutableSha512),
      ).toThrow(/pnpmExecutableSha512 must pin the SHA-512/u);
  });
});
