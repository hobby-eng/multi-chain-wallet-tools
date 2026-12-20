import { describe, expect, it } from "vitest";
import { emptyRecoveryHistory } from "@ckd/network-boundary/recovery-history.js";
import type { RecoveryHistory } from "@ckd/public-data-providers/types.js";
import type { AddressResult } from "../src/external-activity.js";
import { completenessText } from "../src/external-result-summary.js";

/** A Bitcoin lookup of `address` whose history reads as `history`. */
function lookup(address: string, history: Partial<RecoveryHistory>): AddressResult {
  return {
    coin: "bitcoin",
    address,
    balanceAtomic: 0n,
    nonce: null,
    blockHeight: null,
    history: { ...emptyRecoveryHistory("BTC", "sat", 8), ...history },
  };
}

// As the provider gives them: a history whose pages ran past their limit keeps the address
// summary's lifetime totals and withholds its dates; a complete one has both; a failed one neither.
const CAPPED = lookup("capped", {
  status: "partial",
  totalReceivedAtomic: "999",
  totalSentAtomic: "0",
  transactionCount: 999,
});
const COMPLETE = lookup("complete", {
  status: "complete",
  totalReceivedAtomic: "1000",
  totalSentAtomic: "1000",
  transactionCount: 2,
  firstSeen: "2023-11-14T22:13:20.000Z",
  lastSeen: "2023-11-14T22:13:21.000Z",
});
const WITHHELD = lookup("withheld", { status: "partial" });
const FAILED = lookup("failed", { status: "unavailable" });

describe("the completeness line of the Viewer summary (AUD-039-UI004)", () => {
  it("keeps the lifetime totals of a capped history and says only its dates are unknown", () => {
    for (const loaded of [[CAPPED], [CAPPED, COMPLETE]]) {
      const text = completenessText({}, loaded);
      expect(text).toContain("Lifetime totals are known;");
      expect(text).toContain("dates of a history not read in full are unknown, not inferred.");
      expect(text).not.toContain("Lifetime totals and dates are unknown");
    }
  });

  it("calls the totals unknown where any history withholds them", () => {
    for (const loaded of [[WITHHELD], [FAILED], [CAPPED, WITHHELD], [CAPPED, COMPLETE, FAILED]])
      expect(completenessText({}, loaded)).toContain(
        "Lifetime totals and dates are unknown, not inferred.",
      );
  });
});
