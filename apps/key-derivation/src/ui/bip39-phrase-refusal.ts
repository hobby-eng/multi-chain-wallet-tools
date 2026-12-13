import { diagnoseMnemonic } from "@ckd/core/bip39.js";
import { BIP39_WORD_COUNT_LIST, isBip39WordCount } from "@ckd/core/bip39-parameters.js";
import { ENGLISH_BIP39_WORDS } from "@ckd/core/bip39-word-reader.js";
import { ErrorCatalog } from "@ckd/core/error-catalog.js";

const REASONS = ["empty", "count", "word", "checksum"] as const;
type Reason = (typeof REASONS)[number];

/** Why a phrase has no BIP39 seed; no text repeats or names a word of the phrase. */
const ERRORS = new ErrorCatalog("wallet.phrase", {
  empty: () => "Enter the BIP39 recovery phrase first.",
  count: () => `Enter exactly ${BIP39_WORD_COUNT_LIST} BIP39 English words.`,
  word: () =>
    "One or more words are not in the BIP39 English list: the Seed Diagnostic shows which.",
  checksum: () => "The BIP39 checksum of this phrase is invalid: check its words and their order.",
});

/**
 * Names the reason when a phrase has no BIP39 seed. The library's own refusal is plain text, which
 * the page does not show (DerivationErrorText), so a Derive with an empty, incomplete or
 * checksum-invalid phrase said only "Derivation failed." (R68 L-2).
 * @help concept-phrase-mistakes
 */
export class Bip39PhraseRefusal {
  /** The page's texts of these refusals, by code (DerivationErrorText). */
  static readonly MESSAGES: Readonly<Record<string, string>> = Object.freeze(
    Object.fromEntries(
      REASONS.map((reason) => {
        const failure = ERRORS.create(reason, []);
        return [failure.code, failure.message];
      }),
    ),
  );

  /**
   * `read`'s seed of `phrase`. A refusal of a phrase that has no BIP39 seed becomes the coded
   * refusal of its reason, with the library's refusal as its cause; any other failure stays.
   */
  static seed(phrase: string, read: () => Uint8Array): Uint8Array {
    try {
      return read();
    } catch (cause) {
      const reason = this.#reason(phrase);
      if (reason === undefined) throw cause;
      throw ERRORS.create(reason, [], { cause });
    }
  }

  static #reason(phrase: string): Reason | undefined {
    const count = ENGLISH_BIP39_WORDS.wordCount(phrase);
    // The diagnostic admits a bounded word count only: a count that no phrase has is named first.
    if (!isBip39WordCount(count)) return count === 0 ? "empty" : "count";
    using diagnostic = diagnoseMnemonic(phrase);
    if (!diagnostic.wordCountValid) return "count";
    if (!diagnostic.allWordsKnown) return "word";
    return diagnostic.checksumValid ? undefined : "checksum";
  }
}
