import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTAINER_PNPM_PLATFORM, pinnedPnpm, releaseTags } from "./project-metadata.mjs";

const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
// The SHA-512 of pnpm 12.29.0's npm tarball and of @pnpm/exe.linux-x64 12.29.0's, as the npm
// registry's dist.integrity gives them, decoded to hex.
const PNPM_SHA512 =
  "deae9ae2928a517c74b622f46829a861265c024d8a26f0900d551a894f026951b8c3a8bfa09cccda152d354adae29fdea33667f67ad6b19c079450a5239a2871";
const EXECUTABLE_SHA512 =
  "983aee2829ac194aa37dd3e7f14b84f1ffc0cb33a73388ce39c57e6e23255304d9d899e6649db3d099f46acccdc5a322051ee7a7ca8abd4abe869fb31d86d341";

describe("the pnpm pins of package.json", () => {
  it("reads the pinned version and the SHA-512 of pnpm's package and of its Linux program", () => {
    expect(pinnedPnpm(manifest)).toEqual({
      version: "12.29.0",
      sha512: PNPM_SHA512,
      executableSha512: { [CONTAINER_PNPM_PLATFORM]: EXECUTABLE_SHA512 },
    });
  });

  it("refuses a packageManager without an exact version and a full SHA-512", () => {
    for (const packageManager of [
      "pnpm@12.29.0",
      "pnpm@^12.29.0",
      `pnpm@12.29.0+sha224.${"a".repeat(56)}`,
      `pnpm@12.29.0+sha512.${PNPM_SHA512.slice(1)}`,
      `pnpm@12.29.0+sha512.${PNPM_SHA512.toUpperCase()}`,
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

describe("release links and notes", () => {
  it("pins a candidate to its own tag while keeping the base version's notes", () => {
    expect(releaseTags("0.2.0")).toEqual({ tag: "v0.2.0", notesTag: "v0.2.0" });
    expect(() => releaseTags("0.2.0-rc.1")).toThrow("x.y.z");
    expect(releaseTags("0.2.0", 0).tag).toBe("v0.2.0-rc.0");
    expect(releaseTags("0.2.0", 12)).toEqual({ tag: "v0.2.0-rc.12", notesTag: "v0.2.0" });
  });
  it.each([-1, 1.5, "1", null, false, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid candidate %j",
    (candidate) => {
      expect(() => releaseTags("0.2.0", candidate)).toThrow("releaseCandidate");
    },
  );
});
