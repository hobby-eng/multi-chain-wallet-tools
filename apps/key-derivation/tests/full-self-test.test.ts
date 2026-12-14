import { afterEach, describe, expect, it, vi } from "vitest";
import { selfTestTable } from "@ckd/ui/full-self-test-report.js";
import {
  settle,
  stubFullSelfTestPage,
  type FakeTable,
} from "@ckd/test-support/full-self-test-page.js";
import { installFullSelfTest } from "../src/ui/full-self-test.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";

function install(
  startupChecks: () => Promise<{ checks: string[]; durationMs: number }>,
  jobs?: RecoveryJobGate,
) {
  const page = stubFullSelfTestPage();
  return { section: installFullSelfTest(startupChecks, jobs), ...page };
}

describe("the full self-test section", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports a failure to the page, which closes its controls (AUD-023-SEC001)", async () => {
    const { section, button, status, summary, results, resultsTitle } = install(() =>
      Promise.reject(new Error("Cryptographic self-test failed: BIP85 WIF.")),
    );
    const failures: unknown[] = [];
    section.onFailure((cause) => failures.push(cause));
    section.enabled = true;
    button.click();
    await settle();
    expect(status.textContent).toBe("Failed: BIP85 WIF");
    expect(summary.textContent).toBe("Full: failed");
    expect(summary.classes.has("failed")).toBe(true);
    // The results open on the failed check's row.
    expect(results.hidden).toBe(false);
    expect(results.attributes.has("open")).toBe(true);
    // The title counts the checks that passed apart from the one that failed.
    expect(resultsTitle.textContent).toBe("Full self-test results (0 passed, 1 failed)");
    expect(failures).toHaveLength(1);
  });

  it("heads the results table with its columns and clears the last result on a new run", async () => {
    let finish!: () => void;
    let runs = 0;
    const startupChecks = vi.fn(() => {
      runs += 1;
      return runs === 1
        ? Promise.resolve({ checks: ["BIP39"], durationMs: 1 })
        : new Promise<{ checks: string[]; durationMs: number }>((resolve) => {
            finish = () => resolve({ checks: ["BIP39"], durationMs: 1 });
          });
    });
    const { section, button, summary, result } = install(startupChecks);
    section.enabled = true;
    button.click();
    await settle();
    const table = result.children[0] as FakeTable;
    // The startup checks carry no time of their own, so the table has no Time column.
    expect(table.head.rows.map((row) => row.cells.map((cell) => cell.textContent))).toEqual([
      ["Check", "Detail"],
    ]);
    expect(table.body.rows[0]?.cells[0]?.textContent).toBe("✓ BIP39");
    expect(summary.textContent).toBe("Full: 1 passed · 0 ms");
    button.click();
    await settle();
    expect(summary.textContent).toBe("Full: running…");
    expect(summary.classes.has("passed")).toBe(false);
    finish();
    await settle();
    expect(summary.textContent).toBe("Full: 1 passed · 0 ms");
  });

  it("gives a self-test table a Time column where a row has a time", () => {
    install(() => Promise.resolve({ checks: [], durationMs: 0 }));
    const table = selfTestTable([
      { name: "MnemoCode: cards", detail: "3 cases", milliseconds: 12.4 },
      { name: "Page check" },
    ]) as unknown as FakeTable;
    expect(table.head.rows[0]?.cells.map((cell) => cell.textContent)).toEqual([
      "Check",
      "Detail",
      "Time",
    ]);
    expect(table.body.rows.map((row) => row.cells.map((cell) => cell.textContent))).toEqual([
      ["✓ MnemoCode: cards", "3 cases", "12 ms"],
      ["✓ Page check", "", ""],
    ]);
  });

  it("does not report a pass as a failure, and a double click runs it once", async () => {
    const startupChecks = vi.fn(() => Promise.resolve({ checks: ["BIP39"], durationMs: 1 }));
    const { section, button, status, summary } = install(startupChecks);
    const failures: unknown[] = [];
    section.onFailure((cause) => failures.push(cause));
    section.enabled = true;
    button.click();
    button.click();
    await settle();
    expect(startupChecks).toHaveBeenCalledOnce();
    expect(status.textContent).toBe("Every check passed: 1 check in 0 ms");
    expect(summary.textContent).toBe("Full: 1 passed · 0 ms");
    expect(failures).toHaveLength(0);
    expect(button.disabled).toBe(false);
  });

  it("runs as the one heavy job and waits for another (AUD-023-UI002)", async () => {
    const jobs = new RecoveryJobGate();
    jobs.setReady(true);
    let finish!: () => void;
    const startupChecks = vi.fn(
      () =>
        new Promise<{ checks: string[]; durationMs: number }>((resolve) => {
          finish = () => resolve({ checks: ["BIP39"], durationMs: 1 });
        }),
    );
    const { section, button, status } = install(startupChecks, jobs);
    section.enabled = true;

    button.click();
    await settle();
    expect(jobs.runningJob).toBe("The full self-test");
    expect(button.disabled).toBe(true);
    await expect(jobs.runHeavy("The MHFE self-test", () => Promise.resolve())).rejects.toThrow(
      /The full self-test is running/u,
    );
    finish();
    await settle();
    expect(jobs.runningJob).toBeNull();
    expect(button.disabled).toBe(false);

    // Another heavy job closes the button, and a press meanwhile starts nothing.
    let release!: () => void;
    const other = jobs.runHeavy(
      "The MHFE self-test",
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    expect(button.disabled).toBe(true);
    button.click();
    await settle();
    expect(startupChecks).toHaveBeenCalledOnce();
    expect(status.textContent).toBe(
      "The MHFE self-test is running. Run the full self-test when it ends.",
    );
    release();
    await other;
    expect(button.disabled).toBe(false);
  });
});
