// The text forms of private keys that the public-input guard confirms by a checksum, a key check or
// a prefix, and the reading of a pasted line that they share: its characters once the white space
// and hyphens that a person puts between a key's groups are removed. public-input-guard.ts applies
// them to one line, and split-secrets.ts to a key split over the lines of a batch.
import { base58 } from "@scure/base";
import { ed25519 } from "@noble/curves/ed25519.js";
import { equalBytes } from "@noble/curves/utils.js";
import { decodeBase58CheckPayload } from "@ckd/core/base58check-payload.js";
import { wipe } from "@ckd/core/crypto.js";

/** White space and hyphens, which a person puts between the groups of a key. */
const GROUP_SEPARATORS = /[\s-]+/gu;
/** Base58 characters only (Bitcoin's alphabet). */
const BASE58_TEXT = /^[1-9A-HJ-NP-Za-km-z]+$/u;
/** A line of only hex, once its white space and hyphens are removed, with or without 0x. */
const HEX_TEXT = /^(?:0x)?([0-9a-f]+)$/iu;
export const ED25519_KEYPAIR_BYTES = 64;
const ED25519_SEED_BYTES = 32;
/** The base58 lengths of an extended key (Base58Check of 78 bytes), with any leading zero bytes. */
const EXTENDED_KEY_LENGTHS = [110, 112] as const;
/**
 * The lengths of base58 text that can be a private key, and so are decoded, with any leading zero
 * bytes: a WIF's 49 to 52 characters (Base58Check of 33 or 34 bytes), a BIP38 key's 58 (39 bytes), an
 * Ed25519 keypair's 85 to 88 (64 bytes) and an extended key's (EXTENDED_KEY_LENGTHS).
 */
const BASE58_KEY_LENGTHS: readonly (readonly [number, number])[] = [
  [49, 52],
  [58, 58],
  [85, 88],
  EXTENDED_KEY_LENGTHS,
];
/** The shortest base58 text of an extended key, and its longest, the longest of every key form. */
export const [SHORTEST_EXTENDED_KEY, LONGEST_BASE58_KEY] = EXTENDED_KEY_LENGTHS;
/** A WIF's payload: a version byte and a 32-byte key, then 01 when the public key is compressed. */
const WIF_PAYLOAD_BYTES = 33;
/** A BIP38 key's payload: 01 42 (or 01 43 when EC-multiplied), a flag, an address hash, 32 bytes. */
const BIP38_PAYLOAD_BYTES = 39;
const BIP38_PREFIX = 0x01;
const BIP38_TYPES: ReadonlySet<number> = new Set([0x42, 0x43]);
/** An extended key's payload (BIP32): version, depth, fingerprint, child number, chain code, key. */
const EXTENDED_KEY_PAYLOAD_BYTES = 78;
/** Where an extended key's key field starts: 0x00 there holds a private key, 02 or 03 a public one. */
const EXTENDED_KEY_FIELD = 45;
const EXTENDED_PRIVATE_KEY_FIELD = 0x00;
const EXTENDED_PUBLIC_KEY_FIELDS: ReadonlySet<number> = new Set([0x02, 0x03]);
/**
 * A private key in DER, written in hex as wallets and SDKs export one (Hedera's): a PKCS#8
 * PrivateKeyInfo or a SEC1 ECPrivateKey, a SEQUENCE whose first element is the one-byte INTEGER
 * version 0 or 1, its length matching the text. A public key's DER (SubjectPublicKeyInfo) opens its
 * SEQUENCE with another SEQUENCE, so it passes. The SEQUENCE holds at least a 32-byte key.
 */
const DER_PRIVATE_KEY_PATTERN =
  /^(?:0x)?30(?:([0-7][0-9a-f])|81([0-9a-f]{2})|82([0-9a-f]{4}))(02010[01](?:[0-9a-f]{2})*)$/iu;
const DER_PRIVATE_KEY_SMALLEST_BODY = 3 + 32;
/**
 * The start of a spending key that the Deriver writes in Bech32, read without white space and
 * hyphens and in either letter case: Zcash's Sapling extended spending key
 * (secret-extended-key-main1…, -test1…) and Cardano's extended signing keys of CIP-5 (xsk1…,
 * root_xsk1…, acct_xsk1…, addr_xsk1…, stake_xsk1…). No public input of the tools starts so.
 */
