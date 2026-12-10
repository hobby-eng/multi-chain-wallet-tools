// The way through the Deriver that MnemoCode's sheet for heirs prints: where to get the page, and
// its tabs, fields and buttons by their names. It is made from the build's facts, so that each
// edition names its own release repository. No DOM: the heirs section passes BUILD_INFO.
import type { BUILD_INFO } from "@ckd/build-info";
import type { HeirRoute } from "@ckd/recovery-backup/mnemocode-heirs.js";
import { LAST_WORD_TEXTS, Masking } from "@ckd/recovery-backup/mnemocode-facts.js";
import { REPAIR_WORD_TEXTS, repairWordsLabel } from "@ckd/recovery-backup/mnemocode-repair.js";
import { MNEMOCODE_MODE_HELP } from "./recovery-mnemocode-help.js";

/** The facts of the build that the route names. */
export type HeirRouteBuild = Pick<typeof BUILD_INFO, "version" | "edition" | "releaseRepository">;

/**
 * The Decode tab's modes as its selector names them, without the "·" between the two parts, which
 * the sheet's font does not hold.
 */
function decodeModeLabel(mode: Parameters<HeirRoute["decode"]>[0]): string {
  return `"${MNEMOCODE_MODE_HELP[mode].title.replaceAll(" · ", ", ")}"`;
}

/** The Decode tab's question for the words of the phrase, as its label reads (index.html). */
export const DECODE_WORDS_QUESTION = "How many words does the seed phrase have?";

/** Where MnemoCode puts ", then" and the dates, or nothing when no dates are asked. */
const DATES = "{dates}";

/** The Original Seedshift's last word, typed after the dates. */
function typedWord(mode: Parameters<HeirRoute["decode"]>[0]): string {
  return Masking.of(mode).namesLastWord ? `, and "${LAST_WORD_TEXTS.question}"` : "";
}

/** What is typed with the backup: the Original Seedshift's last word too. */
function typed(mode: Parameters<HeirRoute["decode"]>[0], backup: string): string {
  return `${backup}${DATES}${typedWord(mode)}`;
}

/** The Restore tab's answer to whether and which Seedshift was used, as its choices read. */
function restoreModeAnswer(mode: Parameters<HeirRoute["restore"]>[0]): string {
  return mode === "direct" ? "No" : MNEMOCODE_MODE_HELP[mode].title;
}

/**
 * The way through this page, as an heir finds it. The repository is named as owner/name, without
 * a web address, which an offline page does not hold.
 */
export function deriverHeirRoute(build: HeirRouteBuild): HeirRoute {
  return {
    subtitle: `Made with the Wallet Key Derivation Tool ${build.version}, ${build.edition}, free and offline.`,
    address: build.releaseRepository,
    start: [
      `On a computer you trust, find ${build.releaseRepository} on GitHub, download the Wallet Key Derivation Tool of the ${build.edition} from its Releases, and check it as its README says.`,
      "Go offline, then open the downloaded file in a web browser.",
    ],
    decode(mode, words, repair) {
      const repaired =
        repair === undefined
          ? ""
          : `, and to "${REPAIR_WORD_TEXTS.read}" choose "${repairWordsLabel(repair)}"`;
      return [
        `Open "Recover & Back Up", then "MnemoCode" and its "Decode" tab. As the transformation mode choose ${decodeModeLabel(mode)}, to "${DECODE_WORDS_QUESTION}" choose "${words} words"${repaired}.`,
        `Type ${typed(mode, "the backup")}, and press "Restore phrase". The page shows the seed phrase.`,
      ];
    },
    restore(mode, threshold) {
      return [
        `Open "Recover & Back Up", then "MnemoCode" and its "Restore" tab. To "Was Seedshift used before it was split?" answer "${restoreModeAnswer(mode)}".`,
        `Type ${typed(mode, `any ${threshold} shares, one per line`)}, and press "Restore phrase". The page shows the seed phrase.`,
      ];
    },
    pattern(mode) {
      return [
        `Open "Recover & Back Up", "MnemoCode", "Decode"; choose ${decodeModeLabel(mode)}.`,
        `Open the pattern's PDF ("Open a cross-stitch pattern (PDF)") or type its legend${DATES}${typedWord(mode)}, then press "Restore phrase".`,
      ];
    },
    patternShares(mode, threshold) {
      return [
        `Open "Recover & Back Up", "MnemoCode", "Restore"; answer "${restoreModeAnswer(mode)}".`,
        `Open any ${threshold} patterns' PDFs ("From files or a folder") or type their legends, one per line${DATES}${typedWord(mode)}, then press "Restore phrase".`,
      ];
    },
    dateDigitHelp:
      'If a digit of a date is unclear, MnemoCode\'s "Forgotten" tab tries every possibility.',
  };
}
