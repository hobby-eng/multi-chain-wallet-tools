// The text of an Orchard-only unified address on mainnet, u1…: ZIP-316 Revision 0 holding the raw
// Orchard receiver d ‖ pk_d alone. The rows write it and the Wallet Matcher reads it, on the main
// thread, without the Orchard WebAssembly module: its point checks are the module's, in the worker.
// It mirrors sapling-address.ts.
import { decodeUnified, encodeUnified } from "./unified.js";

/** The Orchard-only u1… text of a raw Orchard receiver (43 bytes). */
export function orchardAddressText(raw: Uint8Array): string {
  return encodeUnified("address", { orchard: raw });
}

/**
 * The raw Orchard receiver (43 bytes, a copy) of `text` when it is a mainnet unified address that
 * holds an Orchard receiver and no other item; undefined for any other text. Its points are not
 * checked here.
 */
export function readOrchardAddress(text: string): Uint8Array | undefined {
  let decoded;
  try {
    decoded = decodeUnified("address", text);
  } catch {
    return undefined;
  }
  try {
    const { orchard, p2pkh, p2sh, sapling, unrecognised } = decoded;
    const alone =
      p2pkh === undefined &&
      p2sh === undefined &&
      sapling === undefined &&
      unrecognised.length === 0;
    return alone && orchard !== undefined ? orchard.slice() : undefined;
  } finally {
    decoded.wipe();
  }
}
