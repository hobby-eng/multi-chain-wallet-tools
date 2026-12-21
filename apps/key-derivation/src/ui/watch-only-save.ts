import type { DerivationResult } from "@ckd/core/types.js";

/** The page edges a watch-only save writes through. */
interface WatchOnlySaveHost {
  downloadText(text: string, fileName: string, mimeType: string): void;
  showStatus(message: string): void;
  showError(message: string): void;
}

/** The refusal of a Copy or Save button whose result is no longer shown. */
export const RESULT_FIELD_GONE = "The requested field is no longer available.";

/** The type of a saved watch-only export: the key's text, on a line of its own. */
const WATCH_ONLY_FILE_TYPE = "text/plain";

/**
 * Saves the watch-only export of the result that rendered a Save button, never another result's:
 * its text and file name come from that one export. A Save whose result is no longer its panel's
 * current one, or was wiped, is refused, so that a Save beside a BIP85 child's key cannot write
 * the main wallet's key (AUD-040-API001).
 */
export class WatchOnlySave {
  /** Saves `rendered`'s export while it is still `current`, the result its panel shows. */
  static save(
    rendered: DerivationResult,
    current: DerivationResult | null,
    host: WatchOnlySaveHost,
  ): void {
    const watchOnly = rendered.watchOnly;
    const text = rendered === current ? watchOnly?.text : undefined;
    if (watchOnly === undefined || text === undefined || text === "") {
      host.showError(RESULT_FIELD_GONE);
      return;
    }
    host.downloadText(text, watchOnly.fileName, WATCH_ONLY_FILE_TYPE);
    host.showStatus(
      `Created ${watchOnly.fileName}. Treat it as private wallet metadata even though it cannot spend.`,
    );
  }
}
