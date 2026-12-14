// A cross-stitch pattern's PDF read where a record is typed (Decode, Re-encode): MnemoCode keeps the
// legend line on the pattern's key page and reads it back (readStitchPdf), so that the legend need
// not be typed from the key; the field gets the word numbers of the phrase, whose Seedshift the
// mode names. A PDF that another program saved again keeps none: then the legend is typed from the
// key, as MnemoCode's menu asks it.
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { MEBIBYTE } from "@ckd/core/byte-units.js";
import {
  EARLIER_LEGENDS_NOTE,
  isStitchLegendRefusal,
  legendCorrectionWarning,
  readStitchPdfLegend,
  stitchPdfMaxBytes,
} from "@ckd/recovery-backup/mnemocode-stitch.js";
import { FileChoice } from "@ckd/ui/file-choice.js";

const NO_LEGEND =
  "This PDF keeps no legend line, as when another program saved it again: type the legend from the pattern's key.";

/** What the field holds once a PDF's legend is read: the word numbers, whose Seedshift is asked. */
const LEGEND_READ =
  "The legend line was read from the pattern: the field holds the word numbers of its phrase. Choose whether Seedshift was used, and which, as the transformation mode.";

/**
 * Puts a button after `field` that reads a pattern's PDF and fills the field with the word numbers
 * of the phrase its legend holds; `say` gives the page's answer, such as a row read as misread.
 */
export function installStitchPdfImport(
  field: HTMLTextAreaElement,
  say: (message: string) => void,
): void {
  const choice = FileChoice.create(document, "Open a cross-stitch pattern (PDF)", {
    accept: "application/pdf,.pdf",
  });
  field.after(...choice.elements);
  let revision = 0;
  // A read that Clear overtakes fills nothing.
  WipeRegistry.of(document).register(field, () => {
    revision += 1;
  });
  choice.onChoose(() => {
    const file = choice.file;
    choice.clear();
    if (file === undefined || field.disabled) return;
    const current = ++revision;
    void (async () => {
      // The PDF's key page holds the legend line: its bytes are wiped on every path.
      let pdf: Uint8Array | undefined;
      try {
        // MnemoCode copies the bytes into its memory before it can refuse them: its limit is
        // compared with the file's size before the file is read.
        const most = stitchPdfMaxBytes();
        if (file.size === 0 || file.size > most)
          throw new Error(`A pattern PDF must be between 1 byte and ${most / MEBIBYTE} MiB.`);
        pdf = new Uint8Array(await file.arrayBuffer());
        if (current !== revision) return;
        const legend = readStitchPdfLegend(pdf);
        if (legend === undefined) {
          say(NO_LEGEND);
          return;
        }
        field.value = legend.codes;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        const correction = legendCorrectionWarning(legend);
        say(correction === undefined ? LEGEND_READ : `${LEGEND_READ} ${correction}`);
      } catch (cause) {
        if (current !== revision) return;
        const message = cause instanceof Error ? cause.message : "The pattern could not be read.";
        // A legend that does not read may be one of a pattern made before MnemoCode 0.2.0.
        say(isStitchLegendRefusal(cause) ? `${message} ${EARLIER_LEGENDS_NOTE}` : message);
      } finally {
        pdf?.fill(0);
      }
    })();
  });
}
