import { HDKey } from "@scure/bip32";
import type { Bip32Versions } from "./networks.js";

import { MAX_BATCH_SIZE, MAX_BIP32_INDEX, assertIndex } from "./bip32-limits.js";

// The limits are data of their own (bip32-limits.ts); they are named here too for the callers of
// this module.
export { MAX_BATCH_SIZE, MAX_BIP32_INDEX, assertIndex };

/**
 * Refuses a batch of non-hardened indexes that the tool does not derive. Throws when `start` is not
 * an integer from 0 to MAX_BIP32_INDEX, when `count` is not an integer from 1 to MAX_BATCH_SIZE, or
 * when the last index would pass MAX_BIP32_INDEX.
 */
export function assertBatch(start: number, count: number): void {
  assertIndex(start, "Start index");
  if (!Number.isSafeInteger(count) || count < 1 || count > MAX_BATCH_SIZE) {
    throw new Error(`Number of results must be an integer from 1 to ${MAX_BATCH_SIZE}.`);
  }
  if (start + count - 1 > MAX_BIP32_INDEX) {
    throw new Error("The requested index range exceeds the valid non-hardened range.");
  }
}

/**
 * The BIP32 master node of `seed`, its extended keys serialized with `versions`. Throws when the
 * seed is shorter than 16 or longer than 64 bytes.
 * @help concept-seed-and-master-key
 * @help standard-bip32
 */
export function rootFromSeed(seed: Uint8Array, versions: Bip32Versions): HDKey {
  return HDKey.fromMasterSeed(seed, versions);
}

/**
 * A copy of the 32-byte private key of `node`, which the caller wipes. Throws, naming `path`, when
 * the node holds a public key only.
 */
export function requirePrivate(node: HDKey, path: string): Uint8Array {
  const key = node.privateKey;
  if (key === null) throw new Error(`No private key was derived at ${path}.`);
  return key;
}

/** The 33-byte compressed public key of `node`. Throws, naming `path`, when the node has none. */
export function requirePublic(node: HDKey, path: string): Uint8Array {
  const key = node.publicKey;
  if (key === null) throw new Error(`No public key was derived at ${path}.`);
  return key;
}
