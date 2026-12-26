import { describe, expect, it } from "vitest";
import type { PlatformAddressHistorySnapshot } from "../src/platform-address-history.js";
import {
  directionCountsAgree,
  PlatformProofIndexReconciliation,
} from "../src/platform-proof-index.js";

describe("Platform proof and index reconciliation", () => {
  const proof = { balanceCredits: 9_007_199_254_740_993n, nonce: 12n, proofHeight: 200n };
  const index = {
    explorerBalanceCredits: 9_007_199_254_740_993n,
    explorerNonce: 12,
    indexedHeight: 190,
  };

  it("allows matching accounting at differing proof and index heights", () => {
    const result = new PlatformProofIndexReconciliation(proof, index);
    expect(result.agrees).toBe(true);
    expect(result.status).toBe("proof_and_index_agree");
  });

  it.each([
    { ...index, explorerBalanceCredits: 9_007_199_254_740_992n },
    { ...index, explorerNonce: 13 },
  ])("keeps proof precedence for either disagreement", (different) => {
    const result = new PlatformProofIndexReconciliation(proof, different);
    expect(result.agrees).toBe(false);
    expect(result.status).toBe("proof_takes_precedence");
    expect(proof.balanceCredits).toBe(9_007_199_254_740_993n);
    expect(proof.nonce).toBe(12n);
  });
});

// AUD-048-FUN009: the index's own counts of each direction against the transitions it listed.
describe("Platform index direction counts", () => {
  it.each([
    ["the whole list", [true, true, false], 3, 2, 1, true],
    ["the whole list, counted the other way", [true, true, false], 3, 1, 2, false],
    ["a part, no fewer than were seen", [true, false], 5, 4, 1, true],
    ["a part, fewer than were seen", [true, false], 5, 5, 0, false],
    ["no transition", [], 0, 0, 0, true],
  ] as const)("are compared with %s", (_name, incoming, total, counted, sent, agree) => {
    expect(
      directionCountsAgree({
        transitions: incoming.map((value) => ({
          incoming: value,
        })) as unknown as PlatformAddressHistorySnapshot["transitions"],
        totalTransitions: total,
        incomingTransitions: counted,
        outgoingTransitions: sent,
      }),
    ).toBe(agree);
  });
});
