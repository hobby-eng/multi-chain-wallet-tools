// CashAddr against its specification (bitcoincash.org spec/cashaddr.md, version 1.0): the 20-byte
// and 32-byte P2KH and P2SH vectors of its "Larger Test Vectors" table and a pair of its address
// translations.
import { describe, expect, it } from "vitest";
import { hexToBytes } from "@ckd/core/crypto.js";
import { CASHADDR_P2KH, CASHADDR_P2SH, decodeCashAddr, encodeCashAddr } from "../src/cashaddr.js";

const HASH = hexToBytes("F5BF48B397DAE70BE82B3CCA4793F8EB2B6CDAC9");
const P2KH = "bitcoincash:qr6m7j9njldwwzlg9v7v53unlr4jkmx6eylep8ekg2";
const P2SH = "bchtest:pr6m7j9njldwwzlg9v7v53unlr4jkmx6eyvwc0uz5t";

describe("CashAddr", () => {
  it("encodes the specification's P2KH and P2SH vectors", () => {
    expect(encodeCashAddr("bitcoincash", CASHADDR_P2KH, HASH)).toBe(P2KH);
    expect(encodeCashAddr("bchtest", CASHADDR_P2SH, HASH)).toBe(P2SH);
    // 1BpEi6DfDAUFd7GtittLSdBeYJvcoaVggu, translated by the specification.
    expect(
      encodeCashAddr(
        "bitcoincash",
        CASHADDR_P2KH,
        hexToBytes("76a04053bda0a88bda5177b86a15c3b29f559873"),
      ),
    ).toBe("bitcoincash:qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a");
  });

  it("decodes either case, with or without the prefix", () => {
    for (const text of [P2KH, P2KH.slice("bitcoincash:".length), P2KH.toUpperCase()]) {
      const decoded = decodeCashAddr(text, "bitcoincash");
      expect(decoded?.type).toBe(CASHADDR_P2KH);
      expect(decoded?.hash).toEqual(HASH);
    }
    expect(decodeCashAddr(P2SH, "bchtest")?.type).toBe(CASHADDR_P2SH);
  });

  // CashTokens CHIP test-vectors/cashaddr.json at a751bb1131c0374459f3ccb7eee03be946515510.
  it("decodes the CashTokens token-aware types 2 and 3 to the hash of P2KH and P2SH", () => {
    const tokenP2kh = decodeCashAddr(
      "bitcoincash:zr6m7j9njldwwzlg9v7v53unlr4jkmx6eycnjehshe",
      "bitcoincash",
    );
    expect(tokenP2kh).toEqual({ type: CASHADDR_P2KH, hash: HASH, tokenAware: true });
    const tokenP2sh = decodeCashAddr(
      "bitcoincash:rpawqn2h74a4t50phuza84kdp3794pq3cct3k50p0y",
      "bitcoincash",
    );
    expect(tokenP2sh).toEqual({
      type: CASHADDR_P2SH,
      hash: hexToBytes("7AE04D57F57B55D1E1BF05D3D6CD0C7C5A8411C6"),
      tokenAware: true,
    });
    expect(decodeCashAddr(P2KH, "bitcoincash")?.tokenAware).toBe(false);
  });

  // The 32-byte rows of the specification's "Larger Test Vectors" table, whose version byte carries
  // size code 3 for 256 bits, as Bitcoin Cash's P2SH32 addresses do.
  const HASH_256 = hexToBytes("3173EF6623C6B48FFD1A3DCC0CC6489B0A07BB47A37F47CFEF4FE69DE825C060");
  const P2KH_256 = "bitcoincash:qvch8mmxy0rtfrlarg7ucrxxfzds5pamg73h7370aa87d80gyhqxq5nlegake";
  const P2SH_256 = "bchtest:pvch8mmxy0rtfrlarg7ucrxxfzds5pamg73h7370aa87d80gyhqxq7fqng6m6";

  it("encodes the specification's 256-bit P2KH and P2SH vectors with size code 3", () => {
    expect(encodeCashAddr("bitcoincash", CASHADDR_P2KH, HASH_256)).toBe(P2KH_256);
    expect(encodeCashAddr("bchtest", CASHADDR_P2SH, HASH_256)).toBe(P2SH_256);
    expect(encodeCashAddr("pref", CASHADDR_P2SH, HASH_256)).toBe(
      "pref:pvch8mmxy0rtfrlarg7ucrxxfzds5pamg73h7370aa87d80gyhqxq4k9m7qf9",
    );
    expect(() => encodeCashAddr("bitcoincash", CASHADDR_P2SH, new Uint8Array(24))).toThrow(
      /160 or 256 bits/u,
    );
  });

  it("decodes a 256-bit CashAddr only for a caller that admits that size", () => {
    expect(decodeCashAddr(P2SH_256, "bchtest")).toBeNull();
    expect(decodeCashAddr(P2SH_256, "bchtest", [20, 32])).toEqual({
      type: CASHADDR_P2SH,
      hash: HASH_256,
      tokenAware: false,
    });
    expect(decodeCashAddr(P2KH, "bitcoincash", [20, 32])?.hash).toEqual(HASH);
    // Version byte 0x08 (size bits for 160) over the 256-bit hash, with a valid checksum
    // (test/oracles/inspector_coins_oracle.py's polymod): its size bits do not state its length.
    expect(
      decodeCashAddr(
        "bchtest:pqch8mmxy0rtfrlarg7ucrxxfzds5pamg73h7370aa87d80gyhqxqdpdv8mpp",
        "bchtest",
        [20, 32],
      ),
    ).toBeNull();
  });

  it("refuses mixed case, another prefix, a changed character and a wrong length", () => {
    expect(
      decodeCashAddr("Bitcoincash:qr6m7j9njldwwzlg9v7v53unlr4jkmx6eylep8ekg2", "bitcoincash"),
    ).toBeNull();
    expect(decodeCashAddr(P2KH.replace("bitcoincash", "bchtest"), "bitcoincash")).toBeNull();
    expect(decodeCashAddr(P2KH.replace("ekg2", "ekg3"), "bitcoincash")).toBeNull();
    expect(decodeCashAddr(`${P2KH}q`, "bitcoincash")).toBeNull();
    expect(
      decodeCashAddr("bitcoincash:qr6m7j9njldwwzlg9v7v53unlr4jkmx6eylep8ekgb", "bitcoincash"),
    ).toBeNull();
  });
});
