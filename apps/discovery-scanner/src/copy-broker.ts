// The shell's side of the vault's Copy buttons: it writes the public value a request carries to
// the clipboard and answers whether the browser took it. Only this top-level document holds the
// clipboard grant; the vault, which holds phrases and keys, has none, and it removes its realm's
// own ways to write the clipboard (vault-clipboard.ts; AUD-035-SEC007).
import {
  MAX_RECOVERY_COPY_CHARS,
  RECOVERY_COPY_REQUEST,
  RECOVERY_COPY_RESULT,
  type RecoveryCopyRequest,
  type RecoveryCopyResult,
} from "@ckd/network-boundary/iframe-protocol.js";

/**
 * Whether the page has the transient activation of a click or a key press now. The press of a
 * Copy button in the vault activates the shell too, since the browser hands activation on to the
 * frame's ancestors; a browser without the API is refused.
 */
export function userActivated(): boolean {
  return globalThis.navigator?.userActivation?.isActive === true;
}

/**
 * Writes the copy request `data` with `write` and answers it once; false, with nothing done, for
 * any other message of the shell link. A malformed or oversized request is answered as failed,
 * and so is one that no press of the user's started, as `active` tells: the vault cannot fill the
 * clipboard on its own.
 */
export function brokerPublicCopy(
  data: object,
  answer: (result: RecoveryCopyResult) => void,
  write: (text: string) => Promise<void>,
  active: () => boolean = userActivated,
): boolean {
  const request = data as Partial<RecoveryCopyRequest>;
  if (request.type !== RECOVERY_COPY_REQUEST || typeof request.id !== "string") return false;
  const id = request.id;
  const text = request.text;
  if (
    typeof text !== "string" ||
    text.length === 0 ||
    text.length > MAX_RECOVERY_COPY_CHARS ||
    !active()
  ) {
    answer({ type: RECOVERY_COPY_RESULT, id, ok: false });
    return true;
  }
  write(text).then(
    () => answer({ type: RECOVERY_COPY_RESULT, id, ok: true }),
    () => answer({ type: RECOVERY_COPY_RESULT, id, ok: false }),
  );
  return true;
}
