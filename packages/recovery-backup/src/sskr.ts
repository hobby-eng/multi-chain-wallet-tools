// The SSKR panel's shares, made and read by MnemoCode's WebAssembly: standard SSKR shares
// (Blockchain Commons, BCR-2020-011) of a BIP39 phrase's entropy, in groups, written as Compact UR
// (ur:sskr) or Bytewords (SplitShares.splitGroups), and the phrase that shares in any form restore
// (RestoredShares.restore). MnemoCode draws the split's randomness from the browser's
// crypto.getRandomValues; its shares are byte for byte those of the SSKR module that the page
// used before, for the same randomness (tests/sskr.test.ts).
import { mnemocode } from "./mnemocode-engine.js";
import { MnemoCodeInputAdmission } from "./mnemocode-input.js";
import { SskrGroupPolicy, type SskrGroupSpec } from "./sskr-groups.js";

export type { SskrGroupSpec } from "./sskr-groups.js";

/** The forms the panel writes shares in, as MnemoCode names them: Compact UR and Bytewords. */
export const SSKR_SHARE_FORMATS = Object.freeze(["ur", "words"] as const);
/** A form in which the SSKR panel writes shares. */
export type SskrShareFormat = (typeof SSKR_SHARE_FORMATS)[number];

/** The phrase that shares restore, and what MnemoCode says of the shares. */
export interface RestoredSskr {
  readonly phrase: string;
  /** Why the phrase is not checked by every share or by a digest, where it is not. */
  readonly warning: string | undefined;
}

/**
 * Shares of `phrase` in `groups`, `groupThreshold` of the groups needed, written in `format`,
 * group by group. The page admits the groups first (SskrGroupPolicy); MnemoCode refuses with
 * sskr.split.groups what SSKR's limits or its own rule refuse: a threshold of 1 only for a group of
 * one share.
 */
export function splitSskrShares(
  phrase: string,
  groupThreshold: number,
  groups: readonly SskrGroupSpec[],
  format: SskrShareFormat,
): string[] {
  if (!SSKR_SHARE_FORMATS.includes(format)) throw new TypeError("Choose a share form.");
  const policy = new SskrGroupPolicy(groupThreshold, groups);
  const packed = policy.pack();
  const numbers = Uint32Array.from(packed);
  try {
    using split = mnemocode().SplitShares.splitGroups(
      phrase,
      policy.groupThreshold,
      numbers,
      format,
    );
    return split.shares();
  } finally {
    packed.fill(0);
    numbers.fill(0);
  }
}

/**
 * The phrase that `shares` restore, each in any form MnemoCode reads. Text over MnemoCode's input
 * bound is refused first (wallet.mnemocode-input.too-large), as by the other MnemoCode entries:
 * MnemoCode's refusal of one long line takes time that grows with it, about 7 s for 1 MiB. The
 * largest share set, 16 groups of 16 shares of 32 bytes in Bytewords, is 58,879 characters with
 * its line breaks.
 */
export function restoreSskrShares(shares: readonly string[]): RestoredSskr {
  MnemoCodeInputAdmission.assertSize(shares.join("\n"), "SSKR input");
  using restored = mnemocode().RestoredShares.restore([...shares]);
  return { phrase: restored.phrase(), warning: restored.uncheckedNote() };
}
