// A batch that names one Dash Core hash lookup in several spellings: the Orchard boundary, which
// numbers the batch's lines, makes it one lookup and so one result and one export row.
import { afterEach, describe, expect, it } from "vitest";
import { boundary, closeBoundaries } from "./orchard-boundary-fixture.js";

afterEach(closeBoundaries);

describe("one hash lookup in several spellings in a batch (AUD-038-API001)", () => {
  it("crosses once, as first typed, beside the batch's other lookups", async () => {
    const hash = "ab".repeat(32);
    const loop = boundary();
    loop.client.selectDashType("auto", "testnet");
    loop.type(
      "batch",
      [
        `txid:${hash}`,
        `TXID:0x${hash.toUpperCase()}`,
        "yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt",
        `txid : ${hash}`,
        `protx:${hash}`,
      ].join("\n"),
    );
    await loop.client.settle();
    expect(loop.client.batchSummary()).toEqual({ lines: 3, orchard: false });
    const batch = await loop.client.prepare("testnet", "none", "batch");
    expect(batch.batch).toEqual([
      { kind: "public", value: `txid:${hash}`, id: "query-1", line: 1 },
      { kind: "public", value: "yRd4FhXfVGHXpsuZXPNkMrfD9GVj46pnjt", id: "query-2", line: 3 },
      { kind: "public", value: `protx:${hash}`, id: "query-3", line: 5 },
    ]);
  });
});
