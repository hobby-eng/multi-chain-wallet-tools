import { textLines } from "@ckd/core/text-lines.js";
import type { RecoveryInputMode, RecoverySeedInput } from "./types.js";
import type { RecoveryInputSnapshot } from "./view.js";

/**
 * The candidates typed by hand, one per non-empty line, each with its passphrase line: one phrase
 * and its passphrase in single mode. The lines read are emptied once the inputs hold them.
 */
export function typedCandidates(
  snapshot: RecoveryInputSnapshot,
  inputMode: RecoveryInputMode,
): RecoverySeedInput[] {
  const phrases = textLines(
    inputMode === "single" ? snapshot.singleMnemonic : snapshot.batchMnemonics,
  );
  const passwords =
    inputMode === "single" ? [snapshot.singlePassphrase] : textLines(snapshot.batchPassphrases);
  const inputs = phrases.flatMap((mnemonic, line) =>
    mnemonic.trim()
      ? [
          {
            id: `candidate-${line + 1}`,
            label: `Candidate · source line ${line + 1}`,
            mnemonic,
            passphrase: passwords[line] ?? "",
          },
        ]
      : [],
  );
  phrases.fill("");
  passwords.fill("");
  return inputs;
}
