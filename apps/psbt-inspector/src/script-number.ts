// Script numbers (CScriptNum): a little-endian magnitude whose last byte carries the sign in its top
// bit. One decoder for the asm view, the Miniscript comparison and the lock operands.
import { hexToBytes } from "@ckd/core/crypto.js";
import { defined } from "@ckd/core/defined.js";

/** The longest operand of an arithmetic opcode: 4 bytes (Bitcoin Core, nDefaultMaxNumSize). */
export const SCRIPT_NUMBER_BYTES = 4;
/** The longest operand of CHECKLOCKTIMEVERIFY and CHECKSEQUENCEVERIFY: 5 bytes (BIP65, BIP112). */
export const LOCK_NUMBER_BYTES = 5;

/**
 * The number that the pushed `hex` holds, read as a script number of at most `maxBytes` bytes;
 * An empty push is zero; null for odd hex or an operand beyond the opcode's size limit.
 */
export function scriptNumberOf(hex: string, maxBytes = SCRIPT_NUMBER_BYTES): number | null {
  if (hex.length === 0) return 0;
  if (hex.length % 2 !== 0 || hex.length > 2 * maxBytes) return null;
  const bytes = hexToBytes(hex);
  let value = 0;
  for (let index = 0; index < bytes.length; index += 1)
    value +=
      (defined(bytes[index]) & (index === bytes.length - 1 ? 0x7f : 0xff)) * 2 ** (8 * index);
  return (defined(bytes.at(-1)) & 0x80) === 0 ? value : -value;
}

/**
 * The decimal text of the script number that `hex` holds, for a push of at most `maxBytes` bytes;
 * null for a longer push. Exact past 2^53, as a node's asm writes an 8-byte number.
 */
export function scriptNumberText(hex: string, maxBytes: number): string | null {
  if (hex.length % 2 !== 0 || hex.length > 2 * maxBytes) return null;
  const bytes = hexToBytes(hex);
  let magnitude = 0n;
  for (let index = bytes.length - 1; index >= 0; index -= 1)
    magnitude =
      (magnitude << 8n) |
      BigInt(defined(bytes[index]) & (index === bytes.length - 1 ? 0x7f : 0xff));
  const negative = bytes.length > 0 && (defined(bytes.at(-1)) & 0x80) !== 0;
  return `${negative && magnitude !== 0n ? "-" : ""}${magnitude}`;
}
