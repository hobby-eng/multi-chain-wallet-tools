// Stand-in for type checking and tests. The build replaces this module with one that gives the
// share tabs their hidden QR form only where MnemoCode is built too, and none otherwise
// (apps/key-derivation/scripts/build-key-derivation-html.mjs).
import {
  hiddenShareQrs as withMnemoCode,
  type HiddenShareQrsFeature,
} from "./recovery-hidden-share-qrs.js";

export const hiddenShareQrs: HiddenShareQrsFeature | undefined = withMnemoCode;
