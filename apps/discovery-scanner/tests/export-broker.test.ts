// The shell's export broker: it saves a report within the deadline that the vault waits for, and a
// report that is ready only after it is dropped, never saved late, with the answer at the deadline
// that nothing was saved.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RECOVERY_EXPORT_LATE_ERROR,
  RECOVERY_EXPORT_REQUEST,
  RECOVERY_EXPORT_RESULT,
  RECOVERY_EXPORT_TIMEOUT_MS,
  type RecoveryExportBrokerResult,
} from "@ckd/network-boundary/protocol.js";
import { brokerRecoveryExport, EXPORT_WITHOUT_PRESS_ERROR } from "../src/export-broker.js";

const START = Date.UTC(2026, 0, 2, 3, 4, 5);
const STAMP = "2026-01-02T03-04-05-000Z";
const TEXT = "address,balance\n";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.useRealTimers();
});

/** A broker whose workbook is ready `workbook` after it starts, or when the test releases it. */
function harness(workbook: number | "released" = 0) {
  const answers: RecoveryExportBrokerResult[] = [];
  const downloads: { file: Blob; filename: string }[] = [];
  let release: (file: Blob) => void = () => {};
  const createWorkbook = vi.fn(
    (text: string) =>
      new Promise<Blob>((resolve) => {
        const file = new Blob([`workbook of ${text}`]);
        if (workbook === "released") release = resolve;
        else setTimeout(() => resolve(file), workbook);
      }),
  );
  const effects = {
    active: () => true,
    createWorkbook,
    download: (file: Blob, filename: string) => downloads.push({ file, filename }),
    now: () => Date.now(),
    wallClockNow: () => Date.now(),
  };
  return {
    answers,
    downloads,
    createWorkbook,
    release: (file: Blob) => release(file),
    broker: (request: object) =>
      brokerRecoveryExport(request, (result) => answers.push(result), effects),
  };
}

const request = (format: string, deadline = Date.now() + RECOVERY_EXPORT_TIMEOUT_MS) => ({
  type: RECOVERY_EXPORT_REQUEST,
  id: "export-1",
  format,
  text: TEXT,
  deadline,
});
const late = {
  type: RECOVERY_EXPORT_RESULT,
  id: "export-1",
  ok: false,
  error: RECOVERY_EXPORT_LATE_ERROR,
};

