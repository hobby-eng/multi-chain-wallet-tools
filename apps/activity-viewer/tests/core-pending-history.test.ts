// A Dash Core address with confirmed transactions and one pending one: the ledger counts both and
// says how many the display limit leaves out, a pending-only address never reads "1 of 0", and the
// status line, the JSON and the CSV carry the same counts (AUD-042-FUN002). Synthetic DashScan
// answers; no network.
import { describe, expect, it } from "vitest";
import { queryCoreAddress } from "@ckd/dash-network/public-address.js";
import { assertPublicLookupInput } from "@ckd/secret-boundary/public-input-guard.js";
import { ActivityViewerFixture } from "../../../test/support/activity-viewer-fixture.js";
import { DashScanCoreFixture } from "../../../test/support/dashscan-core-fixture.js";
import { runDashCoreActivity } from "../src/dash-core-activity.js";
import { createViewerExport } from "../src/export.js";
import { csvRecords } from "./export-test-support.js";

const generatedAt = new Date("2026-09-01T21:30:00.000Z");

/** A Core lookup of an address with `confirmed` confirmed and one pending transaction. */
async function lookUp(confirmed: number, limit: number) {
  const { page, view } = new ActivityViewerFixture();
  view.historyLimitInput.value = String(limit);
  const state = await runDashCoreActivity(
    {
      view,
      assertPublicLookupInput,
      cancelled: () => false,
      queryCoreAddress: (address, network, historyLimit, signal) =>
        queryCoreAddress(
          address,
          network,
          historyLimit,
          signal,
          DashScanCoreFixture.pendingHistory(confirmed),
        ),
    },
    "mainnet",
    DashScanCoreFixture.address,
    new AbortController().signal,
  );
  const text = (id: string): string => page.querySelector(`#${id}`)!.text.trim();
  const total = page
    .querySelector("#viewer-summary")!
    .children.find((card) => typeof card !== "string" && card.text.includes("Transactions total"));
  return {
    state,
    ledger: text("viewer-ledger-order"),
    completeness: text("viewer-completeness"),
    status: text("viewer-status"),
    total: typeof total === "string" ? "" : total?.text,
  };
}

const COMPLETE = "The complete transaction list reported for this address is displayed.";

describe("a Core address history with a pending transaction", () => {
  it("says that the display limit leaves the oldest confirmed transaction out", async () => {
    const shown = await lookUp(150, 150);
    expect(shown.ledger).toBe("Newest 150 of 151 · 1 pending");
    expect(shown.completeness).toBe(
      "Totals cover the full address history. The ledger shows the newest 150 of 151 transactions because the display limit is 150; 1 is not shown.",
    );
    expect(shown.total).toContain("151");
    expect(shown.status).toBe(
      "Address query complete. 151 transactions reported, 1 of them pending; 150 loaded.",
    );
  });

  it.each([
    [150, 200, "Newest 151 of 151 · 1 pending"],
    [149, 150, "Newest 150 of 150 · 1 pending"],
    [0, 20, "Newest 1 of 1 · 1 pending"],
  ] as const)(
    "shows %i confirmed and the pending transaction at a %i-row limit as a complete list",
    async (confirmed, limit, ledger) => {
      const shown = await lookUp(confirmed, limit);
      expect(shown.ledger).toBe(ledger);
      expect(shown.completeness).toBe(COMPLETE);
    },
  );

  it.each([
    [150, 150, 1],
    [150, 200, 0],
    [0, 20, 0],
  ] as const)(
    "exports %i confirmed, one pending and the rows a %i-row limit leaves out",
    async (confirmed, limit, omitted) => {
      const { state } = await lookUp(confirmed, limit);
      const json = JSON.parse(createViewerExport(state, "json", generatedAt).text) as {
        data: Record<string, unknown>;
      };
      expect(json.data).toMatchObject({
        transactionCount: confirmed,
        pendingCount: 1,
        omittedCount: omitted,
      });
      const summary = csvRecords(createViewerExport(state, "csv", generatedAt).text).find(
        ({ record_type }) => record_type === "address_summary",
      );
      expect(summary?.metadata).toContain(`transaction_count=${confirmed}`);
      expect(summary?.metadata).toContain("pending_transaction_count=1");
      expect(summary?.metadata).toContain(`omitted_transaction_count=${omitted}`);
    },
  );
});
