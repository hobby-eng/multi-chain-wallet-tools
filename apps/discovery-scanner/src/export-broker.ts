// The shell's side of the vault's exports: it saves the report that the vault sends as a file,
// within the deadline that the vault waits for. A report that is not ready by then is dropped, never
// saved late, and the vault hears at the deadline that the export did not complete.
import {
  isRecoveryExportFormat,
  RECOVERY_EXPORT_LATE_ERROR,
  RECOVERY_EXPORT_REQUEST,
  RECOVERY_EXPORT_RESULT,
  RECOVERY_EXPORT_TIMEOUT_MS,
  type RecoveryExportBrokerRequest,
  type RecoveryExportBrokerResult,
} from "@ckd/network-boundary/iframe-protocol.js";

const MAX_EXPORT_BYTES = 268_435_456;
const EXPORT_SIZE_ERROR = `The export exceeds the ${MAX_EXPORT_BYTES / 1024 ** 2} MiB safety ceiling.`;

/** Why an export that no press started saves nothing. */
export const EXPORT_WITHOUT_PRESS_ERROR =
  "An export is saved only right after a press of its button: press it again.";

/** What the broker does outside itself: build a workbook, save a file, read the clock. */
export interface RecoveryExportEffects {
  /**
   * Whether the page has the transient activation of a press now (userActivated in
   * copy-broker.ts): the vault's Export buttons send their request as they are pressed.
   */
  active(): boolean;
  createWorkbook(text: string): Promise<Blob>;
  download(file: Blob, filename: string): void;
  /** The time on the vault's deadline's timeline (exportClockNow), in milliseconds. */
  now(): number;
  /** The wall-clock time that names the saved file, in milliseconds (Date.now). */
  wallClockNow(): number;
}

/**
 * Answers the export request `data` of the vault once, with `answer`: the name of the saved file, or
 * why no file was saved. Any other message of the shell link is ignored. A request that no press
 * started saves nothing, so that code in the vault, which holds phrases and keys, cannot have the
 * shell save text of its choice at any time, as the copy broker already refuses (AUD-035-SEC007).
 */
export async function brokerRecoveryExport(
  data: object,
  answer: (result: RecoveryExportBrokerResult) => void,
  effects: RecoveryExportEffects,
): Promise<void> {
  const request = data as Partial<RecoveryExportBrokerRequest>;
  if (request.type !== RECOVERY_EXPORT_REQUEST || typeof request.id !== "string") return;
  const id = request.id;
  const refusal = (error: string): RecoveryExportBrokerResult => ({
    type: RECOVERY_EXPORT_RESULT,
    id,
    ok: false,
    error,
  });
  if (
    !isRecoveryExportFormat(request.format) ||
    typeof request.text !== "string" ||
    typeof request.deadline !== "number" ||
    !Number.isFinite(request.deadline)
  ) {
    answer(refusal("Malformed export request."));
    return;
  }
  if (!effects.active()) {
    answer(refusal(EXPORT_WITHOUT_PRESS_ERROR));
    return;
  }
  const receivedAt = effects.now();
  // The vault's deadline, but never further away than the timeout from now.
  const deadline = Math.min(request.deadline, receivedAt + RECOVERY_EXPORT_TIMEOUT_MS);
  if (deadline <= receivedAt) {
    answer(refusal(RECOVERY_EXPORT_LATE_ERROR));
    return;
  }
  // The deadline runs on the shared timeline; the file's name tells the time of the wall clock.
  const suffix = new Date(effects.wallClockNow()).toISOString().replace(/[:.]/gu, "-");
  const filename = `wallet-discovery-report-${suffix}.${request.format}`;
  const mimeType = request.format === "json" ? "application/json" : "text/csv";
  const blob = new Blob([request.text], { type: `${mimeType};charset=utf-8` });
  if (blob.size > MAX_EXPORT_BYTES) {
    answer(refusal(EXPORT_SIZE_ERROR));
    return;
  }
  let answered = false;
  function settle(result: RecoveryExportBrokerResult): void {
    if (answered) return;
    answered = true;
    clearTimeout(timer);
    answer(result);
  }
  // At the deadline the vault hears that nothing was saved; a report ready later is dropped.
  const timer = setTimeout(
    () => settle(refusal(RECOVERY_EXPORT_LATE_ERROR)),
    deadline - receivedAt,
  );
  try {
    const file = request.format === "xlsx" ? await effects.createWorkbook(request.text) : blob;
    if (answered || effects.now() >= deadline) {
      settle(refusal(RECOVERY_EXPORT_LATE_ERROR));
      return;
    }
    if (file.size > MAX_EXPORT_BYTES) throw new Error(EXPORT_SIZE_ERROR);
    effects.download(file, filename);
    settle({ type: RECOVERY_EXPORT_RESULT, id, ok: true, filename });
  } catch (cause) {
    settle(refusal(cause instanceof Error ? cause.message : String(cause)));
  }
}
