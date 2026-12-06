// The vault's side of an export: it sends the deadline that it waits for, takes the shell's answer,
// gives up only a moment after the deadline, saying that the export did not complete, and corrects
// that when the shell's answer that it saved the file still arrives.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RECOVERY_EXPORT_ANSWER_GRACE_MS,
  RECOVERY_EXPORT_LATE_ERROR,
  RECOVERY_EXPORT_REQUEST,
  RECOVERY_EXPORT_RESULT,
  RECOVERY_EXPORT_TIMEOUT_MS,
} from "@ckd/network-boundary/iframe-protocol.js";
import { attachShellPort } from "@ckd/network-boundary/shell-link.js";

// The client listens to the shell link when it loads in a framed window, so the window comes first.
vi.stubGlobal("window", { parent: {} });
const { requestRecoveryExport, RECOVERY_EXPORT_LATE_ANSWER_MS } =
  await import("../src/download-client.js");

const START = Date.UTC(2026, 0, 2, 3, 4, 5);
// The vault's end of the shell link: the link sets onmessage and calls postMessage only.
const port = {
  postMessage: vi.fn<(message: Record<string, unknown>) => void>(),
  onmessage: null as ((event: { data: unknown }) => void) | null,
};
attachShellPort(port as unknown as MessagePort);

/** The id of the request just sent, and a way to answer it as the shell does. */
function lastRequest() {
  const id = port.postMessage.mock.lastCall?.[0].id as string;
  return {
    id,
    answer: (result: object) =>
      port.onmessage?.({ data: { type: RECOVERY_EXPORT_RESULT, id, ...result } }),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describe("the vault's export requests", () => {
  it("sends the deadline that it waits for, on the time both documents share, and takes the shell's answer", async () => {
    // HR-Time's shared timeline, which a step of the system clock leaves alone.
    const before = performance.timeOrigin + performance.now();
    const saved = requestRecoveryExport("address,balance\n", "csv", () => {});
    const after = performance.timeOrigin + performance.now();
    const request = port.postMessage.mock.lastCall?.[0];
    expect(request).toEqual({
      type: RECOVERY_EXPORT_REQUEST,
      id: expect.any(String),
      format: "csv",
      text: "address,balance\n",
      deadline: expect.any(Number),
    });
    expect(request?.deadline).toBeGreaterThanOrEqual(before + RECOVERY_EXPORT_TIMEOUT_MS);
    expect(request?.deadline).toBeLessThanOrEqual(after + RECOVERY_EXPORT_TIMEOUT_MS);
    lastRequest().answer({ ok: true, filename: "wallet-discovery-report.csv" });
    await expect(saved).resolves.toBe("wallet-discovery-report.csv");
  });

  it("reports the shell's answer that the export did not complete", async () => {
    const failed = requestRecoveryExport("{}", "xlsx", () => {});
    lastRequest().answer({ ok: false, error: RECOVERY_EXPORT_LATE_ERROR });
    await expect(failed).rejects.toThrow(RECOVERY_EXPORT_LATE_ERROR);
  });

  it("gives up a moment after the deadline when the shell is silent, at the limit", async () => {
    let outcome: unknown;
    const silent = requestRecoveryExport("{}", "json", () => {}).then(
      (filename) => (outcome = filename),
      (cause: unknown) => (outcome = cause),
    );
    await vi.advanceTimersByTimeAsync(
      RECOVERY_EXPORT_TIMEOUT_MS + RECOVERY_EXPORT_ANSWER_GRACE_MS - 1,
    );
    expect(outcome).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    await silent;
    expect(outcome).toEqual(new Error(RECOVERY_EXPORT_LATE_ERROR));
  });

  it("corrects an export it gave up on when the shell's answer that it saved the file arrives", async () => {
    const savedLate = vi.fn();
    const gaveUp = expect(requestRecoveryExport("{}", "json", savedLate)).rejects.toThrow(
      RECOVERY_EXPORT_LATE_ERROR,
    );
    const { answer } = lastRequest();
    await vi.advanceTimersByTimeAsync(RECOVERY_EXPORT_TIMEOUT_MS + RECOVERY_EXPORT_ANSWER_GRACE_MS);
    await gaveUp;
    // The vault's thread was busy when the shell answered: the answer arrives after the vault's
    // timer, and corrects what the page said, once.
    answer({ ok: true, filename: "late.json" });
    answer({ ok: true, filename: "late.json" });
    expect(savedLate).toHaveBeenCalledOnce();
    expect(savedLate).toHaveBeenCalledWith("late.json");
  });

  it("corrects an answer that arrives inside the minute it keeps the id, at its last millisecond", async () => {
    const savedLate = vi.fn();
    const gaveUp = expect(requestRecoveryExport("{}", "json", savedLate)).rejects.toThrow(
      RECOVERY_EXPORT_LATE_ERROR,
    );
    const { answer } = lastRequest();
    await vi.advanceTimersByTimeAsync(RECOVERY_EXPORT_TIMEOUT_MS + RECOVERY_EXPORT_ANSWER_GRACE_MS);
    await gaveUp;
    await vi.advanceTimersByTimeAsync(RECOVERY_EXPORT_LATE_ANSWER_MS - 1);
    answer({ ok: true, filename: "last-moment.json" });
    expect(savedLate).toHaveBeenCalledWith("last-moment.json");
  });

  it("keeps a given-up export's id for its late answer only, and takes no late refusal as saved", async () => {
    const refusedLate = vi.fn();
    const refused = expect(requestRecoveryExport("{}", "csv", refusedLate)).rejects.toThrow(
      RECOVERY_EXPORT_LATE_ERROR,
    );
    const refusal = lastRequest();
    const expiredLate = vi.fn();
    const expired = expect(requestRecoveryExport("{}", "csv", expiredLate)).rejects.toThrow(
      RECOVERY_EXPORT_LATE_ERROR,
    );
    const expiry = lastRequest();
    await vi.advanceTimersByTimeAsync(RECOVERY_EXPORT_TIMEOUT_MS + RECOVERY_EXPORT_ANSWER_GRACE_MS);
    await refused;
    await expired;
    refusal.answer({ ok: false, error: RECOVERY_EXPORT_LATE_ERROR });
    expect(refusedLate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(RECOVERY_EXPORT_LATE_ANSWER_MS);
    expiry.answer({ ok: true, filename: "too-late.csv" });
    expect(expiredLate).not.toHaveBeenCalled();
  });
});