export const SECRET_KEY_PREFIX = /^(?:secretextendedkey[a-z]*|(?:[a-z]+_)?xsk)1/iu;
/** Enough characters to hold the longest of those prefixes ("secretextendedkeyregtest1"). */
export const SECRET_PREFIX_CHARACTERS = 32;

/** `text` without the white space and hyphens between a key's groups. */
export function compactText(text: string): string {
  return text.replace(GROUP_SEPARATORS, "");
}

/**
 * The base58 characters of `line` without its white space, hyphens and a NEAR key's "ed25519:", or
 * undefined when other characters remain.
 */
export function base58Part(line: string): string | undefined {
  const part = compactText(line).replace(/^ed25519:/u, "");
  return BASE58_TEXT.test(part) ? part : undefined;
}

/** The hex digits of a line of hex (white space, hyphens and 0x aside), or undefined. */
export function hexLineDigits(line: string): string | undefined {
  return HEX_TEXT.exec(compactText(line))?.[1];
}

/** Whether `length` base58 characters can be a private key (BASE58_KEY_LENGTHS). */
export function isBase58KeyLength(length: number): boolean {
  return BASE58_KEY_LENGTHS.some(([shortest, longest]) => length >= shortest && length <= longest);
}

/** Whether `bytes` are an Ed25519 keypair: a 32-byte seed, then the public key of that seed. */
export function isEd25519Keypair(bytes: Uint8Array): boolean {
  if (bytes.length !== ED25519_KEYPAIR_BYTES) return false;
  let publicKey: Uint8Array | undefined;
  try {
    publicKey = ed25519.getPublicKey(bytes.subarray(0, ED25519_SEED_BYTES));
    return equalBytes(publicKey, bytes.subarray(ED25519_SEED_BYTES));
  } finally {
    wipe(publicKey);
  }
}

/** Whether `payload`, a Base58Check payload, is a private key's: a WIF, a BIP38 key, an xprv. */
function isPrivateKeyPayload(payload: Uint8Array): boolean {
  switch (payload.length) {
    case WIF_PAYLOAD_BYTES:
    case WIF_PAYLOAD_BYTES + 1:
      return true;
    case BIP38_PAYLOAD_BYTES:
      return payload[0] === BIP38_PREFIX && BIP38_TYPES.has(payload[1] ?? -1);
    case EXTENDED_KEY_PAYLOAD_BYTES:
      return payload[EXTENDED_KEY_FIELD] === EXTENDED_PRIVATE_KEY_FIELD;
    default:
      return false;
  }
}

/**
 * Whether `text`, base58, is a private key that a check confirms: a WIF of any version (Base58Check
 * of 33 or 34 bytes), a BIP38 key (Base58Check of 39 bytes from 01 42 or 01 43), an extended private
 * key of any version (Base58Check of 78 bytes whose key field holds a private key, as every private
 * version's does), or an Ed25519 keypair. Every array of decoded bytes that this module and
 * decodeBase58CheckPayload hold is wiped; @scure/base's own working arrays (the digits and the
 * value's 16-bit limbs) are left to the garbage collector, as the text itself is.
 */
export function confirmsBase58Key(text: string): boolean {
  const payload = decodeBase58CheckPayload(text, "base58");
  let bytes: Uint8Array | undefined;
  try {
    if (payload !== null && isPrivateKeyPayload(payload)) return true;
    bytes = base58.decode(text);
    return isEd25519Keypair(bytes);
  } finally {
    wipe(payload, bytes);
  }
}

/** Whether `text`, base58, is a public extended key (Base58Check of 78 bytes holding 02 or 03 key). */
export function isPublicExtendedKey(text: string): boolean {
  const payload = decodeBase58CheckPayload(text, "base58");
  try {
    return (
      payload?.length === EXTENDED_KEY_PAYLOAD_BYTES &&
      EXTENDED_PUBLIC_KEY_FIELDS.has(payload[EXTENDED_KEY_FIELD] ?? -1)
    );
  } finally {
    wipe(payload);
  }
}

/** Whether `value` is a private key in DER, in hex (DER_PRIVATE_KEY_PATTERN). */
export function looksLikeDerPrivateKey(value: string): boolean {
  const match = DER_PRIVATE_KEY_PATTERN.exec(value);
  if (match === null) return false;
  const [, short, oneByte, twoBytes, body = ""] = match;
  const length = Number.parseInt(short ?? oneByte ?? twoBytes ?? "", 16);
  return length >= DER_PRIVATE_KEY_SMALLEST_BODY && body.length === length * 2;
}
