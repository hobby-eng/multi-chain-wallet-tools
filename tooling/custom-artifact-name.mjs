import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { sidecarPath } from "./page-sidecar.mjs";

/**
 * The most bytes of a name that a custom build writes, its page's checksum file's included: half of
 * the 255 that ext4, APFS and NTFS allow for one name, so that the folders above it still fit in the
 * 260 characters of a default Windows path.
 */
export const CUSTOM_ARTIFACT_NAME_BYTES = 128;
/** Hex digits of the selection's SHA-256 in a name: 48 bits, so that no two selections share one. */
const DIGEST_DIGITS = 12;

/**
 * The page that a custom build writes when it is given no --output: under
 * dist/custom-builds/<profile>/, named by the tool's `stem`, then the selection's coins and features
 * (`base` for none), shortened to fit CUSTOM_ARTIFACT_NAME_BYTES with the checksum file's suffix, and
 * a digest of the whole selection. The digest keeps apart two selections that differ only past the
 * shortened part (AUD-039-BLD001). The stem and the ids are ASCII, so a character is a byte.
 */
export function defaultCustomArtifact(root, profile, stem, { coins, selected }) {
  const digest = createHash("sha256")
    .update(JSON.stringify([stem, coins, selected]))
    .digest("hex")
    .slice(0, DIGEST_DIGITS);
  const ending = `_${digest}.html`;
  const room = CUSTOM_ARTIFACT_NAME_BYTES - Buffer.byteLength(sidecarPath(ending));
  const features = selected.length === 0 ? "base" : selected.join("_");
  const readable = `${stem}_${coins.join("-")}__${features}`.slice(0, room).replace(/[-_]+$/u, "");
  return resolve(root, "dist", "custom-builds", profile.id, `${readable}${ending}`);
}
