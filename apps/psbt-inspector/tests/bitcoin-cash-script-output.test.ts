import { describe, expect, it } from "vitest";
import { decodeScript } from "../src/script.js";

// A fungible-token output: prefix 0xef, a category whose bytes do not read as Script (6b is
// OP_TOALTSTACK, then pushes that run past the end), bitfield 0x10 (amount), amount 1, then the
// P2PKH locking bytecode. Its address is Bitcoin Cash Node 29.2.0's decodescript of that bytecode.
const CATEGORY = "6b17b8fcc411a533c822a5117e33cf73fa6766739d7d36ac86dc4bea883af4fe";
const LOCKING = "76a9144d8af81e2a4e1e2512d4215f0327b6cfbdc3f55688ac";
const TOKEN_OUTPUT = `ef${CATEGORY}1001${LOCKING}`;

describe("a Bitcoin Cash output with a token prefix decodes its locking bytecode", () => {
  it("reads the prefix apart and the operations after it", () => {
    const decoded = decodeScript(TOKEN_OUTPUT, "bitcoin-cash", "mainnet", "script-pubkey");
    expect(decoded.classification).toBe("P2PKH");
    expect(decoded.directAddress).toBe("bitcoincash:qpxc47q79f8pufgj6ss47qe8km8mmsl42cugm9h0kc");
    expect(decoded.tokens).toMatch(/fungible amount 1$/u);
    expect(decoded.asm).toBe(
      "OP_DUP OP_HASH160 4d8af81e2a4e1e2512d4215f0327b6cfbdc3f556 OP_EQUALVERIFY OP_CHECKSIG",
    );
    // Offsets count from the start of the output: 1 + 32 + 1 + 1 bytes of prefix.
    expect(decoded.operations[0]?.offset).toBe(35);
    expect(decoded.byteLength).toBe(60);
  });

  it("shows a prefix it cannot read without reading its bytes as Script", () => {
    // Bitfield 0x80 is reserved (CHIP-2022-02-CashTokens), and the bytes after 0xef do not parse.
    const decoded = decodeScript(
      `ef4e11${CATEGORY.slice(4)}80${LOCKING}`,
      "bitcoin-cash",
      "mainnet",
      "script-pubkey",
    );
    expect(decoded.tokens).toMatch(/malformed token data/u);
    expect(decoded.operations).toEqual([]);
    expect(decoded.classification).toBe("Non-standard / unrecognized");
  });

  it("counts an error's offset from the start of the output, prefix included", () => {
    expect(() =>
      decodeScript(`ef${CATEGORY}10014c`, "bitcoin-cash", "mainnet", "script-pubkey"),
    ).toThrow("Malformed Script: OP_PUSHDATA1 at byte 35 has no length byte.");
  });

  it("keeps the whole bytes as Script on a coin without tokens", () => {
    expect(() => decodeScript(TOKEN_OUTPUT, "bitcoin", "mainnet", "script-pubkey")).toThrow(
      /Malformed Script/u,
    );
  });
});

describe("asm writes pushes as numbers as each coin's node does", () => {
  // decodescript of Bitcoin Cash Node 29.2.0 and Bitcoin Core 32.1.
  const CASES = [
    ["08ffffffffffffff7f", "9223372036854775807", "ffffffffffffff7f"],
    ["08ffffffffffffffff", "-9223372036854775807", "ffffffffffffffff"],
    ["09010203040506070809", "010203040506070809", "010203040506070809"],
    ["04ffffffff", "-2147483647", "-2147483647"],
    ["0180", "0", "0"],
  ] as const;
  it.each(CASES)("writes %s as Bitcoin Cash Node and Bitcoin Core do", (hex, cash, bitcoin) => {
    expect(decodeScript(hex, "bitcoin-cash", "mainnet", "script-pubkey").asm).toBe(cash);
    expect(decodeScript(hex, "bitcoin", "mainnet", "script-pubkey").asm).toBe(bitcoin);
  });
});
