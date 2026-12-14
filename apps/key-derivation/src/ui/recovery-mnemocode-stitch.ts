// Encode's Embroidery, as MnemoCode's `stitch` makes it (MnemoCode docs/SEEDSTITCH.md): the phrase
// above, masked with the Seedshift and the dates of Encode, or without Seedshift the phrase itself,
// hidden in the legend of a pattern made from a picture, on the fabric and at the size chosen as
// MnemoCode's menu offers them: the sheets from A6 to A2 that hold the picture, or a width in
// centimetres or in stitches. Its settings are form details of Encode's pipeline, and it is the
// pipeline's backup step for Embroidery (recovery-mnemocode-pipeline.ts), split into shares as the
// Split stage says.
// MnemoCode's worker makes the pattern, about a second's work. A picture that cannot be used, or
// cannot hold the phrase, is answered as at MnemoCode's terminal: another picture or another size,
// with the phrase and dates kept.
import {
  asksForAnotherPicture,
  legendQrPng,
  STITCH_FABRICS,
  STITCH_FILES,
  STITCH_PICTURE_BYTES,
  STITCH_PICTURE_TOO_LARGE,
  StitchSizeOffer,
  stitchFabricNote,
  type StitchedPattern,
  type StitchedShares,
  type StitchProgress,
} from "@ckd/recovery-backup/mnemocode-stitch.js";
import { MnemoCodeDisclosure } from "@ckd/recovery-backup/mnemocode-disclosure.js";
import {
  seenApart,
  showStitchShares,
  stitchSharesLine,
} from "./recovery-mnemocode-stitch-shares.js";
import type { MnemoCodeBackupPlan } from "./recovery-mnemocode-backup-plan.js";
import { backupSteps, type BackupFiles } from "./recovery-mnemocode-backup-steps.js";
import { encodeMnemoCode, mnemoCodeDatesFor } from "@ckd/recovery-backup/mnemocode.js";
import type { MaskingMode } from "@ckd/recovery-backup/mnemocode-facts.js";
import type { MnemoCodeSearchRequest } from "../workers/mnemocode-search-worker.js";
import { FileChoice } from "@ckd/ui/file-choice.js";
import { MnemoCodeDisclosureFields } from "./recovery-mnemocode-disclosure.js";
import { appendRememberedWord } from "./recovery-mnemocode-results.js";
import {
  clearShownResult,
  clearWithSource,
  failureText,
  SectionRevision,
} from "./recovery-mnemocode-section-run.js";
import { MnemoCodeWorkerJob } from "./recovery-mnemocode-worker-job.js";
import {
  paragraph,
  renderSensitiveShares,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";

declare const __MNEMOCODE_SEARCH_WORKER_SOURCE__: string;

const ANOTHER_PICTURE =
  "Choose another picture or another size; the phrase and the dates stay as typed.";
/** The two choices after the sheets: a width typed in centimetres, or in stitches. */
const CENTIMETRES = "centimetres";
const STITCHES = "stitches";
const CHOOSE_PICTURE = "Choose a picture to see the sizes it allows.";

export class MnemoCodeStitchSection {
  readonly #context: RecoveryFeatureContext;
  readonly #mode = required<HTMLSelectElement>("#mnemocode-encode-mode");
  readonly #dates = required<HTMLTextAreaElement>("#mnemocode-encode-dates");
  readonly #picture = required<HTMLInputElement>("#mnemocode-stitch-picture");
  readonly #fabric = required<HTMLSelectElement>("#mnemocode-stitch-fabric");
  readonly #size = required<HTMLSelectElement>("#mnemocode-stitch-size");
  readonly #sizeLabel = required<HTMLElement>("#mnemocode-stitch-size-label");
  readonly #sizeNote = required<HTMLElement>("#mnemocode-stitch-size-note");
  /** MnemoCode's word on detail, in the size's "?" once a picture's sizes are read. */
  readonly #sizeDetail = required<HTMLElement>("#mnemocode-stitch-size-detail");
  readonly #widthRow = required<HTMLElement>("#mnemocode-stitch-width-row");
  readonly #widthLabel = required<HTMLElement>("#mnemocode-stitch-width-label");
  readonly #width = required<HTMLInputElement>("#mnemocode-stitch-width");
  readonly #masked = required<HTMLInputElement>("#mnemocode-show-masked-words");
  readonly #status = required<HTMLElement>("#mnemocode-stitch-status");
  readonly #result = required<HTMLElement>("#mnemocode-stitch-result");
  readonly #toggle = required<HTMLButtonElement>("#toggle-mnemocode-stitch-result");
  readonly #job = new MnemoCodeWorkerJob<
    MnemoCodeSearchRequest,
    StitchedPattern | StitchedShares,
    StitchProgress
  >(__MNEMOCODE_SEARCH_WORKER_SOURCE__, {
    button: required<HTMLButtonElement>("#mnemocode-create-backup"),
    cancel: required<HTMLButtonElement>("#mnemocode-stitch-stop"),
    status: this.#status,
  });
  /** The PDF of the pattern shown; it holds the legend, so it is wiped with it. */
  #pdf: Uint8Array | undefined;
  /** The PDFs of the share patterns shown, wiped with them. */
  #pdfs: readonly Uint8Array[] = [];
  /** The sizes of the picture on the fabric chosen; freed when either changes. */
  #sizes: StitchSizeOffer | undefined;
  /** Counts the changes of the inputs, which reading the picture file may straddle. */
  readonly #revision = new SectionRevision();
  /** Counts the pictures and fabrics chosen, which reading the sizes may straddle. */
  #sizesRevision = 0;

  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    for (const fabric of STITCH_FABRICS)
      this.#fabric.append(
        new Option(`${fabric.name} · ${stitchFabricNote(fabric)}`, fabric.option),
      );
    // The picture is used later, by Make pattern, so the chooser names the file chosen.
    new FileChoice(this.#picture, "Choose a picture: PNG, JPEG or WebP", { showName: true });
    // A pattern shown for other inputs would be mistaken for the current one.
    const fields = [
      required<HTMLTextAreaElement>("#mnemocode-source"),
      required<HTMLSelectElement>("#mnemocode-encode-format"),
      this.#dates,
      this.#mode,
      this.#masked,
      this.#picture,
      this.#fabric,
      this.#size,
      this.#width,
      document.querySelector("#mnemocode-split-stage"),
    ];
    for (const field of fields)
      for (const type of ["input", "change"]) field?.addEventListener(type, () => this.#clear());
    for (const field of [this.#picture, this.#fabric])
      field.addEventListener("change", () => void this.#readSizes());
    this.#size.addEventListener("change", () => this.#showWidth());
    // The pattern and its PDFs also go when the workspace loses readiness (R66 L-1).
    clearWithSource(context.jobs, this.#picture, () => this.#clear());
    // Embroidery is the backup step of a pipeline whose form it is.
    backupSteps.register({
      name: "embroidery",
      role: "backup",
      applies: (plan) => plan.embroidery,
      run: (plan, files) => this.#run(plan, files),
      forget: () => this.#clear(),
    });
  }

  /** Reads the sizes of the picture on the fabric chosen, and offers them. */
  async #readSizes(): Promise<void> {
    const revision = ++this.#sizesRevision;
    this.#sizes?.[Symbol.dispose]();
    this.#sizes = undefined;
    this.#size.replaceChildren();
    this.#size.disabled = true;
    this.#widthRow.hidden = true;
    this.#sizeDetail.hidden = true;
    const file = this.#picture.files?.item(0) ?? null;
    const fabric = STITCH_FABRICS.find((choice) => choice.option === this.#fabric.value);
    this.#sizeLabel.textContent = `How large, on ${fabric?.name ?? "the fabric"}?`;
    if (file === null) {
      this.#say(CHOOSE_PICTURE);
      return;
    }
    try {
      if (file.size > STITCH_PICTURE_BYTES) throw new Error(STITCH_PICTURE_TOO_LARGE);
      const picture = new Uint8Array(await file.arrayBuffer());
      if (revision !== this.#sizesRevision) return;
      const sizes = new StitchSizeOffer(picture, this.#fabric.value);
      this.#sizes = sizes;
      sizes.sheets.forEach((sheet, at) =>
        this.#size.append(new Option(`${sheet.label} · ${sheet.note}`, String(at))),
      );
      this.#size.append(
        // Where no width in millimetres gives the stitches allowed, stitches are typed only.
        ...(sizes.centimetreRange === undefined
          ? []
          : [new Option(`Width in centimetres · ${sizes.centimetreRange}`, CENTIMETRES)]),
        new Option(`Stitches across · ${sizes.stitchRange}`, STITCHES),
      );
      this.#size.value = String(
        sizes.first ?? (sizes.centimetreRange === undefined ? STITCHES : CENTIMETRES),
      );
      this.#size.disabled = false;
      this.#sizeDetail.textContent = sizes.detailNote;
      this.#sizeDetail.hidden = false;
      this.#say("");
      this.#showWidth();
    } catch (cause) {
      if (revision !== this.#sizesRevision) return;
      const message = cause instanceof Error ? cause.message : "The picture could not be read.";
      this.#say(asksForAnotherPicture(cause) ? `${message} ${ANOTHER_PICTURE}` : message);
    }
  }

  /** The line under the size: what to do first, or why the picture's sizes could not be read. */
  #say(message: string): void {
    this.#sizeNote.textContent = message;
    this.#sizeNote.hidden = message === "";
  }

  #showWidth(): void {
    const sizes = this.#sizes;
    const typed = this.#size.value === CENTIMETRES || this.#size.value === STITCHES;
    this.#widthRow.hidden = sizes === undefined || !typed;
    if (sizes === undefined || !typed) return;
    this.#widthLabel.textContent =
      this.#size.value === CENTIMETRES
        ? `Width in centimetres (${sizes.centimetreRange ?? ""})`
        : `How many stitches across? (${sizes.stitchRange})`;
  }

  #clear(): void {
    this.#revision.next();
    this.#job.revise();
    this.#pdf?.fill(0);
    this.#pdf = undefined;
    for (const pdf of this.#pdfs) pdf.fill(0);
    this.#pdfs = [];
    clearShownResult(this.#status, this.#result, this.#toggle);
  }

  /** Makes the pattern, or the share patterns, of `plan`; their files go to `files`. */
  async #run(plan: MnemoCodeBackupPlan, files: BackupFiles): Promise<boolean> {
    const jobs = this.#context.jobs;
    if (!jobs.ready || jobs.runningJob !== null) return false;
    this.#clear();
    const current = this.#revision.capture();
    required<HTMLElement>("#mnemocode-stitch-output").hidden = false;
    try {
      return await jobs.runHeavy("A cross-stitch pattern", () => this.#make(plan, current, files));
    } catch (cause) {
      const message = failureText(cause, "The pattern could not be made.");
      throw new Error(asksForAnotherPicture(cause) ? `${message} ${ANOTHER_PICTURE}` : message, {
        cause,
      });
    }
  }

  /** The stitches across of the size chosen, or of the width typed within the picture's widths. */
  #stitchesAcross(): number {
    const sizes = this.#sizes;
    if (sizes === undefined) throw new Error("Choose a picture: a PNG, JPEG or WebP file.");
    if (this.#size.value === CENTIMETRES) {
      const across = sizes.typedCentimetres(this.#width.value);
      if (across === undefined)
        throw new Error(`Type a number of centimetres from ${sizes.centimetreRange ?? ""}.`);
      return across;
    }
    if (this.#size.value === STITCHES) {
      const across = sizes.typedStitches(this.#width.value);
      if (across === undefined) throw new Error(`Type a number from ${sizes.stitchRange}.`);
      return across;
    }
    const sheet = sizes.sheets[Number(this.#size.value)];
    if (sheet === undefined) throw new Error("Choose how large the pattern is.");
    return sheet.across;
  }

  async #make(
    plan: MnemoCodeBackupPlan,
    current: () => boolean,
    files: BackupFiles,
  ): Promise<boolean> {
    const mode = plan.mode;
    const file = this.#picture.files?.item(0) ?? null;
    if (file === null) throw new Error("Choose a picture: a PNG, JPEG or WebP file.");
    if (file.size > STITCH_PICTURE_BYTES)
      throw new Error(`${STITCH_PICTURE_TOO_LARGE} ${ANOTHER_PICTURE}`);
    const stitchesAcross = this.#stitchesAcross();
    // The phrase, the dates and every choice are read before the first asynchronous turn.
    const phrase = this.#context.readMnemonic("mnemocode", "#mnemocode-source");
    const typedDates = mnemoCodeDatesFor(mode, this.#dates.value);
    const dates = typedDates ?? "";
    const fabric = this.#fabric.value;
    const set = plan.split;
    const maskedWords = this.#masked.checked;
    this.#status.textContent = "Reading the picture…";
    const picture = new Uint8Array(await file.arrayBuffer());
    if (!current()) return false;
    const request = { phrase, dates, picture, stitchesAcross, mode, fabric };
    const making = set === undefined ? "Making the pattern…" : "Making the share patterns…";
    // One pattern takes about a second and says no more; share patterns say how far they are.
    const done = await this.#job.run(
      set === undefined
        ? { type: "stitch", ...request }
        : { type: "stitch-shares", ...request, set },
      stitchSharesLine,
      making,
    );
    if (done === undefined) return false;
    const outcome = done.outcome;
    if (!current()) {
      for (const pdf of "pdfs" in outcome ? outcome.pdfs : [outcome.pdf]) pdf.fill(0);
      return false;
    }
    if ("pdfs" in outcome && set !== undefined) {
      this.#pdfs = outcome.pdfs;
      this.#status.textContent = `Share patterns made in ${done.elapsed}.`;
      showStitchShares(this.#result, this.#context, outcome, set);
      sharePatternFiles(outcome, files);
    } else if ("pdf" in outcome) {
      this.#show(outcome, done.elapsed, mode);
      patternFiles(outcome, files);
    }
    // The phrase after Seedshift, as `stitch --show-masked-words` shows it beside the legend.
    if (maskedWords && typedDates !== undefined) this.#showMaskedWords(phrase, mode, typedDates);
    return true;
  }

  /** The masked phrase in English words, which MnemoCode's encode of the phrase gives. */
  #showMaskedWords(phrase: string, mode: MaskingMode, dates: string): void {
    const { shiftedEnglish } = encodeMnemoCode(phrase, mode, "unicode", dates);
    MnemoCodeDisclosureFields.render(
      this.#result,
      MnemoCodeDisclosure.masked(shiftedEnglish, mode, true),
      this.#context.writeClipboard,
      () => this.#context.jobs.ready,
    );
  }

  #show(pattern: StitchedPattern, elapsed: string, mode: MaskingMode): void {
    this.#pdf = pattern.pdf;
    this.#status.textContent = `Pattern made in ${elapsed}.`;
    this.#result.append(
      paragraph(
        `${pattern.rows} rows · ${pattern.width} by ${pattern.height} stitches, ${pattern.moved} moved to set the counts · ` +
          `${seenApart(pattern.seenDifference)}.`,
        "field-note",
      ),
    );
    renderSensitiveShares(
      this.#result,
      [pattern.legend],
      this.#context.writeClipboard,
      ["Legend, as Decode reads it back"],
      [],
      () => this.#context.jobs.ready,
    );
    // The Original Seedshift's last word, which Decode asks for with the legend.
    appendRememberedWord(
      this.#result,
      pattern.originalLastWord,
      this.#context.writeClipboard,
      () => this.#context.jobs.ready,
    );
    this.#result.append(
      paragraph(
        "Decode reads the legend back from the PDF, the QR code or as typed from the key: each row's symbol number, a colon and its stitches, from the top of the legend. " +
          (mode === "direct"
            ? "Anyone who knows the format can read a legend made with No Seedshift."
            : "Anyone who knows the format can read a legend, so only the dates keep the phrase: keep them apart from the pattern."),
        "field-note",
      ),
    );
  }
}

/** A pattern's files, as `stitch --pdf --output --qr` saves them. */
function patternFiles(pattern: StitchedPattern, files: BackupFiles): void {
  files.add(STITCH_FILES.pattern, "pattern (PDF)", "application/pdf", pattern.pdf);
  files.addText(STITCH_FILES.legend, "legend", `${pattern.legend}\n`);
  const qr = legendQrPng(pattern.legend);
  try {
    files.add(STITCH_FILES.legendQr, "legend's QR code (PNG)", "image/png", qr);
  } finally {
    qr.fill(0);
  }
}

/** The files of share patterns, as `--pdf-dir --output --qr-dir` save them: each share's own. */
function sharePatternFiles(patterns: StitchedShares, files: BackupFiles): void {
  patterns.pdfs.forEach((pdf, at) => {
    const share = at + 1;
    const label = `share ${share}`;
    files.add(STITCH_FILES.sharePattern(share), `${label} pattern (PDF)`, "application/pdf", pdf);
    const qr = legendQrPng(patterns.legends[at] ?? "");
    try {
      files.add(STITCH_FILES.shareQr(share), `${label} QR code (PNG)`, "image/png", qr);
    } finally {
      qr.fill(0);
    }
  });
  // Each share's legend in a file of its own: one file of every legend would hold the set.
  patterns.legends.forEach((legend, at) =>
    files.addText(STITCH_FILES.shareLegend(at + 1), `share ${at + 1} legend`, `${legend}\n`),
  );
}
