// The totals of a token history count each movement once (AUD-036-FUN003): two events of one
// transaction are two movements of one transaction, and one event read twice fails the history.
import { describe, expect, it } from "vitest";
import { TransferTotals } from "../src/tokens/history/transfer-totals.js";
import type { TokenNetworkFacts } from "../src/tokens/token-facts.js";

/** The facts the totals read: the symbol, the identifier and the network. */
const FACTS = {
  symbol: "USDC",
  idLabel: "contract",
  id: "0x0000000000000000000000000000000000000001",
  name: "Example",
  decimals: 6,
} as TokenNetworkFacts;

const fail = (reason: string) => new Error(reason);
const TIME = "2026-01-01T00:00:00.000Z";

describe("TransferTotals", () => {
  it("sums two events of one transaction once each and counts their transaction once", () => {
    const totals = new TransferTotals(FACTS, fail);
    totals.add({ transaction: "0xaa", event: "0xaa:1", time: TIME, received: 5n, sent: 0n });
    totals.add({ transaction: "0xaa", event: "0xaa:2", time: TIME, received: 7n, sent: 0n });
    const history = totals.result("Example", true, "");
    expect(history.totalReceivedAtomic).toBe("12");
    expect(history.transactionCount).toBe(1);
  });

  it("fails on one event read twice instead of counting it twice", () => {
    const totals = new TransferTotals(FACTS, fail);
    const transfer = { transaction: "0xaa", event: "0xaa:1", time: TIME, received: 5n, sent: 0n };
    totals.add(transfer);
    expect(() => totals.add(transfer)).toThrow("a transfer read twice");
    expect(totals.result("Example", true, "").totalReceivedAtomic).toBe("5");
  });
});
