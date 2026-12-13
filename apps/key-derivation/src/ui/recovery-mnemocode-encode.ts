import { MnemoCodeDownload } from "./recovery-mnemocode-download.js";
import { RenderedSecrets } from "./secrets.js";
import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";
import { MnemoCodeDisclosureFields } from "./recovery-mnemocode-disclosure.js";
import { MnemoCodeDisclosure } from "@ckd/recovery-backup/mnemocode-disclosure.js";
// The Encode tab of the MnemoCode panel: a BIP39 phrase into a record in one of five
// representations, directly or shifted by dates (MnemoCode Seedshift or the Original Seedshift,
// whose last word Encode names for the person to remember), with 3 or 6 repair words after the
// codes where the mode and form take them, and then an MNC2 record that names them. The sixth
// representation, Embroidery, hides the phrase in a cross-stitch pattern instead: its settings and
// result (recovery-mnemocode-stitch.ts) take the place of the repair words and of the codes'.
import { encodeMnemoCode, type MnemoCodeEncodeResult } from "@ckd/recovery-backup/mnemocode.js";
import { EncodedBackupCheck } from "@ckd/recovery-backup/mnemocode-backup-check.js";
import {
  ALWAYS_MASKED_NOTE,
  UNMASKED_NOTE,
  alwaysMasked,
  isEncodedFormat,
  EncodedForm,
  Masking,
} from "@ckd/recovery-backup/mnemocode-facts.js";
import { BackupCheckSection } from "./recovery-mnemocode-backup-check.js";
import {
  LEGEND_REPAIR_WORDS,
  RepairWordsChoice,
  repairWordsWritten,
} from "./recovery-mnemocode-repair-words.js";
import { REPAIR_WORD_TEXTS } from "@ckd/recovery-backup/mnemocode-repair.js";
import type { MnemoCodeBackupPlan } from "./recovery-mnemocode-backup-plan.js";
import { backupSteps, type BackupFiles } from "./recovery-mnemocode-backup-steps.js";
import { NO_SPLIT, chosenSetValue } from "./recovery-mnemocode-share-choice.js";
import { MnemoCodeHiddenRecord } from "./recovery-mnemocode-hidden-record.js";
import { clearWithSource } from "./recovery-mnemocode-section-run.js";
import { MNEMOCODE_EMBROIDERY } from "./recovery-mnemocode-help.js";
import {
  DatesField,
  installModeAndFormatChoices,
  selectedFormat,
  selectedMode,
} from "./recovery-mnemocode-fields.js";
import {
  appendEncodeFingerprints,
  appendMetadata,
  appendRememberedWord,
  appendPalette,
  formatLabel,
  mncFileName,
} from "./recovery-mnemocode-results.js";
import {
  paragraph,
  renderSensitiveShares,
  installFieldImports,
  PHRASE_FILE_IMPORT,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";

export class MnemoCodeEncodeTab {
  readonly #context: RecoveryFeatureContext;
  readonly #mode = required<HTMLSelectElement>("#mnemocode-encode-mode");
  readonly #format = required<HTMLSelectElement>("#mnemocode-encode-format");
  readonly #dates = new DatesField("encode");
  readonly #result = required<HTMLElement>("#mnemocode-encode-result");
  readonly #backupCheck = new BackupCheckSection("mnemocode-encode", "codes");
  readonly #maskNote = required<HTMLElement>("#mnemocode-encode-mask-note");
  readonly #repair = new RepairWordsChoice("encode", "add");
  readonly #repairField = required<HTMLElement>("#mnemocode-encode-repair-field");
  /** The record, its check and its hidden QR. */
  readonly #codesOutput = required<HTMLElement>("#mnemocode-codes-output");
  readonly #hidden = new MnemoCodeHiddenRecord();
  /** Counts the results shown: a hidden QR belongs to the one it was offered for. */
  #shown = 0;
  readonly #disclosure = new MnemoCodeDisclosureFields();

  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    installModeAndFormatChoices("encode");
    const embroidery = document.createElement("option");
    embroidery.value = MNEMOCODE_EMBROIDERY.value;
    embroidery.textContent = MNEMOCODE_EMBROIDERY.title;
    this.#format.append(embroidery);
    installFieldImports(
      required<HTMLTextAreaElement>("#mnemocode-source"),
      (message) => {
        this.#result.textContent = message;
      },
      { file: PHRASE_FILE_IMPORT, qr: {} },
    );
    this.#mode.addEventListener("change", () => this.#dates.showFor(selectedMode(this.#mode)));
    this.#dates.showFor(selectedMode(this.#mode));
    for (const control of [
      this.#mode,
      this.#format,
      document.querySelector("#mnemocode-split-set"),
    ])
      control?.addEventListener("change", () => this.#showMasking());
    this.#showMasking();
    this.#disclosure.masked.addEventListener("change", () => this.#clear());
    // A record shown for other inputs would be mistaken for the current one.
    for (const control of [this.#mode, this.#format, this.#repair.select]) {
      control.addEventListener("change", () => this.#clear());
    }
    for (const field of [required<HTMLTextAreaElement>("#mnemocode-source"), this.#dates.input]) {
      field.addEventListener("input", () => this.#clear());
    }
    // The record and its hidden QR's PNG go with a new linked phrase, and on Clear all, on leaving
    // the page and when the workspace loses readiness, as the other backup outputs do (R65 L-2).
    clearWithSource(context.jobs, () => this.#clear());
    // One copy of codes is the backup step of a pipeline without a split.
    backupSteps.register({
      name: "codes",
      role: "backup",
      applies: (plan) => !plan.embroidery && plan.split === undefined,
      run: (plan, files) => Promise.resolve(this.#create(plan, files)),
      forget: () => this.#clear(),
    });
  }

  /**
   * MnemoCode writes English words and word numbers only masked: unmasked they are the seed phrase
   * itself, so Direct does not offer them. A copy of the other forms without Seedshift is only
   * disguised; Direct stays offered for them, for plain copies and standard shares, with the line
   * that says what it is worth.
   */
  #showMasking(): void {
    const direct = selectedMode(this.#mode) === "direct";
    this.#disclosure.showFor(selectedMode(this.#mode));
    const options = [...this.#format.querySelectorAll("option")];
    for (const option of options)
      option.disabled = direct && isEncodedFormat(option.value) && alwaysMasked(option.value);
    if (options.find((option) => option.value === this.#format.value)?.disabled === true)
      this.#format.value = options.find((option) => !option.disabled)?.value ?? "";
    const embroidery = this.#format.value === MNEMOCODE_EMBROIDERY.value;
    // Repair words follow one copy of codes: a pattern and shares take none, as MnemoCode's menu
    // asks them only where neither is chosen.
    if (embroidery) this.#repair.fitTo(selectedMode(this.#mode), "auto", LEGEND_REPAIR_WORDS);
    else if (chosenSetValue() !== NO_SPLIT)
      this.#repair.fitTo(selectedMode(this.#mode), "auto", REPAIR_WORD_TEXTS.notWith);
    else this.#repair.fitTo(selectedMode(this.#mode), selectedFormat(this.#format));
    this.#repairField.hidden = embroidery || chosenSetValue() !== NO_SPLIT;
    this.#maskNote.hidden = !direct;
    this.#maskNote.className = "field-note";
    this.#maskNote.textContent = `No Seedshift: ${UNMASKED_NOTE}. ${ALWAYS_MASKED_NOTE.replace("this form shows", "English words and word numbers show")}`;
  }

  #clear(): void {
    this.#shown += 1;
    this.#hidden.offer(undefined, () => false);
    this.#backupCheck.offer(undefined);
    RenderedSecrets.replace(this.#result);
    RecoverySecretLifecycle.concealControl(
      required<HTMLButtonElement>("#toggle-mnemocode-created"),
    );
  }

  /** Makes the record of `plan` and shows it, and gives its file to `files`. */
  #create(plan: MnemoCodeBackupPlan, files: BackupFiles): boolean {
    this.#clear();
    const mode = plan.mode;
    const dates = this.#dates.values(mode);
    const repair = plan.repair;
    const result = encodeMnemoCode(
      this.#context.readMnemonic("mnemocode", "#mnemocode-source"),
      mode,
      selectedFormat(this.#format),
      dates,
      repair,
    );
    this.#codesOutput.hidden = false;
    this.#show(result);
    files.addText(mncFileName(result.mode, result.format), "record", result.record);
    const shown = this.#shown;
    this.#hidden.offer(result.record, () => shown === this.#shown);
    this.#backupCheck.offer(
      new EncodedBackupCheck({
        mnemonic: result.mnemonic,
        format: result.format,
        mode: result.mode,
        dates,
        repair,
      }),
    );
    return true;
  }

  #show(result: MnemoCodeEncodeResult): void {
    appendMetadata(this.#result, result.mode, result.format);
    const label = `${formatLabel(result.format)} of ${Masking.of(result.mode).holds}`;
    // With repair words the codes are written apart, the repair words last, as MnemoCode shows them.
    const recordActions = renderSensitiveShares(
      this.#result,
      [result.repair?.codes ?? result.payload],
      this.#context.writeClipboard,
      [result.repair === undefined ? label : `${label}, then ${result.repair.count} repair words`],
      [
        result.repair === undefined
          ? EncodedForm.of(result.format).apartCodes(result.payload)
          : undefined,
      ],
      () => this.#context.jobs.ready,
    );
    const save = document.createElement("button");
    save.type = "button";
    save.className = "secret-action compact secret-copy-action";
    save.textContent = "Save record";
    save.disabled = true;
    save.addEventListener("click", () => {
      MnemoCodeDownload.text(
        this.#context,
        result.record,
        mncFileName(result.mode, result.format),
        "text/plain",
      );
    });
    recordActions.append(save);
    const saveNote = document.createElement("p");
    saveNote.className = "field-note";
    saveNote.textContent =
      result.repair === undefined
        ? "The saved text record includes the mode, representation, and payload. Dates are not saved."
        : `The saved MNC2 record includes the mode, representation, the words and the ${result.repair.count} repair words, and the codes. Dates are not saved.`;
    if (result.repair !== undefined)
      this.#result.append(paragraph(repairWordsWritten(result.repair.count), "field-note"));
    this.#result.append(saveNote);
    // The Original Seedshift's own last word, which Decode and Restore ask for.
    appendRememberedWord(
      this.#result,
      result.originalLastWord,
      this.#context.writeClipboard,
      () => this.#context.jobs.ready,
    );
    // The encoded fingerprint is MnemoCode's: the codes read as a phrase, when they are a valid one.
    appendEncodeFingerprints(
      this.#result,
      result.mode,
      result.originalFingerprint,
      result.encodedFingerprint,
    );
    // The palette of a backup written in colors.
    if (result.colors !== undefined) appendPalette(this.#result, result.colors);
    MnemoCodeDisclosureFields.render(
      this.#result,
      MnemoCodeDisclosure.masked(
        result.shiftedEnglish,
        result.mode,
        this.#disclosure.masked.checked,
        result.format === "english" ? result.payload : undefined,
      ),
      this.#context.writeClipboard,
      () => this.#context.jobs.ready,
    );
  }
}
