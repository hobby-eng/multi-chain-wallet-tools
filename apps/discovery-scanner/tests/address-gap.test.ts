// A gap that the end of the index space cuts short makes its section partial, whatever the width
// of the gap: the 20-address post-use gap or a look-ahead of its own.
import { describe, expect, it } from "vitest";
import { BIP32_BRANCH_SIZE } from "@ckd/core/bip32-limits.js";
import { AddressGapTracker } from "../src/address-gap.js";
import { CARDANO_STAKE_KEY_LOOKAHEAD } from "../src/coins/cardano/coin.js";

describe("AddressGapTracker", () => {
  // AUD-036-FUN006: Cardano's stake keys /2/1… have a look-ahead of their own.
  it("marks a look-ahead that the last stake key cuts short, as Cardano's further keys use it", () => {
    const span = CARDANO_STAKE_KEY_LOOKAHEAD + 1;
    const last = BIP32_BRANCH_SIZE - 2; // Offset of /2/2147483647: offset 0 is /2/1.
    const tracker = new AddressGapTracker();
    expect(tracker.extend(span, 10, BIP32_BRANCH_SIZE - 1, span)).toBe(10 + 1 + span);
    expect(tracker.state).toBe("complete");
    expect(tracker.extend(span, last, BIP32_BRANCH_SIZE - 1, span)).toBe(BIP32_BRANCH_SIZE - 1);
    expect(tracker.state).toBe("partial");
    expect(tracker.warning).toBeDefined();
  });

  it("keeps the 20-address gap where no width is given", () => {
    const tracker = new AddressGapTracker();
    expect(tracker.extend(20, 5)).toBe(26);
    expect(tracker.truncated).toBe(false);
  });
});
