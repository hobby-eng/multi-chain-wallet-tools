import { wordlist } from "@scure/bip39/wordlists/english.js";
import {
  assertValidMnemonic,
  englishMnemonicToEntropy,
  entropyToEnglishMnemonic,
} from "@ckd/core/bip39.js";
import { BIP39_ENTROPY_BYTES, BIP39_WORD_COUNTS } from "@ckd/core/bip39-parameters.js";
import { orList } from "@ckd/core/listing.js";

/** Standard SeedQR writes each word as its index in four decimal digits. */
const STANDARD_DIGITS_PER_WORD = 4;
/** SeedQR takes every BIP39 length: a standard payload of four digits a word, a compact one of the entropy. */
const STANDARD_PAYLOAD_LENGTHS: readonly number[] = BIP39_WORD_COUNTS.map(
  (words) => words * STANDARD_DIGITS_PER_WORD,
);

/**
 * Whether `bytes` have the size of a CompactSeedQR: the entropy of a BIP39 phrase. A QR code's
 * bytes are one only where they are its whole payload (seedQrOfQrCode).
 */
export function isCompactSeedQr(bytes: Uint8Array): boolean {
  return BIP39_ENTROPY_BYTES.includes(bytes.length);
}

/**
 * Whether `payload` has the form of a Standard SeedQR: only decimal digits, four for each word of
 * a BIP39 length. It says nothing of the words' checksum, which decoding checks.
 */
export function isStandardSeedQr(payload: string): boolean {
  return /^\d+$/u.test(payload) && STANDARD_PAYLOAD_LENGTHS.includes(payload.length);
}

/** SeedQR encodes every BIP39 phrase, so a valid one is all it needs. */
function assertSeedQrMnemonic(value: string): string {
  return assertValidMnemonic(value);
}

/**
 * The Standard SeedQR payload of a BIP39 phrase: each word's index as four decimal digits. Throws
 * as assertValidMnemonic does.
 */
export function encodeStandardSeedQr(value: string): string {
  return assertSeedQrMnemonic(value)
    .split(" ")
    .map((word) => {
      const index = wordlist.indexOf(word);
      if (index < 0) throw new Error(`Unknown BIP39 word: ${word}.`);
      return index.toString().padStart(4, "0");
    })
    .join("");
}

/**
 * The BIP39 phrase of a Standard SeedQR payload. Throws when it is not four digits for each word of
 * a BIP39 length, names an index past the list, or fails the BIP39 checksum.
 */
export function decodeStandardSeedQr(value: string): string {
  const payload = value.trim();
  if (!isStandardSeedQr(payload)) {
    throw new Error(
      `Standard SeedQR must contain exactly ${orList(STANDARD_PAYLOAD_LENGTHS)} decimal digits.`,
    );
  }
  const words: string[] = [];
  for (let offset = 0; offset < payload.length; offset += STANDARD_DIGITS_PER_WORD) {
    const index = Number(payload.slice(offset, offset + STANDARD_DIGITS_PER_WORD));
    const word = wordlist[index];
    if (word === undefined)
      throw new Error(`SeedQR word index ${index} is outside the BIP39 English list.`);
    words.push(word);
  }
  return assertSeedQrMnemonic(words.join(" "));
}

/**
 * The CompactSeedQR payload of a BIP39 phrase: its entropy, which the caller wipes. Throws as
 * assertValidMnemonic does.
 */
export function encodeCompactSeedQr(value: string): Uint8Array {
  const mnemonic = assertSeedQrMnemonic(value);
  return englishMnemonicToEntropy(mnemonic);
}

/**
 * The BIP39 phrase of a CompactSeedQR payload. Throws when it is not 16, 20, 24, 28 or 32 bytes.
 */
export function decodeCompactSeedQr(value: Uint8Array): string {
  if (!isCompactSeedQr(value)) {
    throw new Error(`CompactSeedQR must contain exactly ${orList(BIP39_ENTROPY_BYTES)} bytes.`);
  }
  return entropyToEnglishMnemonic(value);
}

/**
 * What a QR code reader gives of a code, as the page's QR image import does: its whole text, its
 * bytes where one byte-mode segment is the whole payload, and whether byte-mode data shares the
 * payload with other segments.
 */
export interface QrCodeContent {
  readonly text: string;
  readonly binaryData?: Uint8Array;
  readonly mixedSegments?: boolean;
}

/** The SeedQR payload a QR code holds: Standard's digits, or Compact's entropy, borrowed. */
export type SeedQrPayload =
  | { readonly format: "standard"; readonly digits: string }
  | { readonly format: "compact"; readonly entropy: Uint8Array };

const MIXED_SEGMENTS = "This QR code holds no SeedQR: it mixes raw bytes with other data.";

/**
 * The SeedQR payload that a QR code holds, or undefined where it holds none. Its whole text comes
 * first: a Standard SeedQR's digits are what every scanner reads, in whatever segments they were
 * written. Its bytes are a CompactSeedQR only where one byte segment is the whole payload, as
 * SeedSigner writes one, and never where they are a part of the digits (AUD-040-FUN001). The two
 * never meet: 16 to 32 bytes give at most 32 characters, and a Standard SeedQR has 48 digits or
 * more. Throws for bytes mixed with other data whose text is no Standard SeedQR.
 */
export function seedQrOfQrCode(code: QrCodeContent): SeedQrPayload | undefined {
  const text = code.text.trim();
  if (isStandardSeedQr(text)) return { format: "standard", digits: text };
  if (code.mixedSegments === true) throw new Error(MIXED_SEGMENTS);
  const bytes = code.binaryData;
  return bytes !== undefined && isCompactSeedQr(bytes)
    ? { format: "compact", entropy: bytes }
    : undefined;
}
