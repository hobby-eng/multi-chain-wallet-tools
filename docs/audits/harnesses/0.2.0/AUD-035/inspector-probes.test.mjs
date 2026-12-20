import { describe, expect, it } from "vitest";
import { parsePsbt } from "../../../../../apps/psbt-inspector/src/psbt.ts";
import { readTransaction } from "../../../../../apps/psbt-inspector/src/transaction.ts";
import { buildPolicy } from "../../../../../apps/psbt-inspector/src/policy.ts";
import { buildConcreteMultisigWallet } from "../../../../../apps/psbt-inspector/src/multisig-wallet.ts";
import { decodeDescriptor } from "../../../../../apps/psbt-inspector/src/descriptor.ts";
import { calculatePhrasePreimage } from "../../../../../apps/psbt-inspector/src/preimage.ts";

const GENERATOR = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
const request = {
  chain: "dash",
  network: "mainnet",
  required: 1,
  publicKeys: [GENERATOR],
  keyOrder: "supplied",
  lockKind: "none",
  lockValue: 0,
  bitcoinWrapper: "p2sh",
  mode: "locked-multisig",
};

describe("Inspector protocol and runtime contracts", () => {
  it("rejects an excessive input total and fee instead of marking them verified", () => {
    const parsed = parsePsbt(
      "cHNidP8B+wQCAAAAAQIEAgAAAAEEAQIBBQEBAAEBCgBAB1rwdQcAAVEBDiABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEPBAAAAAAAAQEKAEAHWvB1BwABUQEOIAICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAQ8EAAAAAAABAwgAAAAAAAAAAAEEAVEA",
      "bitcoin",
    );
    expect(parsed.fee).toBe(4_200_000_000_000_000n);
    expect(parsed.globalVerification[0].status).toBe("failed");
  });

  it("rejects an unknown policy mode", () => {
    expect(buildPolicy(request).descriptor).toContain("sh(multi(");
    expect(() => buildPolicy({ ...request, mode: "not-a-mode" })).toThrow();
  });

  it("rejects an unknown key order", () => {
    expect(() => buildPolicy({ ...request, keyOrder: "not-an-order" })).toThrow();
  });

  it("rejects P2WSH for a legacy-only coin instead of silently returning P2SH", () => {
    expect(() =>
      buildConcreteMultisigWallet({
        chain: "dash",
        network: "mainnet",
        required: 1,
        keyOrder: "supplied",
        wrapper: "p2wsh",
        publicKeys: [GENERATOR],
      }),
    ).toThrow();
  });

  it("displays Dash's signed 16-bit transaction version", () => {
    const parsed = readTransaction(
      Buffer.from(
        "ffff00000100000000000000000000000000000000000000000000000000000000000000000000000000ffffffff010000000000000000015100000000",
        "hex",
      ),
      "dash",
    );
    expect(parsed.version).toBe(-1);
  });

  it("warns that rawtr does not reveal whether a script tree exists", () => {
    const result = decodeDescriptor(
      "rawtr(a34b99f22c790c4e36b2b3c2c35a36db06226e41c692fc82b8b56ac1c540c5bd)",
    );
    expect(result.spendingPaths.join("\n")).toMatch(/unknown|cannot determine|may also/iu);
  });

  it("wipes the temporary UTF-8 phrase buffer after calculating commitments", () => {
    const original = TextEncoder.prototype.encode;
    let captured;
    try {
      TextEncoder.prototype.encode = function (...args) {
        captured = original.apply(this, args);
        return captured;
      };
      const result = calculatePhrasePreimage("synthetic audit phrase");
      expect(result.rawUtf8Hex).toBe("73796e74686574696320617564697420706872617365");
      expect(captured).toEqual(new Uint8Array(23));
    } finally {
      TextEncoder.prototype.encode = original;
    }
  });
});
