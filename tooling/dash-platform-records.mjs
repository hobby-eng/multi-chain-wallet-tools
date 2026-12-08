import { DASH_PLATFORM_REVIEWED_RELEASE } from "../packages/coin-protocols/src/coins/dash/platform-release.ts";
import { DASH_SDK_INTEGRITIES, DASH_SDK_VERSION } from "./verify-dash-sdk-build.mjs";

// The implementation reference's "Official target", whose two lines cite one release.
const REFERENCE_TARGET =
  /^- Dash Platform stable release: \*\*(v[\w.-]+)\*\*.*\n- Platform release commit: `([0-9a-f]{40})`\.$/mu;
// The notices' provenance of the two SDK packages: the Platform tag they are built from.
const NOTICES_PROVENANCE = /`dashpay\/platform` (v[\w.-]+) at commit `([0-9a-f]{40})`/u;

/**
 * Refuses records of the Dash SDK and of the reviewed Platform release that disagree with their
 * constants:
 * - the implementation reference cites the reviewed release's tag and commit, as one pair;
 * - the notices give the pinned SDK's integrities and the Platform tag the SDK is built from;
 * - where that tag is the reviewed one, the notices' commit is the reviewed commit, so that a
 *   release record whose tag moved without its commit fails once the SDK follows.
 */
export function assertDashPlatformRecords(
  { reference, notices },
  {
    reviewed = DASH_PLATFORM_REVIEWED_RELEASE,
    sdkVersion = DASH_SDK_VERSION,
    integrities = DASH_SDK_INTEGRITIES,
  } = {},
) {
  const target = REFERENCE_TARGET.exec(reference);
  if (target?.[1] !== reviewed.tag || target[2] !== reviewed.commit)
    throw new Error(
      `The Dash implementation reference must cite Platform ${reviewed.tag} at commit ` +
        `${reviewed.commit}; it cites ${target?.[1]} at ${target?.[2]}.`,
    );
  const pins = `Their pnpm integrity pins are ${integrities.map((pin) => `\`${pin}\``).join(" and ")}.`;
  if (!notices.includes(pins))
    throw new Error(`THIRD_PARTY_NOTICES.md must give the Dash SDK integrity pins: ${pins}`);
  const provenance = NOTICES_PROVENANCE.exec(notices);
  if (provenance?.[1] !== `v${sdkVersion}`)
    throw new Error(
      `THIRD_PARTY_NOTICES.md must name dashpay/platform v${sdkVersion}, the pinned Dash SDK's ` +
        `source; it names ${provenance?.[1]}.`,
    );
  if (provenance[1] === reviewed.tag && provenance[2] !== reviewed.commit)
    throw new Error(
      `THIRD_PARTY_NOTICES.md pairs ${reviewed.tag} with commit ${provenance[2]}, but the reviewed ` +
        `release record has ${reviewed.commit}.`,
    );
}
