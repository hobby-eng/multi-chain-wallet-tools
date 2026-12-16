import { describe, expect, it, vi } from "vitest";
import { removeVaultClipboard, type VaultClipboardScope } from "../src/vault-clipboard.js";

/** A realm as the browsers shape it: the clipboard on Navigator's prototype, execCommand on Document's. */
function realm(locked = false) {
  const navigatorPrototype = {};
  Object.defineProperty(navigatorPrototype, "clipboard", {
    configurable: !locked,
    get: () => ({ writeText: async () => undefined }),
  });
  const navigator = Object.create(navigatorPrototype) as object;
  const documentPrototype = { execCommand: () => true };
  const body = { replaceChildren: vi.fn() };
  const document = Object.assign(Object.create(documentPrototype) as object, {
    body,
    createElement: () => ({ setAttribute: vi.fn(), textContent: "" }),
  });
  const listeners: { type: string; listener: (event: Event) => void; options: object }[] = [];
  const scope = {
    navigator,
    document,
    Document: { prototype: documentPrototype },
    addEventListener: (type: string, listener: (event: Event) => void, options: object) =>
      listeners.push({ type, listener, options }),
  } as unknown as VaultClipboardScope;
  return { scope, navigator, document, body, listeners };
}

describe("the vault removes its own ways to write the clipboard (AUD-035-SEC007)", () => {
  it("removes the Clipboard API and execCommand, and keeps copy and cut from its listeners", () => {
    const { scope, navigator, document, listeners } = realm();
    removeVaultClipboard(scope);
    expect("clipboard" in navigator).toBe(false);
    expect("execCommand" in document).toBe(false);
    expect(listeners.map(({ type, options }) => [type, options])).toEqual([
      ["copy", { capture: true }],
      ["cut", { capture: true }],
    ]);
    const event = { stopImmediatePropagation: vi.fn() } as unknown as Event;
    for (const { listener } of listeners) listener(event);
    expect(event.stopImmediatePropagation).toHaveBeenCalledTimes(2);
  });

  it("does not start, and says why, where the browser keeps the clipboard", () => {
    const { scope, body } = realm(true);
    expect(() => removeVaultClipboard(scope)).toThrow(/navigator\.clipboard/u);
    expect(body.replaceChildren).toHaveBeenCalledOnce();
  });
});
