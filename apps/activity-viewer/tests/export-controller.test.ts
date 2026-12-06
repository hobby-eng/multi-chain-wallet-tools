import { describe, expect, it, vi } from "vitest";
import { PublicExportSession } from "@ckd/export/public-export-session.js";
import { createViewerExportController } from "../src/export-controller.js";

// A workbook export belongs to the results it was started for: when they are cleared or replaced
// while it is built, nothing is saved and nothing is said (AUD-024-API004). Synthetic results and
// a deferred workbook builder; no real export.

/** The controller over synthetic results; with `session`, the shared session of an integrated owner. */
function setup(session?: PublicExportSession) {
  let current: object | null = { synthetic: "first results" };
  session?.replace(current);
  let finish!: (file: { blob: Blob; filename: string }) => void;
  let fail!: (cause: Error) => void;
  const clicks = new Map<string, () => void>();
  const button = (name: string) => ({
    addEventListener: (_event: string, handler: () => void) => clicks.set(name, handler),
  });
  const view = {
    exportCsvButton: button("csv"),
    exportXlsxButton: button("xlsx"),
    exportJsonButton: button("json"),
    setStatus: vi.fn(),
    showError: vi.fn(),
    setExportBusy: vi.fn(),
    setExportAvailable: vi.fn(),
  };
  const downloadBlob = vi.fn();
  const build = vi.fn(
    () =>
      new Promise((resolve, reject) => {
        finish = resolve;
        fail = reject;
      }),
  );
  createViewerExportController({
    view: view as never,
    state: () => current as never,
    ...(session === undefined ? {} : { session }),
    createTextExport: vi.fn() as never,
    createWorkbookExport: build as never,
    downloadBlob,
    downloadText: vi.fn(),
  }).install();
  const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));
  return {
    view,
    build,
    downloadBlob,
    settle,
    // The workbook is built in the task after the click's, once the status could paint.
    start: async () => {
      clicks.get("xlsx")!();
      await settle();
    },
    replace: (results: object | null) => {
      current = results;
    },
    results: () => current,
    finish: () => finish({ blob: new Blob(["synthetic"]), filename: "synthetic.xlsx" }),
    fail: () => fail(new Error("synthetic failure")),
  };
}

/** Clicks the workbook export without waiting for the task after it. */
function clicksXlsx(page: ReturnType<typeof setup>): void {
  void page.start();
}

/** Lets every queued microtask run, but no task. */
async function flushMicrotasks(): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
}

describe("the Activity Viewer's workbook export", () => {
  it("shows its status a task before it builds the workbook, which holds the page's thread", async () => {
    const page = setup();
    clicksXlsx(page);
    expect(page.view.setStatus).toHaveBeenLastCalledWith("Building XLSX workbook locally…");
    // A microtask's turn would not let the page run its input or paint: the build waits a task.
    await flushMicrotasks();
    expect(page.build).not.toHaveBeenCalled();
    await page.settle();
    expect(page.build).toHaveBeenCalledOnce();
  });

  for (const replacement of [null, { synthetic: "newer results" }])
    it(`builds nothing for results ${replacement === null ? "cleared" : "replaced"} in the turn before the build`, async () => {
      const page = setup();
      clicksXlsx(page);
      // Clear, or Submit of a new lookup, queued while the status was set, runs in that turn.
      page.replace(replacement);
      await page.settle();
      await page.settle();
      expect(page.build).not.toHaveBeenCalled();
      expect(page.downloadBlob).not.toHaveBeenCalled();
      expect(page.view.showError).not.toHaveBeenCalled();
    });

  it("builds nothing when the shared session takes the same results anew in that turn", async () => {
    const session = new PublicExportSession();
    const page = setup(session);
    clicksXlsx(page);
    session.replace(page.results());
    await page.settle();
    await page.settle();
    expect(page.build).not.toHaveBeenCalled();
    expect(page.downloadBlob).not.toHaveBeenCalled();
  });

  it("saves and reports the workbook of the results still shown", async () => {
    const page = setup();
    await page.start();
    page.finish();
    await page.settle();
    expect(page.downloadBlob).toHaveBeenCalledOnce();
    expect(page.view.setStatus).toHaveBeenLastCalledWith(
      "Exported synthetic.xlsx. No private or viewing-key input is included.",
    );
  });

  for (const replacement of [null, { synthetic: "newer results" }])
    it(`saves nothing for results ${replacement === null ? "cleared" : "replaced"} meanwhile`, async () => {
      const page = setup();
      await page.start();
      page.replace(replacement);
      page.finish();
      await page.settle();
      expect(page.downloadBlob).not.toHaveBeenCalled();
      expect(page.view.setStatus).not.toHaveBeenCalledWith(expect.stringMatching(/^Exported/u));
    });

  it("reports no failure of an export of results replaced meanwhile", async () => {
    const page = setup();
    await page.start();
    page.replace({ synthetic: "newer results" });
    page.fail();
    await page.settle();
    expect(page.view.showError).not.toHaveBeenCalled();
  });
});
