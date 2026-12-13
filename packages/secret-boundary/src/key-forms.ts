// The text forms of private keys that the public-input guard confirms by a checksum, a key check or
// a prefix, and the reading of a pasted line that they share: its characters once the white space
// and hyphens that a person puts between a key's groups are removed. public-input-guard.ts applies
// them to one line, and split-secrets.ts to a key split over the lines of a batch.
import { base58 } from "@scure/base";
import { ed25519 } from "@noble/curves/ed25519.js";
import { bytesToNumberLE, equalBytes } from "@noble/curves/utils.js";
import { decodeBase58CheckPayload } from "@ckd/core/base58check-payload.js";
import { hexToBytes, wipe } from "@ckd/core/crypto.js";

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
 * The start of a secret key in Bech32 whose prefix holds "_" or "-", read without white space and
 * hyphens and in either letter case: Zcash's Sapling extended spending key
 * (secret-extended-key-main1…, -test1…) and every prefix that ends in "_sk" or "_xsk", CIP-5's
 * convention for secret keys (root_xsk1…, acct_xsk1…, addr_xsk1…, stake_xsk1…, addr_sk1…,
 * policy_sk1…, drep_sk1…, cc_cold_sk1… and those to come, cardano-cli's ed25519_sk1… and
 * ed25519e_sk1… among them, whose first part holds digits). The prefix is enough, whatever follows:
 * a mistyped secret is still secret. No public input of the tools starts so: no address or name
 * holds "_" (CIP-5's public keys end in "_vk" or "_xvk", and addresses' prefixes in neither).
 */
const SECRET_KEY_PREFIX = /^(?:secretextendedkey[a-z]*|(?:[a-z][a-z0-9]*_)+x?sk)1/iu;
/**
 * The bare prefixes of a secret key in Bech32: the extended signing key xsk1… and the legacy
 * extended secret key xprv1…. In lower case the prefix is enough. A base58 address can start with
 * them in another case (a Dash address "XSK1…", "Xsk1…" or "XPRV1…"), so in upper case they count
 * only when the text is upper-case Bech32 throughout (UPPER_CASE_BARE_KEY), or longer than any
 * address (BARE_UPPER_CASE_LENGTH); Bech32 is never in mixed case, so "Xsk1…" never counts. BIP32's
 * base58 xprv… keys are EXTENDED_PRIVATE_PATTERN's (public-input-guard.ts), and never start "xprv1".
 */
const BARE_SECRET_PREFIX = /^(?:xsk|xprv)1/u;
const UPPER_CASE_BARE_PREFIX = /^(?:XSK|XPRV)1/u;
/**
 * A bare prefix in upper case followed only by Bech32's data characters in upper case. A base58
 * address so written is rare beyond reach: each of its characters after the prefix has 31 of 58
 * values that fit.
 */
const UPPER_CASE_BARE_KEY = /^(?:XSK|XPRV)1[QPZRY9X8GF2TVDW0S3JN54KHCE6MUA7L]*$/u;
/** Longer than every address the tools take (TON's 48 characters) with room to spare. */
const BARE_UPPER_CASE_LENGTH = 64;
/** Enough characters to hold the longest of the known prefixes ("secretextendedkeyregtest1"). */
export const SECRET_PREFIX_CHARACTERS = 32;

/**
 * Whether `compact`, a text without white space and hyphens (compactText), starts a secret key in
 * Bech32 (SECRET_KEY_PREFIX, BARE_SECRET_PREFIX). `compact` is one value, or the first characters
 * of lines joined (startsSecretKey), which UPPER_CASE_BARE_KEY reads as well.
 */
export function startsWithSecretKeyPrefix(compact: string): boolean {
  return (
    SECRET_KEY_PREFIX.test(compact) ||
    BARE_SECRET_PREFIX.test(compact) ||
    UPPER_CASE_BARE_KEY.test(compact) ||
    (compact.length > BARE_UPPER_CASE_LENGTH && UPPER_CASE_BARE_PREFIX.test(compact))
  );
}

/**
 * A key file of a command-line wallet as JSON (cardano-cli's .skey among them): its "type" names a
 * signing key, whatever the key's kind. Read on the text as typed, one line or a line of a batch.
 * The type's text starts with no space and is bounded, so a long run of spaces costs one pass.
 */
