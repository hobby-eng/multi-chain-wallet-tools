import { describe, expect, it } from "vitest";
import { decodeBase58CheckPayload } from "../src/base58check-payload.js";
import { hexToBytes } from "../src/crypto.js";

// Public test values: the key 1's compressed WIF of Dash (version 0xcc) and the XRP Ledger's family
// seed of 16 zero bytes.
const DASH_WIF = "XBHddvWWiMu3nZhhpTXBQWJMmdz5JNKJD85b9fgKAckCT2coW3Y4";
const ZERO_SEED = "sp6JS7f14BuwFY8Mw6bTtLKWauoUs";

describe("Base58Check decoded so that no copy of the key outlives the call", () => {
  it("returns the payload in either alphabet, as a copy of its own", () => {
    const wif = decodeBase58CheckPayload(DASH_WIF, "base58");
    expect(wif).toEqual(hexToBytes(`cc${"00".repeat(31)}0101`));
    wif?.fill(0);
    expect(decodeBase58CheckPayload(DASH_WIF, "base58")?.[0]).toBe(0xcc);
    expect(decodeBase58CheckPayload(ZERO_SEED, "ripple")).toEqual(
      hexToBytes(`21${"00".repeat(16)}`),
    );
  });

  it.each([
    ["a broken checksum", `${DASH_WIF.slice(0, -1)}5`, "base58"],
    ["the other alphabet", ZERO_SEED, "base58"],
    ["a character outside the alphabet", `${DASH_WIF.slice(0, -1)}0`, "base58"],
    ["no payload beyond a checksum", "1111", "base58"],
    ["nothing", "", "ripple"],
  ] as const)("has no payload for %s", (_, text, alphabet) => {
    expect(decodeBase58CheckPayload(text, alphabet)).toBeNull();
  });
});
