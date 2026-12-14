import { WipeRegistry } from "@ckd/ui/wipe-registry.js";

/**
 * Clear all on a synthetic page, as the page's top-bar button runs it (clear-buttons.ts): every
 * wipe that the page's parts registered. `page` is the document the parts were given.
 */
export function clearAll(page: object): void {
  // A synthetic page stands in for the document whose parts registered their wipes with it.
  WipeRegistry.of(page as Document).wipeAll();
}

/**
 * The Clear of one tab on a synthetic page, as its button runs it: the wipes of the parts that lie
 * inside an element whose data-clear-scope is `scope`.
 */
export function clearTab(page: object, scope: string): void {
  WipeRegistry.of(page as Document).wipeScope(scope);
}