const SIGNING_KEY_TYPE_PATTERN =
  /(?:^|[{,\s])"?type"?\s*:\s*"?(?:[\w^-][\w^ -]{0,63})?signing\s*key/iu;
/**
 * The CBOR of a key as such a file's "cborHex" holds it: a byte string of 32, 64 or 128 bytes
 * (5820, 5840, 5880) and exactly those bytes. Read without white space and hyphens, as a field of
 * the JSON or as a line of only hex. A verification key's CBOR has the same form and is refused too:
 * no lookup of the tools takes one.
 */
const CBOR_KEY_HEX = /^(?:5820[0-9a-f]{64}|5840[0-9a-f]{128}|5880[0-9a-f]{256})$/iu;
const CBOR_KEY_FIELD_PATTERN =
  /cborhex"?:"?(?:5820[0-9a-f]{64}|5840[0-9a-f]{128}|5880[0-9a-f]{256})(?![0-9a-f])/iu;

/** Whether `input`, one line or value, holds a key file's signing key (the two patterns above). */
export function holdsKeyFile(input: string): boolean {
  return SIGNING_KEY_TYPE_PATTERN.test(input) || CBOR_KEY_FIELD_PATTERN.test(compactText(input));
}

/** Whether `hex`, digits only, is a key's CBOR as a key file holds it (CBOR_KEY_HEX). */
export function isCborKeyHex(hex: string): boolean {
  return CBOR_KEY_HEX.test(hex);
}

/** BIP32-Ed25519's extended private key: kL ‖ kR ‖ chain code, or with the public key A after kR. */
const EXTENDED_ED25519_BYTES = 96;
const EXTENDED_ED25519_WITH_PUBLIC_BYTES = 128;
const ED25519_PART_BYTES = 32;
/** kL's lowest three bits are clear, and its top two bits are 01 (2^254 ≤ kL < 2^255). */
const KL_LOW_BITS = 0x07;
const KL_TOP_BITS = 0xc0;
const KL_TOP_VALUE = 0x40;
const ED25519_ORDER = ed25519.Point.Fn.ORDER;

/**
 * Whether `bytes` are a BIP32-Ed25519 extended private key: 96 bytes kL ‖ kR ‖ cc whose kL has the
 * bits that every such key has (its first byte a multiple of 8, the top two bits of its 32nd byte
 * 01), or 128 bytes kL ‖ kR ‖ A ‖ cc, as cardano-cli's extended .skey holds it, whose A is kL·B with
 * kL taken as the scalar itself (not hashed as RFC 8032's seed is). A 96-byte Orchard full viewing
 * key starts with a Pallas x-coordinate, below p ≈ 2^254, so its 32nd byte has those top bits only
 * with a probability of about 2^-129.
 */
export function isExtendedEd25519PrivateKey(bytes: Uint8Array): boolean {
  if (bytes.length === EXTENDED_ED25519_BYTES)
    return (
      ((bytes[0] ?? 1) & KL_LOW_BITS) === 0 &&
      ((bytes[ED25519_PART_BYTES - 1] ?? 0) & KL_TOP_BITS) === KL_TOP_VALUE
    );
  if (bytes.length !== EXTENDED_ED25519_WITH_PUBLIC_BYTES) return false;
  const scalar = bytesToNumberLE(bytes.subarray(0, ED25519_PART_BYTES)) % ED25519_ORDER;
  if (scalar === 0n) return false;
  let publicKey: Uint8Array | undefined;
  try {
    publicKey = ed25519.Point.BASE.multiply(scalar).toBytes();
    return equalBytes(publicKey, bytes.subarray(2 * ED25519_PART_BYTES, 3 * ED25519_PART_BYTES));
  } finally {
    wipe(publicKey);
  }
}

/** Whether `hex`, digits only, is a BIP32-Ed25519 extended private key (isExtendedEd25519PrivateKey). */
export function isExtendedEd25519Hex(hex: string): boolean {
  if (
    hex.length !== 2 * EXTENDED_ED25519_BYTES &&
    hex.length !== 2 * EXTENDED_ED25519_WITH_PUBLIC_BYTES
  )
    return false;
  let bytes: Uint8Array | undefined;
  try {
    bytes = hexToBytes(hex.toLowerCase());
    return isExtendedEd25519PrivateKey(bytes);
  } catch {
    return false;
  } finally {
    wipe(bytes);
  }
}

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
