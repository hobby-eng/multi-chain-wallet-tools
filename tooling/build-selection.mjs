// The coins and features of a selective build, as the build script of its tool reads them: the one
// dispatch between the Deriver's parser and the other tools' that the profile builder and the
// guide's examples share.
import { profileToolIds } from "./build-profiles.mjs";
import { parseKeyDerivationFeatures } from "./key-derivation-features.mjs";
import { parseToolFeatureOptions } from "./tool-feature-options.mjs";

/**
 * The coins and features that the build script of `toolId` selects for `profile` from the command
 * line `args`. Throws as that script would on starting, before it writes anything.
 */
export function parseBuildSelection(toolId, profile, args) {
  return toolId === "key-derivation"
    ? parseKeyDerivationFeatures(profile, args)
    : parseToolFeatureOptions(toolId, profile, args);
}

/**
 * Refuses the selection `args` of `toolId` unless each of `profiles` that builds the tool allows it,
 * naming the first profile that does not. Each build script admits its selection only when it
 * starts, so without this a refusal in a later profile came after an earlier profile's page was
 * written (AUD-042-BLD002).
 */
export function admitProfileSelections(toolId, profiles, args) {
  for (const profile of profiles) {
    if (!profileToolIds(profile).includes(toolId)) continue;
    try {
      parseBuildSelection(toolId, profile, args);
    } catch (cause) {
      throw new Error(`Profile ${profile.id}: ${cause.message}`, { cause });
    }
  }
}
