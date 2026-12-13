// Base58Check decoded so that no array of decoded bytes that this module holds outlives the call
// except the payload it returns: a payload and the first four bytes of its double SHA-256, in base58
// of Bitcoin's or the XRP Ledger's alphabet. @scure/base's own working arrays (the base58 digits and
// the value's 16-bit limbs) are left to the garbage collector, as the text itself is. Text pasted at
// a public input may hold a key, so the public-input guard decodes it here, and the XRP Ledger's
// family seeds and addresses go through the same function.
// @help concept-checksums
import { base58, base58xrp } from "@scure/base";
import { sha256, wipe } from "./crypto.js";

const CHECKSUM_BYTES = 4;
/**
 * The base58 alphabets of Base58Check: the common one, and the XRP Ledger's. Their keys name no coin,
 * since the Dash Community edition carries this module.
 */
const ALPHABETS = { base58, ripple: base58xrp } as const;
/** The alphabet of a Base58Check text. */
export type Base58CheckAlphabet = keyof typeof ALPHABETS;

/** The checksum of `payload`; the intermediate digest is wiped, since a payload may be a key. */
export function base58CheckSum(payload: Uint8Array): Uint8Array {
  const once = sha256(payload);
  try {
    return sha256(once).slice(0, CHECKSUM_BYTES);
  } finally {
    wipe(once);
  }
}

/**
 * The payload of a Base58Check `text` in `alphabet`, or null when it is not base58 in that alphabet
 * or its checksum fails. The decoded copy and its checksum are wiped, and so is the payload when
 * the checksum fails; the caller owns and wipes the payload returned.
 */
export function decodeBase58CheckPayload(
  text: string,
  alphabet: Base58CheckAlphabet,
): Uint8Array | null {
  let bytes: Uint8Array;
  try {
    bytes = ALPHABETS[alphabet].decode(text);
  } catch {
    return null;
  }
  let checksum: Uint8Array | undefined;
  try {
    if (bytes.length <= CHECKSUM_BYTES) return null;
    const payload = bytes.slice(0, -CHECKSUM_BYTES);
    const sum = base58CheckSum(payload);
    checksum = sum;
    if (sum.every((byte, at) => byte === bytes[payload.length + at])) return payload;
    wipe(payload);
    return null;
  } finally {
    wipe(bytes, checksum);
  }
}
