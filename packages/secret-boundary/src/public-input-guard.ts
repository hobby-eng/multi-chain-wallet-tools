import { nonEmptyLines } from "@ckd/core/text-lines.js";
import { BIP39_WORD_COUNTS, isBip39WordCount } from "@ckd/core/bip39-parameters.js";
import { PrivateMaterialError } from "./private-material-error.js";
import { base58 } from "@scure/base";
import { wordlist as czechWordlist } from "@scure/bip39/wordlists/czech.js";
import { wordlist as englishWordlist } from "@scure/bip39/wordlists/english.js";
import { wordlist as frenchWordlist } from "@scure/bip39/wordlists/french.js";
import { wordlist as italianWordlist } from "@scure/bip39/wordlists/italian.js";
import { wordlist as japaneseWordlist } from "@scure/bip39/wordlists/japanese.js";
import { wordlist as koreanWordlist } from "@scure/bip39/wordlists/korean.js";
import { wordlist as portugueseWordlist } from "@scure/bip39/wordlists/portuguese.js";
import { wordlist as simplifiedChineseWordlist } from "@scure/bip39/wordlists/simplified-chinese.js";
import { wordlist as spanishWordlist } from "@scure/bip39/wordlists/spanish.js";
import { wordlist as traditionalChineseWordlist } from "@scure/bip39/wordlists/traditional-chinese.js";
import { hexToBytes, wipe } from "@ckd/core/crypto.js";
import { decodeRippleBase58Check } from "@ckd/core/ripple-base58check.js";
import { hasStrKeySecretSeedShape } from "@ckd/core/strkey.js";
import {
  base58Part,
  compactText,
  confirmsBase58Key,
  ED25519_KEYPAIR_BYTES,
  hexLineDigits,
  holdsKeyFile,
  isBase58KeyLength,
  isCborKeyHex,
  isEd25519Keypair,
  isExtendedEd25519Hex,
  looksLikeDerPrivateKey,
  startsWithSecretKeyPrefix,
} from "./key-forms.js";
import {
  containsSplitBase58Key,
  containsSplitHexKey,
  publicExtendedKeyLines,
  startsSecretKey,
} from "./split-secrets.js";

const RAW_SECRET_PATTERN = /^(?:0x)?[0-9a-f]{64}$/iu;

/**
 * Whether `value`, without white space at its ends, is written as a raw 32-byte private key: 64 hex
 * digits, with or without 0x. A transaction ID or a hash has the same form, so a page that refuses
 * one may say how to write a hash instead.
 */
export function isRawPrivateKeyHex(value: string): boolean {
  return RAW_SECRET_PATTERN.test(value.trim());
}
/**
 * An extended private key, alone or inside text: a private prefix of BIP32 and SLIP-132 in its exact
 * letter case (xprv, yprv, zprv, tprv, uprv, vprv and the multisig Yprv, Zprv, Uprv, Vprv), then at
 * least 41 more base58 characters. Addresses may start with the same letters in another case
 * ("TPRV…", "XprV…"), and a base58 address of the coins the tools look up has at most 44 characters
 * (Solana's), so 45 or more is never one; a full key has 111. The shorter start of a key holds no
 * byte of its private key, only the version, depth, fingerprint, child number and chain code.
 */
const EXTENDED_PRIVATE_PATTERN =
  /(?:^|[^A-Za-z0-9])(?:[xyztuv]prv|[YZUV]prv)[1-9A-HJ-NP-Za-km-z]{41,}/u;
