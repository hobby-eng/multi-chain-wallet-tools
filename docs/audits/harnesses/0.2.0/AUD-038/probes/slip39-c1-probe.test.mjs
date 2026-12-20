// AUD-038 coordinator probe for reviewer candidate C1 (FUN, medium if reproduced): two different
// SLIP-39 sets that share an identifier, one contributing group 0 and the other group 1 of a
// groupThreshold-1 set, must be refused rather than recovered silently.
import { describe, expect, it } from "/home/user/Documents/bip_tools/multi-chain-wallet-tools/node_modules/vitest/dist/index.js";
import { Slip39 } from "../../../multi-chain-wallet-tools/packages/recovery-backup/src/slip39.ts";

// A random source whose first draw (the two-byte set identifier) is fixed; later draws vary by seed.
const sourceWithIdentifier = (seed) => {
  let calls = 0;
  return (length) => {
    calls += 1;
    if (calls === 1) return Uint8Array.of(0x12, 0x34);
    return Uint8Array.from({ length }, (_, index) => (seed + index * 7 + calls * 13) & 0xff);
  };
};
const secretA = Uint8Array.from({ length: 16 }, (_, i) => 0xa0 + i);
const secretB = Uint8Array.from({ length: 16 }, (_, i) => 0x50 + i);
const options = (seed) => ({
  groupThreshold: 1,
  groups: [
    { memberThreshold: 2, memberCount: 3 },
    { memberThreshold: 2, memberCount: 3 },
  ],
  randomBytes: sourceWithIdentifier(seed),
});

const setA = Slip39.create(secretA, options(0x40));
const setB = Slip39.create(secretB, options(0x90));

describe("C1: SLIP-39 shares of two sets with one identifier are refused (FUN)", () => {
  it("positive control: a single set recovers its own secret", () => {
    const shares = [...setA[0].slice(0, 2), ...setA[1].slice(0, 2)];
    expect(Array.from(Slip39.recover(shares))).toEqual(Array.from(secretA));
  });
  it("refuses group 0 of set A mixed with group 1 of set B", () => {
    const mixed = [...setA[0].slice(0, 2), ...setB[1].slice(0, 2)];
    expect(() => Slip39.recover(mixed)).toThrow();
  });
});

// Characterisation, not a contract: which secret the mixed input returns, for each input order.
describe("C1 observed result (characterisation)", () => {
  it("returns set A's secret for A-group-0 then B-group-1, and set B's for the reverse", () => {
    const forward = Slip39.recover([...setA[0].slice(0, 2), ...setB[1].slice(0, 2)]);
    const reverse = Slip39.recover([...setB[1].slice(0, 2), ...setA[0].slice(0, 2)]);
    expect(Array.from(forward)).toEqual(Array.from(secretA));
    expect(Array.from(reverse)).toEqual(Array.from(secretB));
  });
});
