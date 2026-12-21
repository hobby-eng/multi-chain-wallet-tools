import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DASH_PLATFORM_REVIEWED_RELEASE } from "../packages/coin-protocols/src/coins/dash/platform-release.ts";
import { assertDashPlatformRecords } from "./dash-platform-records.mjs";
import { DASH_PLATFORM_LICENSE } from "./javascript-licenses.mjs";
import { DASH_SDK_INTEGRITIES, DASH_SDK_VERSION } from "./verify-dash-sdk-build.mjs";

const root = resolve(import.meta.dirname, "..");
const records = {
  reference: readFileSync(resolve(root, "docs/reference/DASH_IMPLEMENTATION.md"), "utf8"),
  notices: readFileSync(resolve(root, "THIRD_PARTY_NOTICES.md"), "utf8"),
};
const { tag, commit } = DASH_PLATFORM_REVIEWED_RELEASE;
// The notices' provenance of the pinned SDK, whose release may be later than the reviewed one.
const sdkTag = `v${DASH_SDK_VERSION}`;
const sdkProvenance = `\`dashpay/platform\` ${sdkTag} at commit \`${DASH_PLATFORM_LICENSE.commit}\``;
// Synthetic values for the mutations: a later tag and a commit of no real release.
const NEXT_TAG = "v9.9.9";
const OTHER_COMMIT = "0".repeat(40);

/** The records with `from` replaced by `to` in one of them; the replacement must change it. */
function changed(name, from, to) {
  const text = records[name].replace(from, to);
  if (text === records[name]) throw new Error(`The mutation of ${name} changed nothing.`);
  return { ...records, [name]: text };
}

describe("Dash Platform and SDK records", () => {
  it("accepts the records of the repository", () => {
    expect(() => assertDashPlatformRecords(records)).not.toThrow();
  });

  it.each([
    ["the record's tag moves alone", { reviewed: { tag: NEXT_TAG, commit } }],
    ["the record's commit moves alone", { reviewed: { tag, commit: OTHER_COMMIT } }],
  ])("refuses a release record whose %s", (_label, constants) => {
    expect(() => assertDashPlatformRecords(records, constants)).toThrow(
      /implementation reference must cite/u,
    );
  });

  it.each([
    ["release", `release: **${tag}**`, `release: **${NEXT_TAG}**`],
    ["commit", `commit: \`${commit}\``, `commit: \`${OTHER_COMMIT}\``],
  ])("refuses a reference whose %s alone differs from the record", (_label, from, to) => {
    expect(() => assertDashPlatformRecords(changed("reference", from, to))).toThrow(
      /implementation reference must cite/u,
    );
  });

  it("refuses a record whose tag and reference moved, once the SDK's provenance follows", () => {
    // The tag moved in the record and the reference; the commit stayed in both.
    const moved = changed("reference", `release: **${tag}**`, `release: **${NEXT_TAG}**`);
    const sdkFollowed = {
      ...moved,
      notices: moved.notices.replace(
        sdkProvenance,
        `\`dashpay/platform\` ${NEXT_TAG} at commit \`${OTHER_COMMIT}\``,
      ),
    };
    expect(sdkFollowed.notices).not.toBe(records.notices);
    expect(() =>
      assertDashPlatformRecords(sdkFollowed, {
        reviewed: { tag: NEXT_TAG, commit },
        sdkVersion: NEXT_TAG.slice(1),
      }),
    ).toThrow(/pairs v9\.9\.9 with commit 0{40}/u);
  });

  it("refuses notices with another integrity or another Platform tag than the pinned SDK's", () => {
    expect(() =>
      assertDashPlatformRecords(changed("notices", DASH_SDK_INTEGRITIES[0], "sha512-earlier")),
    ).toThrow(/integrity pins/u);
    expect(() =>
      assertDashPlatformRecords(
        changed("notices", `\`dashpay/platform\` ${sdkTag}`, `\`dashpay/platform\` ${NEXT_TAG}`),
      ),
    ).toThrow(/must name dashpay\/platform/u);
  });
});
