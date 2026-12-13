// The patterns of a phrase split into Shamir shares, as MnemoCode's `stitch --threshold --shares`
// makes them: each share's legend, concealed like every legend, each share's rows and how far it
// looks from the picture, and the Original Seedshift's word to remember. Encode's pipeline saves
// their files, each share's on its own.
import type {
  StitchedShares,
  StitchProgress,
  StitchShareSet,
} from "@ckd/recovery-backup/mnemocode-stitch.js";
import { appendRememberedWord } from "./recovery-mnemocode-results.js";
import {
  paragraph,
  renderSensitiveShares,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";

/** The status line while share patterns are made: the PDFs written, of all, and the time. */
export function stitchSharesLine({ made, total }: StitchProgress, elapsed: string): string {
  return made === 0
    ? `Making the share patterns · ${total} laid out, writing their PDFs · ${elapsed} elapsed`
    : `Making the share patterns · ${made} of ${total} PDFs written · ${elapsed} elapsed`;
}

/** How far a pattern is from its picture, as MnemoCode measures it. */
export function seenApart(difference: number): string {
  return `${difference.toFixed(1)} apart from the picture, seen from a little distance`;
}

/** Shows `patterns` under `result`, whose PDFs stay in `patterns` until the caller wipes them. */
export function showStitchShares(
  result: HTMLElement,
  context: RecoveryFeatureContext,
  patterns: StitchedShares,
  set: StitchShareSet,
): void {
  result.append(
    paragraph(
      `${set.count} patterns of ${patterns.width} by ${patterns.height} stitches, one for each share; any ${set.threshold} restore the phrase. Keep the patterns apart.`,
      "field-note",
    ),
    ...patterns.rows.map((rows, at) =>
      paragraph(
        `Share ${at + 1}: ${rows} rows · ${seenApart(patterns.seenDifferences[at] ?? 0)}.`,
        "field-note",
      ),
    ),
  );
  renderSensitiveShares(
    result,
    patterns.legends,
    context.writeClipboard,
    patterns.legends.map((_, at) => `Share ${at + 1} of ${set.count}, legend`),
    [],
    () => context.jobs.ready,
  );
  appendRememberedWord(
    result,
    patterns.originalLastWord,
    context.writeClipboard,
    () => context.jobs.ready,
  );
  result.append(
    paragraph(
      "Restore reads any of the share patterns' legends, from their PDFs through “From files or a folder”, from their QR codes, or as typed from each key, one per line.",
      "field-note",
    ),
  );
}
