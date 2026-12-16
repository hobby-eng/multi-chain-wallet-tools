// The Codex32 module wipes every block it frees, so that a recovered seed, its master share and the
// copies wasm-bindgen makes of them do not stay in the module's memory once the page wiped its own
// copy (AUD-037-SEC005). Official BIP93 vectors only.
import { readFileSync } from "node:fs";
import { hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it, vi } from "vitest";
import { initSync } from "@ckd/recovery-codex32-wasm/recovery_codex32_wasm.js";
import { recoverCodex32Shares } from "../src/codex32.js";

const MODULE = readFileSync(
  new URL("../../recovery-codex32-wasm/generated/recovery_codex32_wasm_bg.wasm", import.meta.url),
);
vi.mock("@ckd/recovery-codex32-wasm/recovery_codex32_wasm_bg.wasm", async () => ({
  default: readFileSync(
    new URL("../../recovery-codex32-wasm/generated/recovery_codex32_wasm_bg.wasm", import.meta.url),
  ),
}));

/** Where `needle` first stands in `haystack`, or -1. */
function find(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let start = 0; start + needle.length <= haystack.length; start += 1) {
    for (let index = 0; index < needle.length; index += 1)
      if (haystack[start + index] !== needle[index]) continue outer;
    return start;
  }
  return -1;
}

const ascii = (text: string) => new TextEncoder().encode(text);

describe("the Codex32 module's memory after a recovery", () => {
  const memory = () => new Uint8Array(initSync({ module: MODULE }).memory.buffer);

  it.each([
    // BIP93 vector 1: the secret share itself.
    [
      ["ms10testsxxxxxxxxxxxxxxxxxxxxxxxxxx4nzvca9cmczlw"],
      "318c6318c6318c6318c6318c6318c631",
      "ms10testsxxxxxxxxxxxxxxxxxxxxxxxxxx",
    ],
    // BIP93 vector 2: two shares whose interpolation gives the secret share.
    [
      [
        "MS12NAMEA320ZYXWVUTSRQPNMLKJHGFEDCAXRPP870HKKQRM",
        "MS12NAMECACDEFGHJKLMNPQRSTUVWXYZ023FTR2GDZMPY6PN",
      ],
      "d1808e096b35b209ca12132b264662a5",
      "MS12NAMES6XQGUZTTXKEQNJSJZV4JV3NZ5K3KWGSPHUH6EVW",
    ],
  ])(
    "holds no copy of the seed or the secret share once the page wiped its own",
    (shares, hex, secretShare) => {
      const seed = hexToBytes(hex);
      const recovered = recoverCodex32Shares(shares);
      expect(recovered).toEqual(seed);
      recovered.fill(0);
      expect(find(memory(), seed)).toBe(-1);
      expect(find(memory(), ascii(secretShare))).toBe(-1);
    },
  );
});
