// Stand-in for type checking and tests. The build replaces this module with one that gives
// Re-encode its share path only where MnemoCode's shares are built, MnemoCode with SSKR, and none
// otherwise (apps/key-derivation/scripts/build-key-derivation-html.mjs).
import { ReEncodeShares } from "./recovery-mnemocode-reencode-shares.js";

export const reEncodeShares: typeof ReEncodeShares | undefined = ReEncodeShares;
