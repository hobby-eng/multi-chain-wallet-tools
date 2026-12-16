import { RenderedSecrets } from "./secrets.js";
import { MnemoCodeDisclosureFields } from "./recovery-mnemocode-disclosure.js";
import { MnemoCodeDisclosure } from "@ckd/recovery-backup/mnemocode-disclosure.js";
// The Encode tab of the MnemoCode panel: a BIP39 phrase into a record in one of five
// representations, directly or shifted by dates (MnemoCode Seedshift or the Original Seedshift,
// whose last word Encode names for the person to remember), with 3 or 6 repair words after the
// codes where the mode and form take them, and then an MNC2 record that names them. The sixth
// representation, Embroidery, hides the phrase in a cross-stitch pattern instead: its settings and
// result (recovery-mnemocode-stitch.ts) take the place of the repair words and of the codes'.
import { encodeMnemoCode } from "@ckd/recovery-backup/mnemocode.js";
import { EncodedBackupCheck } from "@ckd/recovery-backup/mnemocode-backup-check.js";
import {
  ALWAYS_MASKED_NOTE,
  UNMASKED_NOTE,
  alwaysMasked,
  isEncodedFormat,
} from "@ckd/recovery-backup/mnemocode-facts.js";
import { BackupCheckSection } from "./recovery-mnemocode-backup-check.js";
import { LEGEND_REPAIR_WORDS, RepairWordsChoice } from "./recovery-mnemocode-repair-words.js";
import { REPAIR_WORD_TEXTS } from "@ckd/recovery-backup/mnemocode-repair.js";
import type { MnemoCodeBackupPlan } from "./recovery-mnemocode-backup-plan.js";
import { backupSteps, type BackupFiles } from "./recovery-mnemocode-backup-steps.js";
import { NO_SPLIT, chosenSetValue } from "./recovery-mnemocode-share-choice.js";
import { EncodeResultView } from "./recovery-mnemocode-encode-result.js";
import { clearWithSource } from "./recovery-mnemocode-section-run.js";
import { MNEMOCODE_EMBROIDERY } from "./recovery-mnemocode-help.js";
import {
  DatesField,
  installModeAndFormatChoices,
  selectedFormat,
  selectedMode,
} from "./recovery-mnemocode-fields.js";
import { mncFileName } from "./recovery-mnemocode-results.js";
import {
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
  readonly #view: EncodeResultView;
  readonly #backupCheck = new BackupCheckSection("mnemocode-encode", "codes");
  readonly #maskNote = required<HTMLElement>("#mnemocode-encode-mask-note");
  readonly #repair = new RepairWordsChoice("encode", "add");
  readonly #repairField = required<HTMLElement>("#mnemocode-encode-repair-field");
  /** What to write down; the fingerprints and the masked phrase have blocks of their own. */
  readonly #codesOutput = required<HTMLElement>("#mnemocode-codes-output");
  readonly #disclosure = new MnemoCodeDisclosureFields();

  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    this.#view = new EncodeResultView(context);
    installModeAndFormatChoices("encode");
    const embroidery = document.createElement("option");
    embroidery.value = MNEMOCODE_EMBROIDERY.value;
    embroidery.textContent = MNEMOCODE_EMBROIDERY.title;
    this.#format.append(embroidery);
    installFieldImports(
      required<HTMLTextAreaElement>("#mnemocode-source"),
      // A refused import retires the shown record first, its fields emptied (AUD-036-SEC002).
      (message) => {
        this.#clear();
        RenderedSecrets.text(this.#result, message);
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
    // The record goes with a new linked phrase, and on Clear, on leaving the page and when the
    // workspace loses readiness, as the other backup outputs do (R65 L-2).
    clearWithSource(context.jobs, this.#mode, () => this.#clear());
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
    this.#backupCheck.offer(undefined);
    this.#view.clear();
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
    this.#view.show(
      result,
      MnemoCodeDisclosure.masked(
        result.shiftedEnglish,
        result.mode,
        this.#disclosure.masked.checked,
        result.format === "english" ? result.payload : undefined,
      ),
    );
    files.addText(mncFileName(result.mode, result.format), "record", result.record);
    // The QR code, if one is chosen, holds the codes as written, as MnemoCode's encode --qr does.
    files.written = [
      { label: "QR code", text: result.repair?.codes ?? result.payload, fileName: "qr-code.png" },
    ];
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
}