const PRIVATE_LABEL_PATTERN =
  /(?:^|[{"'\s])(?:private[\s_-]*key|spending[\s_-]*key|mnemonic|seed[\s_-]*phrase|recovery[\s_-]*phrase|xprv)["']?\s*[:=]/iu;
/**
 * A WIF key of any version, whatever its checksum: a WIF's 51 (uncompressed) or 52 (compressed)
 * characters, or one character more or less, read without white space and hyphens, of letters and
 * digits in either case, so that a key copied by hand with a character that base58 lacks (0 for o,
 * O for Q, I or l for 1) or in lower case is refused too. A key with a typo, or one character lost
 * or added, is just as secret, and no public input of the tools is 50 to 53 letters and digits so
 * read: base58 addresses have at most 35, EVM addresses 42, Identity IDs and Solana addresses 44,
 * Bech32 addresses of 20 bytes 46, XRP's X-addresses 47 and TON's addresses 48, and a DPNS name
 * that long is written name.dash.
 */
const WIF_SHAPE_PATTERN = /^[0-9A-Za-z]{50,53}$/u;
/**
 * A BIP38-encrypted private key, whatever its checksum: "6P" and 56 more characters, read without
 * white space and hyphens, of letters and digits in either case, a hand copy's typo or the key in
 * lower case included. Its passphrase guards it only as well as it resists a search, and no public
 * input of the tools is 58 letters and digits from "6P".
 */
const BIP38_SHAPE_PATTERN = /^6P[0-9A-Za-z]{56}$/iu;
/**
 * A codex32 record (BIP93), a seed or a share of one as the Deriver writes it, whatever its
 * checksum: "ms1", then at least 44 letters and digits (a threshold digit, the identifier, share
 * index, payload and checksum; 48 characters in all for a 16-byte seed), read without white space
 * and hyphens and in lower case, so that a hand copy's character outside the Bech32 alphabet (o or
 * O for 0, I for l, B for 8), or one character lost, is refused too. No public input of the tools
 * has that form: no route takes a Bech32 value of the prefix "ms", and no other value of 47 letters
 * and digits or more starts with "ms1". A DPNS name of that shape is written name.dash.
 */
const CODEX32_RECORD_PATTERN = /^ms1[0-9a-z]{44,}$/u;
/**
 * An Ed25519 secret key as wallets write it in base58: the 32-byte private key and the 32-byte
 * public key, 64 bytes, bare (a Solana keypair) or after "ed25519:" (a NEAR secret key), spaces
 * allowed after the colon. Base58 of 64 bytes is 86 to 88 characters; no public input of the tools
 * is 64 bytes of base58.
 */
const ED25519_KEYPAIR_PATTERN = /^(?:ed25519:\s*)?([1-9A-HJ-NP-Za-km-z]{80,90})$/u;
/** The same keypair as a JSON array of its 64 byte values, as the Solana CLI saves a keypair file. */
const KEYPAIR_ARRAY_PATTERN = new RegExp(
  `^\\[\\s*\\d{1,3}(?:\\s*,\\s*\\d{1,3}){${ED25519_KEYPAIR_BYTES - 1}}\\s*\\]$`,
  "u",
);
const BYTE_MAX = 0xff;
/**
 * The same 64-byte keypair in hex, the 32-byte seed then its public key, as wallets write a "64-byte
 * secret key" (TON's tools among them). Other values of 64 bytes in hex are public input (Dash's
 * Orchard incoming viewing key), so the value is refused only when its second half is the Ed25519
 * public key of its first half.
 */
const KEYPAIR_HEX_PATTERN = /^(?:0x)?([0-9a-f]{128})$/iu;
/**
 * The XRP Ledger's family seed ("s…"): Base58Check in Ripple's alphabet of a version and 16 seed
 * bytes. The version is 0x21 for a secp256k1 seed and 01 E1 4B for an Ed25519 seed ("sEd…"). Its
 * checksum is required, since short base58 words that start with "s" may be names.
 */
const FAMILY_SEED_VERSIONS = [[0x21], [0x01, 0xe1, 0x4b]] as const;
const FAMILY_SEED_BYTES = 16;
const FAMILY_SEED_PATTERN = /^s[1-9A-HJ-NP-Za-km-z]{24,34}$/u;
/**
 * The refusal of lines of hex that hold a key's digits (split-secrets.ts). It names no lookup type,
 * since every connected input shares it; the Viewer's Dash types add how a DPNS name is written.
 */
export const SPLIT_KEY_MESSAGE =
  "Lines made only of hex digits (0-9 and a-f), consecutive or around single other lines, hold as many digits as a key, as a private or viewing key wrapped over lines would, so they were erased without a network request. Enter a viewing key on one line, and look up other values in smaller batches.";
const SHORTEST_PHRASE_WORDS = BIP39_WORD_COUNTS[0];
const LONGEST_PHRASE_WORDS = Math.max(...BIP39_WORD_COUNTS);
/** Every word has at least one letter (the Chinese lists use single characters). */
const SHORTEST_PHRASE_LETTERS = SHORTEST_PHRASE_WORDS;
/**
 * Characters a person may put between the words of a phrase instead of spaces. Joined with one of
 * them, or with nothing at all, a phrase can pass as a DPNS name, which an Identity lookup sends to
 * the provider (AUD-019-SEC001).
 */
const WORD_SEPARATORS = /[\s,;:._\-/\\|+]+/gu;
const BIP39_WORDLISTS = [
  czechWordlist,
  englishWordlist,
  frenchWordlist,
  italianWordlist,
  japaneseWordlist,
  koreanWordlist,
  portugueseWordlist,
  simplifiedChineseWordlist,
  spanishWordlist,
  traditionalChineseWordlist,
] as const;

export { PrivateMaterialError };

function looksLikeMnemonic(value: string): boolean {
  const words = value.normalize("NFKD").trim().split(/\s+/u);
  return isBip39WordCount(words.length) && words.every((word) => /^[\p{L}]+$/u.test(word));
}

/** Each wordlist as a set, with the length of its longest word, for the joined-phrase checks. */
const BIP39_WORD_SETS = BIP39_WORDLISTS.map((wordlist) => {
  const words = wordlist.map((word) => word.normalize("NFKD"));
  return {
    words: new Set(words),
    longestWord: Math.max(...words.map((word) => word.length)),
  };
});

function isPhraseLength(count: number): boolean {
  return isBip39WordCount(count);
}

/**
 * A phrase whose words are joined by punctuation instead of spaces, such as
 * "zoo-zoo-…-wrong": the separated parts are a phrase's number of words from one BIP39 list.
 */
function looksLikeSeparatedPhrase(value: string): boolean {
  const parts = value.normalize("NFKD").toLowerCase().split(WORD_SEPARATORS).filter(Boolean);
  if (!isPhraseLength(parts.length)) return false;
  return BIP39_WORD_SETS.some(({ words }) => parts.every((part) => words.has(part)));
}

/**
 * Whether `text` can be cut into a phrase's number of words from one list, from `start` on.
 * `failed` remembers the positions and word counts already known to lead nowhere, so that the
 * search stays small even where words are prefixes of other words ("act", "action").
 */
function splitsIntoPhrase(
  text: string,
  { words, longestWord }: (typeof BIP39_WORD_SETS)[number],
  start = 0,
  count = 0,
  failed = new Set<string>(),
): boolean {
  if (start === text.length) return isPhraseLength(count);
  if (count === LONGEST_PHRASE_WORDS || failed.has(`${start}:${count}`)) return false;
  for (let end = start + 1; end <= Math.min(text.length, start + longestWord); end += 1) {
    if (
      words.has(text.slice(start, end)) &&
      splitsIntoPhrase(text, { words, longestWord }, end, count + 1, failed)
    )
      return true;
  }
  failed.add(`${start}:${count}`);
  return false;
}

/**
 * Twelve or more words of one BIP39 list in a row, across lines and separators: a phrase pasted
 * into a batch, one word per line or several per line. No checksum is required, because a phrase
 * with a typo is just as secret, and a single word on its own line would pass as a DPNS name.
 */
function containsPhraseRun(value: string): boolean {
  const tokens = value.normalize("NFKD").toLowerCase().split(WORD_SEPARATORS).filter(Boolean);
  return BIP39_WORD_SETS.some(({ words }) => {
    let run = 0;
    for (const token of tokens) {
      run = words.has(token) ? run + 1 : 0;
      if (run >= SHORTEST_PHRASE_WORDS) return true;
    }
    return false;
  });
}

/** A phrase written without any separator, such as "zoozoo…wrong". */
function looksLikeUnseparatedPhrase(value: string): boolean {
  const text = value.normalize("NFKD").toLowerCase();
  if (!/^\p{L}+$/u.test(text)) return false;
  return BIP39_WORD_SETS.some(
    (list) =>
      text.length >= SHORTEST_PHRASE_LETTERS &&
      text.length <= LONGEST_PHRASE_WORDS * list.longestWord &&
      splitsIntoPhrase(text, list),
  );
}

function looksLikeEd25519Keypair(value: string): boolean {
  const body = ED25519_KEYPAIR_PATTERN.exec(value)?.[1];
  if (body === undefined) return false;
  let decoded: Uint8Array | undefined;
  try {
    decoded = base58.decode(body);
    return decoded.length === ED25519_KEYPAIR_BYTES;
  } catch {
    return false;
  } finally {
    wipe(decoded);
  }
}

function looksLikeKeypairArray(value: string): boolean {
  return (
    KEYPAIR_ARRAY_PATTERN.test(value) &&
    (value.match(/\d+/gu) ?? []).every((byte) => Number(byte) <= BYTE_MAX)
  );
}

function looksLikeKeypairHex(value: string): boolean {
  const body = KEYPAIR_HEX_PATTERN.exec(value)?.[1];
  if (body === undefined) return false;
  let bytes: Uint8Array | undefined;
  try {
    bytes = hexToBytes(body.toLowerCase());
    return isEd25519Keypair(bytes);
  } catch {
    return false;
  } finally {
    wipe(bytes);
  }
}

function looksLikeFamilySeed(value: string): boolean {
  if (!FAMILY_SEED_PATTERN.test(value)) return false;
  const payload = decodeRippleBase58Check(value);
  if (payload === null) return false;
  try {
    return FAMILY_SEED_VERSIONS.some(
      (version) =>
        payload.length === version.length + FAMILY_SEED_BYTES &&
        version.every((byte, at) => payload[at] === byte),
    );
  } finally {
    wipe(payload);
  }
}

/**
 * Whether `input`, one trimmed value, holds private material: a raw, extended or labelled private
 * key, a PEM private key, a phrase spaced, joined or run together, an Ed25519 secret key, a private
 * key in DER; and, read without white space and hyphens, the shape of a WIF, a BIP38 key, a StrKey
 * secret seed or a codex32 record whatever its checksum, a family seed, a secret key with a known
 * Bech32 prefix (startsWithSecretKeyPrefix), a key file's signing key (holdsKeyFile), a key's CBOR
 * or a BIP32-Ed25519 extended private key in hex (isCborKeyHex, isExtendedEd25519Hex), or a WIF, a
 * BIP38 key, an extended private key or an Ed25519 keypair that a check confirms. `shapes` false leaves out the checks of a key's shape alone, for a line of
 * a public extended key (publicExtendedKeyLines).
 */
function holdsPrivateMaterial(input: string, shapes: boolean): boolean {
  const compact = compactText(input);
  return (
    RAW_SECRET_PATTERN.test(input) ||
    EXTENDED_PRIVATE_PATTERN.test(input) ||
    PRIVATE_LABEL_PATTERN.test(input) ||
    /-----BEGIN [^-]*PRIVATE KEY-----/iu.test(input) ||
    looksLikeMnemonic(input) ||
    looksLikeSeparatedPhrase(input) ||
    looksLikeUnseparatedPhrase(input) ||
    (shapes &&
      (WIF_SHAPE_PATTERN.test(compact) ||
        BIP38_SHAPE_PATTERN.test(compact) ||
        // A StrKey secret seed (S…) as Stellar wallets show it; no public input of the tools has
        // its shape, since a Stellar account ID starts with "G".
        hasStrKeySecretSeedShape(compact) ||
        CODEX32_RECORD_PATTERN.test(compact.toLowerCase()) ||
        looksLikeEd25519Keypair(input))) ||
    looksLikeKeypairArray(input) ||
    looksLikeKeypairHex(input) ||
    looksLikeDerPrivateKey(input) ||
    looksLikeFamilySeed(compact) ||
    startsWithSecretKeyPrefix(compact) ||
    holdsKeyFile(input) ||
    isPrivateHex(hexLineDigits(input)) ||
    isBase58Key(compact)
  );
}

/** Whether `hex`, a line's hex digits, is a key's CBOR or a BIP32-Ed25519 extended private key. */
function isPrivateHex(hex: string | undefined): boolean {
  return hex !== undefined && (isCborKeyHex(hex) || isExtendedEd25519Hex(hex));
}

/**
 * Whether `value`, read without white space and hyphens, is a base58 key that a check confirms
 * (confirmsBase58Key): an extended private key of a version that EXTENDED_PRIVATE_PATTERN does not
 * name, such as Dogecoin's dgpv, or a WIF or a BIP38 key written in groups.
 */
function isBase58Key(value: string): boolean {
  const part = base58Part(value);
  return part !== undefined && isBase58KeyLength(part.length) && confirmsBase58Key(part);
}

/**
 * Refuses `value`, one typed lookup value, that holds private material (holdsPrivateMaterial) as
 * PrivateMaterialError. An empty value is refused with a request for one.
 */
export function assertPublicLookupInput(value: string): void {
  const input = value.trim();
  if (input.length === 0)
    throw new Error("Enter a public address, Identity identifier, or public key.");
  if (holdsPrivateMaterial(input, true)) throw new PrivateMaterialError();
}

/**
 * The most non-empty lines and characters of a text that a connected tool screens as a whole
 * (assertPublicBatchLookupInput). The joins over lines read every line, so a tool refuses a longer
 * text before the screen runs, with a message that repeats none of it, and a lookup or a keystroke
 * costs at most the screen of this much (CORE-50).
 */
export const SCREENED_TEXT_MAX_LINES = 200;
/** The most characters of a text that a connected tool screens for private material. */
export const SCREENED_TEXT_MAX_CHARACTERS = 65_536;

/** Whether `text` holds more characters or non-empty lines than a screened text may. */
export function exceedsScreenedText(text: string): boolean {
  return (
    text.length > SCREENED_TEXT_MAX_CHARACTERS ||
    nonEmptyLines(text).length > SCREENED_TEXT_MAX_LINES
  );
}

/**
 * Refuses a batch, one value per line, that holds private material (PrivateMaterialError): on a line
 * (holdsPrivateMaterial; the lines of a wrapped public extended key keep their shape), as a phrase
 * across lines, or as a key split over lines (split-secrets.ts). Its caller refuses a text that
 * exceedsScreenedText first.
 */
export function assertPublicBatchLookupInput(value: string): void {
  const lines = nonEmptyLines(value);
  const publicKeyLines = publicExtendedKeyLines(lines);
  lines.forEach((line, at) => {
    if (holdsPrivateMaterial(line, !publicKeyLines.has(at))) throw new PrivateMaterialError();
  });
  if (containsPhraseRun(value)) throw new PrivateMaterialError();
  if (containsSplitHexKey(lines)) throw new PrivateMaterialError(SPLIT_KEY_MESSAGE);
  if (containsSplitBase58Key(lines) || startsSecretKey(lines)) throw new PrivateMaterialError();
}
