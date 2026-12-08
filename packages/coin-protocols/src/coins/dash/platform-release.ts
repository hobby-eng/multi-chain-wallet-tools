/**
 * The Dash Platform release whose official code the Deriver's Dash Identity registration profile
 * and its Dash Orchard implementation were last compared with: the Platform Wallet's default
 * Identity keys (their path, purposes and security levels) and the dashified Orchard tag it
 * builds. It moves only after that comparison, never with the pinned Evo SDK alone.
 *
 * The tag and the commit it names in dashpay/platform are one record and move together:
 * tooling/dash-platform-records.mjs refuses a reference that cites the tag with another commit,
 * and SDK provenance that pairs the same tag with another commit. It imports nothing, so that the
 * build's artifact checks can read it.
 */
export const DASH_PLATFORM_REVIEWED_RELEASE = {
  tag: "v5.1.1",
  commit: "e7af551dec01c30683dfd231822d5c350628a95f",
} as const;

/**
 * The name under which the Deriver shows the Platform Wallet's default Identity keys. Deliberate
 * copy of DASH_PLATFORM_REVIEWED_RELEASE's tag in one literal: the Deriver's artifact check finds this
 * text in the built page, where the bundler leaves a template unfolded. dash-identity.test.ts keeps
 * both in step.
 */
export const DASH_IDENTITY_STANDARD_PROFILE_NAME = "Official Platform Wallet v5.1.1 · 4 ECDSA keys";
