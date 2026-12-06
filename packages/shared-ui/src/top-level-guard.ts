// The opaque frame that the Viewer builds itself, its Orchard boundary, is framed on purpose. It
// checks before it starts that its frame is still kept apart from the page (isolatedFromParent).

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
    void view.parent.document;
    return false;
  } catch {
    // The browser refuses the read across origins: the frame is opaque, as it was built.
    return true;
  }
}
