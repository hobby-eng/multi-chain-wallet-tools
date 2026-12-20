import { describe, expect, it } from "vitest";
import { canonicalCoreHashText } from "@ckd/dash-network/core-hash-lookup-input.js";
import {
  assertBatchSize,
  distinctViewerBatchInputs,
  mapViewerBatchTasks,
  parseViewerConcurrency,
} from "../src/batch.js";

describe("Activity Viewer batch helpers", () => {
  it("keeps source lines, removes blank lines, and de-duplicates exact inputs", () => {
    expect(distinctViewerBatchInputs(" first\n\nsecond\r\nfirst\n third ")).toEqual([
      { id: "query-1", line: 1, value: "first" },
      { id: "query-2", line: 3, value: "second" },
      { id: "query-3", line: 5, value: "third" },
    ]);
  });

  it("reads one hash lookup in several spellings as one input, and other lines as typed", () => {
    const hash = "ab".repeat(32);
    const lines = [`txid:${hash}`, `TXID:${hash.toUpperCase()}`, `txid: 0x${hash}`, "XyZ", "xyz"];
    expect(distinctViewerBatchInputs(lines.join("\n"), canonicalCoreHashText)).toEqual([
      { id: "query-1", line: 1, value: `txid:${hash}` },
      { id: "query-2", line: 4, value: "XyZ" },
      { id: "query-3", line: 5, value: "xyz" },
    ]);
  });

  it("rejects empty batches, batches over their limit and invalid concurrency", () => {
    expect(() => assertBatchSize(distinctViewerBatchInputs("\n  \n"))).toThrow(
      "at least one lookup value",
    );
    const lines = (count: number): string =>
      Array.from({ length: count }, (_, at) => `line-${at}`).join("\n");
    expect(assertBatchSize(distinctViewerBatchInputs(lines(100)))).toHaveLength(100);
    // Repeated lines count once.
    expect(() => assertBatchSize(distinctViewerBatchInputs(`${lines(100)}\nline-0`))).not.toThrow();
    expect(() => assertBatchSize(distinctViewerBatchInputs(lines(101)))).toThrow(
      "A batch takes at most 100 distinct lines.",
    );
    expect(() => parseViewerConcurrency("0")).toThrow("1 to 5");
    expect(() => parseViewerConcurrency("6")).toThrow("1 to 5");
    expect(parseViewerConcurrency("3")).toBe(3);
  });

  it("preserves input order and isolates task failures", async () => {
    let active = 0;
    let highestActive = 0;
    const results = await mapViewerBatchTasks([30, 10, 20], 2, async (delay, index) => {
      active += 1;
      highestActive = Math.max(highestActive, active);
      await new Promise((resolve) => setTimeout(resolve, delay));
      active -= 1;
      if (index === 1) throw new Error("fixture failure");
      return index;
    });
    expect(highestActive).toBe(2);
    expect(results[0]).toEqual({ status: "fulfilled", value: 0 });
    expect(results[1]).toMatchObject({ status: "rejected", reason: expect.any(Error) });
    expect(results[2]).toEqual({ status: "fulfilled", value: 2 });
  });
});
