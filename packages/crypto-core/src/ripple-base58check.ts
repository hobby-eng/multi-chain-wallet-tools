// Base58Check in Ripple's alphabet: a payload and the first four bytes of its double SHA-256, in
// base58 with the XRP Ledger's alphabet. The XRP Ledger's classic addresses and family seeds use it.
// The public-input guard shares it to refuse a family seed in every connected build, Dash's
// included, so this module names no coin.
import { base58xrp } from "@scure/base";
import { base58CheckSum, decodeBase58CheckPayload } from "./base58check-payload.js";
import { concatBytes } from "./crypto.js";

/** The Base58Check text of `payload` in Ripple's alphabet. */
export function encodeRippleBase58Check(payload: Uint8Array): string {
  return base58xrp.encode(concatBytes(payload, base58CheckSum(payload)));
}

/**
 * The payload of a Base58Check `text` in Ripple's alphabet, or null when it is not base58 in that
 * alphabet or its checksum fails. The decoded copy is wiped; the caller owns the payload returned.
 */
export function decodeRippleBase58Check(text: string): Uint8Array | null {
  return decodeBase58CheckPayload(text, "ripple");
}
