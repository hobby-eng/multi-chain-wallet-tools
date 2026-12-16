// The vault's own ways to write the clipboard, which it does not need: its Copy buttons ask the
// shell (copy-client.ts, copy-broker.ts), which writes only after a press. Without this, code
// running in the vault could write the clipboard after any press or key in it, through
// document.execCommand("copy") in both engines and through the Clipboard API in Firefox, which has
// no clipboard-write policy (AUD-035-SEC007). A copy that a person starts from the keyboard still copies
// what they selected: no listener of the vault reaches its event. Another realm that code in the
// vault opens keeps its own, as it keeps its own transports (SECURITY.md).

import { showStopped } from "@ckd/network-boundary/transport-removal.js";

/** The vault realm's parts that removeVaultClipboard changes. */
export interface VaultClipboardScope {
  readonly navigator: object;
  readonly document?: Pick<Document, "body" | "createElement">;
  readonly Document?: { readonly prototype: object };
  addEventListener(type: string, listener: (event: Event) => void, options: object): void;
}

/**
 * Removes the Clipboard API and document.execCommand from the vault's realm `scope`, and keeps
 * copy and cut events from every listener there. Throws, after saying so on the page, when either
 * stays, so that the vault does not start with a way to write the clipboard.
 */
export function removeVaultClipboard(scope: VaultClipboardScope): void {
  const navigatorPrototype = Object.getPrototypeOf(scope.navigator) as object | null;
  if (navigatorPrototype !== null) Reflect.deleteProperty(navigatorPrototype, "clipboard");
  Reflect.deleteProperty(scope.navigator, "clipboard");
  if (scope.Document !== undefined) Reflect.deleteProperty(scope.Document.prototype, "execCommand");
  for (const type of ["copy", "cut"])
    scope.addEventListener(type, (event) => event.stopImmediatePropagation(), { capture: true });
  const kept = [
    ...("clipboard" in scope.navigator ? ["navigator.clipboard"] : []),
    ...(scope.document !== undefined && "execCommand" in scope.document
      ? ["document.execCommand"]
      : []),
  ];
  if (kept.length === 0) return;
  const reason = `This browser keeps ways to write the clipboard that the vault removes: ${kept.join(", ")}.`;
  showStopped(scope, reason);
  throw new Error(reason);
}
