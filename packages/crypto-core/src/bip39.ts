import { MnemonicInspection } from "./mnemonic-inspection.js";
export type { MnemonicDiagnostic } from "./mnemonic-inspection.js";
import { secureRandomBytes } from "./secure-random.js";
import { pbkdf2 } from "@noble/hashes/pbkdf2.js";
import { sha512 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { entropyToMnemonic, mnemonicToEntropy, validateMnemonic } from "@scure/bip39";
import { nfkd } from "./unicode-nfkd.js";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import {
  BIP39_WORD_COUNT_LIST,
  assertBip39WordCount,
  bip39EntropyBytes,
  isBip39WordCount,
  type Bip39WordCount,
  BIP39_SEED_BYTES,
  BIP39_SEED_ITERATIONS,
} from "./bip39-parameters.js";
import { MnemonicFingerprint } from "./mnemonic-fingerprint.js";
import { Bip39Input } from "./bip39-input.js";
import { ENGLISH_BIP39_WORDS } from "./bip39-word-reader.js";

function normalizeMnemonic(value: string): string {
  return Bip39Input.normalize(value);
}

/**
 * The English BIP39 phrase in `value`, normalized: NFKD, lower case, single spaces. Throws when the
 * word count is not one BIP39 allows, when a word is not in the list (naming its position, never
 * the word) or when the checksum fails.
 * @help concept-recovery-phrase
 */
export function assertValidMnemonic(value: string): string {
  const mnemonic = normalizeMnemonic(value);
  const words = mnemonic.length === 0 ? [] : mnemonic.split(" ");
  if (!isBip39WordCount(words.length)) {
    throw new Error(`Enter exactly ${BIP39_WORD_COUNT_LIST} BIP39 English words.`);
  }
  if (!validateMnemonic(mnemonic, wordlist)) {
    // The message names the position of an unknown word, never the word itself: a mistyped
    // word is close to a secret one, and this text is shown openly. The candidate-scan
    // export boundary replaces this error with fixed text before reporting it.
    const unknown = words.findIndex((word) => ENGLISH_BIP39_WORDS.exactIndex(word) === undefined);
    if (unknown >= 0) {
      throw new Error(`Invalid BIP39 mnemonic: word ${unknown + 1} is not an English BIP39 word.`);
    }
    throw new Error("Invalid BIP39 mnemonic: check the word order and checksum.");
  }
  return mnemonic;
}

/**
 * BIP39's seed: PBKDF2-HMAC-SHA512 of the phrase, salted with "mnemonic" and the passphrase, 2048
 * rounds. Both are normalized by the Deriver's own NFKD of Unicode 18.0.0, which MHFE's
 * specification pins, never by the browser's, whose Unicode version varies.
 * @help standard-bip39
 */
export function mnemonicToSeed(mnemonic: string, passphrase = ""): Uint8Array {
  const password = utf8ToBytes(nfkd(assertValidMnemonic(mnemonic)));
  const salt = utf8ToBytes(`mnemonic${nfkd(passphrase)}`);
  try {
    return pbkdf2(sha512, password, salt, { c: BIP39_SEED_ITERATIONS, dkLen: BIP39_SEED_BYTES });
  } finally {
    password.fill(0);
    salt.fill(0);
  }
}

/**
 * A new English BIP39 phrase of `wordCount` words from the browser's CSPRNG. Throws when
 * `wordCount` is not 12, 15, 18, 21 or 24.
 * @help concept-recovery-phrase-what
 */
export function generateMnemonic(wordCount: Bip39WordCount): string {
  assertBip39WordCount(wordCount);
  const entropy = secureRandomBytes(bip39EntropyBytes(wordCount));
  try {
    return entropyToMnemonic(entropy, wordlist);
  } finally {
    entropy.fill(0);
  }
}

/**
 * The English BIP39 phrase that encodes `entropy`. Throws when the entropy is not 16, 20, 24, 28 or
 * 32 bytes.
 */
export function entropyToEnglishMnemonic(entropy: Uint8Array): string {
  return entropyToMnemonic(entropy, wordlist);
}

/**
 * The entropy that the English BIP39 phrase `value` encodes, which the caller wipes. Throws as
 * assertValidMnemonic does.
 */
export function englishMnemonicToEntropy(value: string): Uint8Array {
  return mnemonicToEntropy(assertValidMnemonic(value), wordlist);
}

/** Inspect bounded phrase input; dispose the returned owner after its synchronous presentation. */
export const diagnoseMnemonic = MnemonicInspection.inspect.bind(MnemonicInspection);

/** Borrow the seed to compute its BIP32 master fingerprint; the temporary SDK node is wiped. */
export const masterFingerprintFromSeed = MnemonicFingerprint.fromSeed.bind(MnemonicFingerprint);