describe("the shell's export broker", () => {
  it.each(["csv", "json"])(
    "saves a %s report at once and answers with its name",
    async (format) => {
      const h = harness();
      await h.broker(request(format));
      const filename = `wallet-discovery-report-${STAMP}.${format}`;
      expect(h.downloads.map((download) => download.filename)).toEqual([filename]);
      expect(await h.downloads[0]!.file.text()).toBe(TEXT);
      expect(h.answers).toEqual([
        { type: RECOVERY_EXPORT_RESULT, id: "export-1", ok: true, filename },
      ]);
      // The deadline's timer is gone: nothing more is answered.
      await vi.advanceTimersByTimeAsync(2 * RECOVERY_EXPORT_TIMEOUT_MS);
      expect(h.answers).toHaveLength(1);
    },
  );

  it("names the file by the wall clock while its deadline runs on the shared timeline", async () => {
    const answers: RecoveryExportBrokerResult[] = [];
    const filenames: string[] = [];
    // The shared timeline starts with the page; the wall clock reads START.
    const timeline = 5_000;
    await brokerRecoveryExport(
      request("json", timeline + RECOVERY_EXPORT_TIMEOUT_MS),
      (result) => answers.push(result),
      {
        active: () => true,
        createWorkbook: async () => new Blob([]),
        download: (_file, filename) => filenames.push(filename),
        now: () => timeline,
        wallClockNow: () => Date.now(),
      },
    );
    expect(filenames).toEqual([`wallet-discovery-report-${STAMP}.json`]);
    expect(answers).toMatchObject([{ ok: true, filename: filenames[0] }]);
  });

  it("saves a workbook that is ready before the deadline", async () => {
    const h = harness(RECOVERY_EXPORT_TIMEOUT_MS - 1);
    const done = h.broker(request("xlsx"));
    await vi.advanceTimersByTimeAsync(RECOVERY_EXPORT_TIMEOUT_MS - 1);
    await done;
    expect(h.downloads.map((download) => download.filename)).toEqual([
      `wallet-discovery-report-${STAMP}.xlsx`,
    ]);
    expect(await h.downloads[0]!.file.text()).toBe(`workbook of ${TEXT}`);
    expect(h.answers).toMatchObject([{ ok: true }]);
  });

  it("drops a workbook that is ready only after the deadline, answering at the deadline", async () => {
    const h = harness(RECOVERY_EXPORT_TIMEOUT_MS + 5_000);
    const done = h.broker(request("xlsx"));
    await vi.advanceTimersByTimeAsync(RECOVERY_EXPORT_TIMEOUT_MS - 1);
    expect(h.answers).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.answers).toEqual([late]);
    await vi.advanceTimersByTimeAsync(5_000);
    await done;
    expect(h.downloads).toEqual([]);
    expect(h.answers).toEqual([late]);
  });

  it("drops a workbook that arrives at the deadline before the deadline's timer has run", async () => {
    const h = harness("released");
    const done = h.broker(request("xlsx"));
    // A busy shell: the clock has reached the deadline, but no timer has run yet.
    vi.setSystemTime(START + RECOVERY_EXPORT_TIMEOUT_MS);
    h.release(new Blob(["late workbook"]));
    await done;
    expect(h.downloads).toEqual([]);
    expect(h.answers).toEqual([late]);
    await vi.advanceTimersByTimeAsync(2 * RECOVERY_EXPORT_TIMEOUT_MS);
    expect(h.answers).toEqual([late]);
  });

  it("refuses a request that arrives at or after its deadline without building anything", async () => {
    for (const deadline of [START, START - 1]) {
      const h = harness();
      await h.broker(request("xlsx", deadline));
      expect(h.createWorkbook).not.toHaveBeenCalled();
      expect(h.downloads).toEqual([]);
      expect(h.answers).toEqual([late]);
    }
  });

  it("holds a request to the timeout however far away its deadline is", async () => {
    const h = harness(RECOVERY_EXPORT_TIMEOUT_MS + 1);
    const done = h.broker(request("xlsx", START + 10 * RECOVERY_EXPORT_TIMEOUT_MS));
    await vi.advanceTimersByTimeAsync(RECOVERY_EXPORT_TIMEOUT_MS);
    expect(h.answers).toEqual([late]);
    await vi.advanceTimersByTimeAsync(1);
    await done;
    expect(h.downloads).toEqual([]);
  });

  it("reports a workbook that fails or exceeds the size ceiling, and saves nothing", async () => {
    const failing = harness();
    failing.createWorkbook.mockRejectedValueOnce(new Error("The workbook could not be built."));
    await failing.broker(request("xlsx"));
    const oversized = harness();
    oversized.createWorkbook.mockResolvedValueOnce({ size: 268_435_457 } as Blob);
    await oversized.broker(request("xlsx"));
    for (const [h, error] of [
      [failing, "The workbook could not be built."],
      [oversized, "The export exceeds the 256 MiB safety ceiling."],
    ] as const) {
      expect(h.downloads).toEqual([]);
      expect(h.answers).toEqual([
        { type: RECOVERY_EXPORT_RESULT, id: "export-1", ok: false, error },
      ]);
    }
  });

  it("saves nothing for a request that no press started (AUD-035-SEC007)", async () => {
    const answers: RecoveryExportBrokerResult[] = [];
    const download = vi.fn();
    const createWorkbook = vi.fn(async () => new Blob([]));
    for (const format of ["csv", "json", "xlsx"])
      await brokerRecoveryExport(request(format), (result) => answers.push(result), {
        active: () => false,
        createWorkbook,
        download,
        now: () => Date.now(),
        wallClockNow: () => Date.now(),
      });
    expect(download).not.toHaveBeenCalled();
    expect(createWorkbook).not.toHaveBeenCalled();
    expect(answers).toEqual(
      Array.from({ length: 3 }, () => ({
        type: RECOVERY_EXPORT_RESULT,
        id: "export-1",
        ok: false,
        error: EXPORT_WITHOUT_PRESS_ERROR,
      })),
    );
  });

  it("answers a malformed request and ignores every other message", async () => {
    const h = harness();
    for (const malformed of [
      request("pdf"),
      { ...request("csv"), text: 1 },
      { ...request("csv"), deadline: undefined },
      { ...request("csv"), deadline: Number.NaN },
      { ...request("csv"), deadline: Number.POSITIVE_INFINITY },
    ])
      await h.broker(malformed);
    expect(h.answers).toEqual(
      Array.from({ length: 5 }, () => ({
        type: RECOVERY_EXPORT_RESULT,
        id: "export-1",
        ok: false,
        error: "Malformed export request.",
      })),
    );
    h.answers.length = 0;
    await h.broker({ type: "ckd-recovery-vault-height-v1", height: 100 });
    await h.broker({ type: RECOVERY_EXPORT_REQUEST, format: "csv", text: TEXT });
    expect(h.answers).toEqual([]);
    expect(h.downloads).toEqual([]);
  });
});
