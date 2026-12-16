import { onShellMessage, postToShell } from "@ckd/network-boundary/shell-link.js";
import {
  exportClockNow,
  isRecoveryExportFormat,
  RECOVERY_EXPORT_ANSWER_GRACE_MS,
  RECOVERY_EXPORT_LATE_ERROR,
  RECOVERY_EXPORT_REQUEST,
  RECOVERY_EXPORT_RESULT,
  RECOVERY_EXPORT_TIMEOUT_MS,
  type RecoveryExportBrokerFormat,
  type RecoveryExportBrokerResult,
} from "@ckd/network-boundary/iframe-protocol.js";

/**
 * How long the vault keeps the id of an export it gave up on. The shell's answer to it is late only
 * because this thread was busy when the answer arrived; an answer that arrives later, the thread
 * busy for longer still, is dropped, and the file stays reported as not saved.
 */
export const RECOVERY_EXPORT_LATE_ANSWER_MS = 60_000;

const pending = new Map<
  string,
  {
    resolve(filename: string): void;
    reject(cause: Error): void;
    timer: ReturnType<typeof setTimeout>;
  }
>();
/** The exports the vault gave up on, by id, each with what to do if it was saved after all. */
const givenUp = new Map<
  string,
  { savedLate(filename: string): void; timer: ReturnType<typeof setTimeout> }
>();
let sequence = 0;

if (typeof window !== "undefined") {
  onShellMessage((data) => {
    const result = data as Partial<RecoveryExportBrokerResult>;
    if (
      result.type !== RECOVERY_EXPORT_RESULT ||
      typeof result.id !== "string" ||
      typeof result.ok !== "boolean"
    )
      return;
    const saved = result.ok && typeof result.filename === "string" ? result.filename : null;
    const late = givenUp.get(result.id);
    if (late !== undefined) {
      givenUp.delete(result.id);
      clearTimeout(late.timer);
      // The shell saved the file just before the deadline, while this thread was too busy to take
      // its answer: the page said that no file was saved and now corrects it.
      if (saved !== null) late.savedLate(saved);
      return;
    }
    const request = pending.get(result.id);
    if (request === undefined) return;
    pending.delete(result.id);
    clearTimeout(request.timer);
    if (saved !== null) request.resolve(saved);
    else
      request.reject(
        new Error(
          typeof result.error === "string"
            ? result.error
            : "The isolated export broker rejected the report.",
        ),
      );
  });
}

/**
 * Sends report text to the trusted top-level shell. The Secret Vault cannot
 * create a URL or navigate/download by itself because its sandbox omits
 * allow-downloads and its CSP denies every network connection. The shell saves
 * a request only right after a press (export-broker.ts), so it is sent as the
 * Export button is pressed. The request
 * carries its deadline: the shell saves nothing after it and answers then, and
 * the vault waits a little longer for that answer. When the vault gives up
 * (RECOVERY_EXPORT_LATE_ERROR) and the shell's answer that it saved the file
 * still arrives, within RECOVERY_EXPORT_LATE_ANSWER_MS, `savedLate` receives
 * the file's name.
 */
export function requestRecoveryExport(
  text: string,
  format: RecoveryExportBrokerFormat,
  savedLate: (filename: string) => void,
): Promise<string> {
  if (typeof text !== "string" || !isRecoveryExportFormat(format)) {
    return Promise.reject(new Error("Invalid recovery export request."));
  }
  if (window.parent === window)
    return Promise.reject(
      new Error("Recovery exports require the isolated top-level download broker."),
    );
  const id = `export-${++sequence}`;
  const deadline = exportClockNow() + RECOVERY_EXPORT_TIMEOUT_MS;
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      givenUp.set(id, {
        savedLate,
        timer: setTimeout(() => givenUp.delete(id), RECOVERY_EXPORT_LATE_ANSWER_MS),
      });
      reject(new Error(RECOVERY_EXPORT_LATE_ERROR));
    }, RECOVERY_EXPORT_TIMEOUT_MS + RECOVERY_EXPORT_ANSWER_GRACE_MS);
    pending.set(id, { resolve, reject, timer });
    postToShell({ type: RECOVERY_EXPORT_REQUEST, id, format, text, deadline });
  });
}
