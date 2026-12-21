/** @help curve-overview */
/** @help curve-secp256k1 */
// @help concept-keys-overview
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { ripemd160 } from "@noble/hashes/legacy.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { createBase58check } from "@scure/base";
import { ADDRESS_HASH_BYTES } from "./address-parameters.js";
import { WifVersion } from "./wif-version.js";

const base58check = createBase58check(sha256);

export { bytesToHex, concatBytes, hexToBytes, secp256k1, sha256 };

/** RIPEMD-160 of SHA-256 of `bytes`: the 20-byte hash in P2PKH and P2SH addresses. */
export function hash160(bytes: Uint8Array): Uint8Array {
  return ripemd160(sha256(bytes));
}

/**
 * `payload` in Base58Check: Base58 with a 4-byte double SHA-256 checksum appended.
 * @help format-base58check
 */
export function encodeBase58Check(payload: Uint8Array): string {
  return base58check.encode(payload);
}

/** The payload of a base58check `text`, or null when it is not base58 or its checksum fails. */
export function decodeBase58Check(text: string): Uint8Array | null {
  try {
    return base58check.decode(text);
  } catch {
    return null;
  }
}

/**
 * The 20-byte hash after `version` of a base58check `value` whose payload is version + hash, or
 * null when it is not one or its checksum fails.
 */
export function base58Hash(value: string, version: readonly number[]): Uint8Array | null {
  const payload = decodeBase58Check(value);
  if (payload === null) return null;
  return payload.length === version.length + ADDRESS_HASH_BYTES &&
    version.every((byte, at) => payload[at] === byte)
    ? payload.slice(version.length)
    : null;
}

/**
 * The Base58Check P2PKH address of a 20-byte public key hash under the one-byte version `prefix`.
 * Throws on a prefix outside 0 to 255 or a hash of another length.
 */
export function encodeP2pkh(hash: Uint8Array, prefix: number): string {
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 0xff)
    throw new Error("A P2PKH version must be one byte.");
  if (hash.length !== ADDRESS_HASH_BYTES)
    throw new Error(`P2PKH hash must be ${ADDRESS_HASH_BYTES} bytes.`);
  return encodeBase58Check(concatBytes(Uint8Array.of(prefix), hash));
}

/** The hex scriptPubKey of a P2PKH output: OP_DUP OP_HASH160 <20-byte hash> OP_EQUALVERIFY OP_CHECKSIG. */
export function p2pkhScriptHex(hash: Uint8Array): string {
  if (hash.length !== ADDRESS_HASH_BYTES)
    throw new Error(`P2PKH hash must be ${ADDRESS_HASH_BYTES} bytes.`);
  return `76a914${bytesToHex(hash)}88ac`;
}

/**
 * The Base58Check P2SH address of a 20-byte script hash under the one-byte version `prefix`. Throws
 * on a prefix outside 0 to 255 or a hash of another length.
 */
export function encodeP2sh(hash: Uint8Array, prefix: number): string {
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 0xff)
    throw new Error("A P2SH version must be one byte.");
  if (hash.length !== ADDRESS_HASH_BYTES)
    throw new Error(`P2SH hash must be ${ADDRESS_HASH_BYTES} bytes.`);
  return encodeBase58Check(concatBytes(Uint8Array.of(prefix), hash));
}

/**
 * The WIF of a 32-byte private key for a compressed public key, with the version byte `prefix`.
 * Throws on a key of another length, and a WifVersionError on a prefix that is not one byte.
 * @help format-wif
 */
export function encodeWif(privateKey: Uint8Array, prefix: number): string {
  if (privateKey.length !== 32) throw new Error("Private key must be 32 bytes.");
  const version = new WifVersion(prefix);
  const payload = concatBytes(Uint8Array.of(version.value), privateKey, Uint8Array.of(1));
  try {
    return encodeBase58Check(payload);
  } finally {
    wipe(payload);
  }
}

/** `value` as 32 big-endian bytes. Throws when it is negative or not below 2^256. */
export function numberTo32Bytes(value: bigint): Uint8Array {
  if (value < 0n || value >= 1n << 256n) throw new Error("Value is outside uint256.");
  return hexToBytes(value.toString(16).padStart(64, "0"));
}

/** The unsigned big-endian integer of `bytes`; 0 for no bytes. */
export function bytesToNumber(bytes: Uint8Array): bigint {
  return bytes.length === 0 ? 0n : BigInt(`0x${bytesToHex(bytes)}`);
}

/**
 * Fills each array with zeros, so that key material does not wait for garbage collection; null and
 * undefined are skipped.
 */
export function wipe(...arrays: Array<Uint8Array | null | undefined>): void {
  for (const array of arrays) array?.fill(0);
}
