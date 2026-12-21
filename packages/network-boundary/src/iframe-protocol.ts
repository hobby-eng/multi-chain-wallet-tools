export const RECOVERY_VAULT_CHANNEL = "ckd-recovery-vault-channel-v1";
/** The message type of the vault's request that the shell save an export. */
export const RECOVERY_EXPORT_REQUEST = "ckd-recovery-export-request-v1";
/** The message type of the shell's answer to an export request. */
export const RECOVERY_EXPORT_RESULT = "ckd-recovery-export-result-v1";
/** The message type of the vault's report of its content height, by which the shell sizes it. */
export const RECOVERY_VAULT_HEIGHT = "ckd-recovery-vault-height-v1";
/** The message type of the vault's request that the shell copy a public value. */
export const RECOVERY_COPY_REQUEST = "ckd-recovery-copy-request-v1";
/** The message type of the shell's answer to a copy request. */
export const RECOVERY_COPY_RESULT = "ckd-recovery-copy-result-v1";
/** The longest public value a Copy button of the vault asks the shell to copy, in UTF-16 units. */
export const MAX_RECOVERY_COPY_CHARS = 65_536;

/** The file formats of a recovery export: the one list the vault and the shell admit. */
export const RECOVERY_EXPORT_FORMATS = Object.freeze(["csv", "json", "xlsx"] as const);
/** One file format of a recovery export. */
export type RecoveryExportBrokerFormat = (typeof RECOVERY_EXPORT_FORMATS)[number];

/** Whether `value` is one of RECOVERY_EXPORT_FORMATS. */
export function isRecoveryExportFormat(value: unknown): value is RecoveryExportBrokerFormat {
  return (RECOVERY_EXPORT_FORMATS as readonly unknown[]).includes(value);
}

/**
 * The time on which the vault and the shell read an export's deadline, in milliseconds: the
 * timeline HR-Time shares between documents (performance.timeOrigin + performance.now()), which a
 * step of the system clock after the page opened does not move, as it would move Date.now().
 */
export function exportClockNow(): number {
  return performance.timeOrigin + performance.now();
}

/**
 * How long an export may take, from the vault's request to the shell's download. The shell saves
 * nothing after the request's deadline and answers with RECOVERY_EXPORT_LATE_ERROR then.
 */
export const RECOVERY_EXPORT_TIMEOUT_MS = 15_000;
/** How much longer than the deadline the vault waits for the shell's answer before it gives up. */
export const RECOVERY_EXPORT_ANSWER_GRACE_MS = 2_000;
/** What the person reads when an export missed its deadline. */
export const RECOVERY_EXPORT_LATE_ERROR = `The export did not complete within ${RECOVERY_EXPORT_TIMEOUT_MS / 1000} seconds, so no file was saved. Export again.`;
/**
 * The vault's request that the shell save `text` as a file of `format`; `id` pairs it with its
 * result.
 */
export interface RecoveryExportBrokerRequest {
  type: typeof RECOVERY_EXPORT_REQUEST;
  id: string;
  format: RecoveryExportBrokerFormat;
  text: string;
  /**
   * The export's deadline on exportClockNow's timeline: the shell saves nothing after it, and the
   * vault waits RECOVERY_EXPORT_ANSWER_GRACE_MS longer for the answer.
   */
  deadline: number;
}
/** The shell's answer to the export request `id`: the saved file's name, or the error shown. */
export interface RecoveryExportBrokerResult {
  type: typeof RECOVERY_EXPORT_RESULT;
  id: string;
  ok: boolean;
  filename?: string;
  error?: string;
}
/**
 * A Copy button of the vault asks the shell to write a public result value, such as a found address
 * or path, to the clipboard: the vault itself has no clipboard grant (AUD-035-SEC007).
 */
export interface RecoveryCopyRequest {
  type: typeof RECOVERY_COPY_REQUEST;
  id: string;
  text: string;
}
/** The shell's answer to the copy request `id`: whether the clipboard took the text. */
export interface RecoveryCopyResult {
  type: typeof RECOVERY_COPY_RESULT;
  id: string;
  ok: boolean;
}
/** The vault's content height in CSS pixels, which the shell admits up to its own limit. */
export interface RecoveryVaultHeight {
  type: typeof RECOVERY_VAULT_HEIGHT;
  height: number;
}

/**
 * Listens to the messages that the parent page sends this frame. Only an object from the parent
 * reaches `handle`; a message from any other window, or a value that is no object, is ignored.
 */
export function onParentMessage(
  handle: (data: Record<string, unknown>, event: MessageEvent<unknown>) => void,
): void {
  window.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (event.source !== window.parent || typeof event.data !== "object" || event.data === null)
      return;
    handle(event.data as Record<string, unknown>, event);
  });
}
