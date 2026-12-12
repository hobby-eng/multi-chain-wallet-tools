// A tool page opened as a file cannot send `frame-ancestors` or `X-Frame-Options`: a meta CSP
// ignores the first, and only a server sends the second. So that another page cannot frame a tool
// and cover or imitate its controls, each top-level page starts only as the top document. The
// opaque frames a page builds itself (the Scanner's vault, the Viewer's Orchard boundary) do not
// use this guard: they are framed on purpose, and the Viewer's boundary checks instead that its
// frame is still kept apart from the page (isolatedFromParent).

/** What a framed page shows instead of its tool. */
export const FRAMED_PAGE_MESSAGE =
  "This tool does not run inside another page, which could cover or imitate its controls. Open the file directly in your browser.";

/**
 * Whether this page is the top-level document and may start its tool. It reads the global
 * `document` itself, so that no entry can hand it another. A framed page replaces its whole body
 * with FRAMED_PAGE_MESSAGE, which removes its controls and frames, and returns false.
 */
export function startsOnlyAtTopLevel(): boolean {
  const { document } = globalThis;
  const view = document.defaultView;
  // A document without a window starts nothing either: only the top window's own document starts.
  if (view !== null && view.top === view) return true;
  const message = document.createElement("p");
  message.id = "framed-page-message";
  message.setAttribute("role", "alert");
  message.textContent = FRAMED_PAGE_MESSAGE;
  document.body.replaceChildren(message);
  return false;
}

/**
 * Whether `view`, the window of an opaque frame that a page builds itself, is still kept apart
 * from that page: its parent's document cannot be read. A frame whose sandbox lost its opaque
 * origin (page code that added allow-same-origin and reloaded it) can read it, and so can a
 * document opened on its own, whose parent is itself; neither may start.
 */
export function isolatedFromParent(view: {
  readonly parent: { readonly document: unknown };
}): boolean {
  try {
    Reflect.get(view.parent, "document");
    return false;
  } catch {
    // The browser refuses the read across origins: the frame is opaque, as it was built.
    return true;
  }
}
