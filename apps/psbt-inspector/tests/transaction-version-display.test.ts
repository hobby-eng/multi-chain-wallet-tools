import { describe, expect, it } from "vitest";
import { hexToBytes } from "@ckd/core/crypto.js";
import { readTransaction } from "../src/transaction.js";
import type { PsbtChain } from "../src/inspector-coin.js";

// A transaction with no inputs or outputs and a zero lock time, after `version` (little-endian hex);
// Dash's 16-bit version is followed by its 16-bit type 0, which carries no payload.
function transaction(version: string, chain: PsbtChain): Uint8Array {
  return hexToBytes(`${version}${chain === "dash" ? "0000" : ""}0000` + "00000000");
}

describe("a transaction version shows as its coin's node shows it (AUD-035-FUN004)", () => {
  it.each([
    ["dash", "ffff", 65_535, -1],
    ["dash", "0080", 32_768, -32_768],
    ["dash", "ff7f", 32_767, 32_767],
    ["litecoin", "ffffffff", 4_294_967_295, -1],
    ["litecoin", "00000080", 2_147_483_648, -2_147_483_648],
    ["bitcoin-cash", "ffffffff", 4_294_967_295, -1],
    ["dogecoin", "00000080", 2_147_483_648, -2_147_483_648],
    ["dogecoin", "02000000", 2, 2],
    ["bitcoin", "ffffffff", 4_294_967_295, 4_294_967_295],
    ["bitcoin", "00000080", 2_147_483_648, 2_147_483_648],
    ["bitcoin", "02000000", 2, 2],
  ] as const)(
    "%s version bytes %s: unsigned %d for consensus, %d as shown",
    (chain, version, unsigned, shown) => {
      const parsed = readTransaction(transaction(version, chain), chain);
      expect(parsed.version).toBe(unsigned);
      expect(parsed.displayVersion).toBe(shown);
    },
  );
});
