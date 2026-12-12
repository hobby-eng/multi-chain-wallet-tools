import { defined } from "./defined.js";
/** Constant-work byte comparison for fixed-size cryptographic values. */
export function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1)
    difference |= defined(left[index]) ^ defined(right[index]);
  return difference === 0;
}
