import { afterEach, describe, expect, it, vi } from "vitest";
import { selfTestTable } from "@ckd/ui/full-self-test-report.js";
import { FullSelfTestSection } from "../src/ui/full-self-test.js";
import { RecoveryJobGate } from "../src/ui/recovery-job-gate.js";

/** The few element features the full self-test section uses. */
class FakeElement extends EventTarget {
  disabled = false;
  hidden = true;
  textContent = "";
  readonly attributes = new Set<string>();
  readonly ownerDocument = new EventTarget();
  setAttribute(name: string): void {
    this.attributes.add(name);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  readonly classes = new Set<string>();
  readonly classList = {
    add: (name: string): void => void this.classes.add(name),
    remove: (name: string): void => void this.classes.delete(name),
  };
  readonly children: unknown[] = [];
  replaceChildren(...nodes: unknown[]): void {
    this.children.length = 0;
    this.children.push(...nodes);
  }
  append(...nodes: unknown[]): void {
    this.children.push(...nodes);
  }
  click(): void {
    this.dispatchEvent(new Event("click"));
  }
}

/** A table section: its rows, each with its cells' text. */
function fakeSection() {
  const rows: { className: string; cells: { textContent: string }[] }[] = [];
  return {
    rows,
    insertRow() {
      const row = {
        className: "",
        cells: [] as { textContent: string }[],
        insertCell() {
          const cell = { textContent: "" };
          row.cells.push(cell);
          return cell;
        },
        append(cell: { textContent: string }) {
          row.cells.push(cell);
        },
      };
      rows.push(row);
      return row;
    },
  };
}

function fakeTable() {
  const head = fakeSection();
  const body = fakeSection();
  return { className: "", head, body, createTHead: () => head, createTBody: () => body };
}

function install(
  startupChecks: () => Promise<{ checks: string[]; durationMs: number }>,
  jobs?: RecoveryJobGate,
) {
  const elements = {
    "full-self-test": new FakeElement(),
    "full-self-test-status": new FakeElement(),
    "full-self-test-result": new FakeElement(),
    "full-self-test-summary": new FakeElement(),
    "full-self-test-results": new FakeElement(),
    "full-self-test-results-title": new FakeElement(),
  };
  vi.stubGlobal("document", {
    querySelector: (selector: string) =>
      elements[selector.slice(1) as keyof typeof elements] ?? null,
    createElement: (name: string) =>
      name === "table" ? fakeTable() : { className: "", scope: "", textContent: "" },
  });
  vi.stubGlobal("performance", { now: () => 0 });
  const section = new FullSelfTestSection(startupChecks, jobs);
  return {
    section,
    button: elements["full-self-test"],
    status: elements["full-self-test-status"],
    summary: elements["full-self-test-summary"],
    results: elements["full-self-test-results"],
    resultsTitle: elements["full-self-test-results-title"],
    result: elements["full-self-test-result"],
  };
}

/** Lets the section's awaited promises settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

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
    const table = result.children[0] as ReturnType<typeof fakeTable>;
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
    ]) as unknown as ReturnType<typeof fakeTable>;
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
