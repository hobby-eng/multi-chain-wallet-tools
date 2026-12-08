import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTAINER_PNPM_PLATFORM, pinnedPnpm } from "./project-metadata.mjs";

const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
// The SHA-512 of pnpm 12.26.0's npm tarball and of @pnpm/exe.linux-x64 12.26.0's, as the npm
// registry's dist.integrity gives them, decoded to hex.
const PNPM_SHA512 =
  "5b4e5e08e703dcbc8bfe091e747d1cf70b3449d96da39137b050cb4904f3eaa4ce3cf9e45fb09a3290a64f03d8e8b370f95b90ef9a937fd00fb39f83348345a9";
const EXECUTABLE_SHA512 =
  "31988c493902f1bb87dc419f903a28b5cd96bc4ff9b54cd786b33a855702803592ed66d4ec079f8cb029ee1123070ef813cf095e0969eddf80d0149b46df75c8";

describe("the pnpm pins of package.json", () => {
  it("reads the pinned version and the SHA-512 of pnpm's package and of its Linux program", () => {
    expect(pinnedPnpm(manifest)).toEqual({
      version: "12.26.0",
      sha512: PNPM_SHA512,
      executableSha512: { [CONTAINER_PNPM_PLATFORM]: EXECUTABLE_SHA512 },
    });
  });

  it("refuses a packageManager without an exact version and a full SHA-512", () => {
    for (const packageManager of [
      "pnpm@12.26.0",
      "pnpm@^12.26.0",
      `pnpm@12.26.0+sha224.${"a".repeat(56)}`,
      `pnpm@12.26.0+sha512.${PNPM_SHA512.slice(1)}`,
      `pnpm@12.26.0+sha512.${PNPM_SHA512.toUpperCase()}`,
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
