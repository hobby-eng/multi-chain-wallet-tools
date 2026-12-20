import { textLines } from "@ckd/core/text-lines.js";
import type { RecoveryInputMode, RecoverySeedInput } from "./types.js";
import type { RecoveryInputSnapshot } from "./view.js";

/** The fields of the form that hold the phrases and passphrases typed by hand. */
export type TypedSeedFields = Pick<
  RecoveryInputSnapshot,
  "singleMnemonic" | "singlePassphrase" | "batchMnemonics" | "batchPassphrases"
>;

/** A phrase typed by hand with its passphrase, and in Batch mode the line it was typed on. */
export interface TypedSeed {
  readonly line?: number;
  readonly mnemonic: string;
  readonly passphrase: string;
}

/**
 * The phrases typed by hand, each with its passphrase: the one parser of the seed fields, for the
 * scan of one coin and for the search across coins alike. Single mode reads its whole field as one
 * phrase with the one passphrase, so that a phrase wrapped over lines or set off by blank lines
 * stays one wallet. Only Batch mode pairs lines: each non-empty phrase line with the passphrase
 * line of the same number. The lines read are emptied once the seeds hold them.
 */
export function typedSeeds(snapshot: TypedSeedFields, inputMode: RecoveryInputMode): TypedSeed[] {
  if (inputMode === "single")
    return [{ mnemonic: snapshot.singleMnemonic, passphrase: snapshot.singlePassphrase }];
  const phrases = textLines(snapshot.batchMnemonics);
  const passphrases = textLines(snapshot.batchPassphrases);
  try {
    return phrases.flatMap((mnemonic, index) =>
      mnemonic.trim() ? [{ line: index + 1, mnemonic, passphrase: passphrases[index] ?? "" }] : [],
    );
  } finally {
    phrases.fill("");
    passphrases.fill("");
  }
}

/**
 * The candidates of a search across coins typed by hand: the typed seeds that hold a phrase. They
 * are not checked here; the search reports an invalid one and goes on with the others.
 */
export function typedCandidates(
  snapshot: TypedSeedFields,
  inputMode: RecoveryInputMode,
): RecoverySeedInput[] {
  return typedSeeds(snapshot, inputMode).flatMap(({ line, mnemonic, passphrase }) =>
    mnemonic.trim()
      ? [
          {
            id: `candidate-${line ?? 1}`,
            label: line === undefined ? "Candidate" : `Candidate · source line ${line}`,
            mnemonic,
            passphrase,
          },
        ]
      : [],
  );
}
