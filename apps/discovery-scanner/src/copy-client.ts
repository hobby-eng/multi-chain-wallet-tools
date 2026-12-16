import { onShellMessage, postToShell } from "@ckd/network-boundary/shell-link.js";
import {
  MAX_RECOVERY_COPY_CHARS,
  RECOVERY_COPY_REQUEST,
  RECOVERY_COPY_RESULT,
  type RecoveryCopyResult,
} from "@ckd/network-boundary/iframe-protocol.js";

// The vault's side of its Copy buttons. The vault holds phrases and keys, so it has no clipboard
// grant of its own, and its realm keeps no way to write the clipboard (vault-clipboard.ts): a Copy
// button sends the public value it shows to the shell, which writes it (copy-broker.ts), and hears
// whether the browser took it (AUD-035-SEC007).

/** How long a Copy button waits for the shell's answer before it reports the copy as failed. */
export const RECOVERY_COPY_TIMEOUT_MS = 5_000;
const COPY_FAILED = "Clipboard access failed.";

const pending = new Map<
  string,
  { resolve(): void; reject(cause: Error): void; timer: ReturnType<typeof setTimeout> }
>();
let sequence = 0;

if (typeof window !== "undefined") {
  onShellMessage((data) => {
    const result = data as Partial<RecoveryCopyResult>;
    if (result.type !== RECOVERY_COPY_RESULT || typeof result.id !== "string") return;
    const request = pending.get(result.id);
    if (request === undefined) return;
    pending.delete(result.id);
    clearTimeout(request.timer);
    if (result.ok === true) request.resolve();
    else request.reject(new Error(COPY_FAILED));
  });
}

/** Asks the shell to copy `text`, a public result value; rejects when it was not copied. */
export function requestPublicCopy(text: string): Promise<void> {
  if (typeof text !== "string" || text.length === 0 || text.length > MAX_RECOVERY_COPY_CHARS)
    return Promise.reject(new Error(COPY_FAILED));
  const id = `copy-${++sequence}`;
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(COPY_FAILED));
    }, RECOVERY_COPY_TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    postToShell({ type: RECOVERY_COPY_REQUEST, id, text });
  });
}
