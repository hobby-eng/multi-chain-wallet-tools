// The unsigned transaction of a PSBT version 2, which BIP370 defines from the PSBT's own records:
// the global version, each input's outpoint and sequence with an empty scriptSig, each output's
// amount and script, and the locktime that the inputs' required locks or the fallback give.
import { littleU32, pair, type PsbtPair } from "./psbt-binary.js";
import { PsbtV2Locktime } from "./psbt-locktime.js";
import { readTransaction, type ParsedTransaction } from "./transaction.js";
import type { ParsedPsbt } from "./psbt-types.js";

/** BIP370: an input without PSBT_IN_SEQUENCE has the final sequence 0xffffffff. */
export const DEFAULT_SEQUENCE = 0xffffffff;
/** That sequence as the unsigned transaction writes it: four bytes, little-endian. */
const FINAL_SEQUENCE = Uint8Array.from(
  [0, 8, 16, 24],
  (shift) => (DEFAULT_SEQUENCE >>> shift) & 0xff,
);
/** BIP370: no PSBT_GLOBAL_FALLBACK_LOCKTIME means a fallback of 0. */
const NO_FALLBACK = Uint8Array.of(0, 0, 0, 0);
/** An empty scriptSig: its length, zero. */
const EMPTY_SCRIPT = Uint8Array.of(0);

/** A CompactSize count, as a transaction writes its lists and scripts. */
function compactSize(value: number): Uint8Array {
  if (value < 0xfd) return Uint8Array.of(value);
  if (value <= 0xffff) return Uint8Array.of(0xfd, value & 0xff, value >>> 8);
  return Uint8Array.of(
    0xfe,
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    value >>> 24,
  );
}

/** `value` as four little-endian bytes, as a transaction writes its locktime. */
function u32Bytes(value: number): Uint8Array {
  return Uint8Array.of(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, value >>> 24);
}

/** The value of record `type` of `map`, which parsePsbt has required and checked. */
function record(map: readonly PsbtPair[], type: number): Uint8Array {
  const found = pair(map, type);
  if (found === undefined) throw new Error(`PSBT v2 record 0x${type.toString(16)} is missing.`);
  return found.value;
}

/**
 * The unsigned transaction of a PSBT v2 (BIP370); null for a PSBT v0, which carries its own, or
 * when the inputs' required locks cannot be met by one locktime.
 */
export function v2UnsignedTransaction(parsed: ParsedPsbt): ParsedTransaction | null {
  if (parsed.transaction !== null) return null;
  const fallback = littleU32(pair(parsed.global, 0x03)?.value ?? NO_FALLBACK, "fallback locktime");
  const lock = new PsbtV2Locktime(parsed.inputs).resolve(fallback);
  if (lock === null) return null;
  const parts: Uint8Array[] = [record(parsed.global, 0x02), compactSize(parsed.inputs.length)];
  for (const input of parsed.inputs)
    parts.push(
      record(input, 0x0e),
      record(input, 0x0f),
      EMPTY_SCRIPT,
      pair(input, 0x10)?.value ?? FINAL_SEQUENCE,
    );
  parts.push(compactSize(parsed.outputs.length));
  for (const output of parsed.outputs) {
    const script = record(output, 0x04);
    parts.push(record(output, 0x03), compactSize(script.length), script);
  }
  parts.push(u32Bytes(lock.value));
  const raw = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    raw.set(part, offset);
    offset += part.length;
  }
  return readTransaction(raw, parsed.chain, false);
}
