// The zip of the workbooks that write-excel-file builds. Its export calls fflate's async `zip`,
// which starts a Blob worker for a file of 160,000 bytes or more; a Blob worker of a Dash page keeps
// the page's `connect-src https:` and every transport (SECURITY.md). The build gives
// write-excel-file this module in place of fflate (tooling/workbook-zip.mjs): its `zip` builds the
// archive with fflate's synchronous zipSync, as zip-archive.ts does, so that no worker starts, and
// answers after the current turn, as fflate's does for small files. The page is busy while it zips:
// about 0.15 s per 10,000 rows of the Viewer's export on a laptop, some 1.6 s at a batch's 100,000
// rows, besides building the sheets. The other functions write-excel-file takes from fflate pass
// through.
import { zipSync, type Zippable } from "fflate";

export { strToU8, zipSync } from "fflate";

/**
 * fflate's `zip(data, callback)` with its default options, built on this thread: `callback` gets the
 * archive, or the error, after the current turn. The returned function drops an answer not yet given.
 */
export function zip(
  data: Zippable,
  callback: (error: Error | null, archive: Uint8Array) => void,
): () => void {
  // As fflate's own zip does, a call without a callback fails at once rather than never answering.
  if (typeof callback !== "function") throw new TypeError("zip needs a callback.");
  let dropped = false;
  queueMicrotask(() => {
    if (dropped) return;
    let archive: Uint8Array;
    try {
      archive = zipSync(data);
    } catch (cause) {
      callback(cause instanceof Error ? cause : new Error(String(cause)), new Uint8Array());
      return;
    }
    callback(null, archive);
  });
  return () => {
    dropped = true;
  };
}
