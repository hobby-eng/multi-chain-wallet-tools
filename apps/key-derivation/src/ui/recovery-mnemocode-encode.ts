import { MnemoCodeDownload } from "./recovery-mnemocode-download.js";
import { RenderedSecrets } from "./secrets.js";
import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";
import { MnemoCodeDisclosureFields } from "./recovery-mnemocode-disclosure.js";
import { MnemoCodeDisclosure } from "@ckd/recovery-backup/mnemocode-disclosure.js";
// The Encode tab of the MnemoCode panel: a BIP39 phrase into an MNC1 record in one of five
// representations, directly or shifted by dates (MnemoCode Seedshift or the Original Seedshift,
// whose last word Encode names for the person to remember).
import {
  encodeMnemoCode,
  type MnemoCodeEncodeResult,
  type MnemoCodeFormat,
  type MnemoCodeMode,
} from "@ckd/recovery-backup/mnemocode.js";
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
import { MNEMOCODE_FORMAT_HELP, MNEMOCODE_MODE_HELP } from "./recovery-mnemocode-help.js";
import {
  DatesField,
  installOptionHelp,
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
  readonly #disclosure = new MnemoCodeDisclosureFields();

  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    installModeAndFormatChoices("encode");
    installFieldImports(
      required<HTMLTextAreaElement>("#mnemocode-source"),
      (message) => {
        this.#result.textContent = message;
      },
      { file: PHRASE_FILE_IMPORT, qr: {} },
    );
    installOptionHelp(
      this.#mode,
      "#mnemocode-mode-help",
      (value) => MNEMOCODE_MODE_HELP[value as MnemoCodeMode],
    );
    installOptionHelp(
      this.#format,
      "#mnemocode-format-help",
      (value) => MNEMOCODE_FORMAT_HELP[value as MnemoCodeFormat],
    );
    this.#mode.addEventListener("change", () => this.#dates.showFor(selectedMode(this.#mode)));
    this.#dates.showFor(selectedMode(this.#mode));
    for (const control of [this.#mode, this.#format])
      control.addEventListener("change", () => this.#showMasking());
    this.#showMasking();
    this.#disclosure.masked.addEventListener("change", () => this.#clear());
    // A record shown for other inputs would be mistaken for the current one.
    for (const control of [this.#mode, this.#format]) {
      control.addEventListener("change", () => this.#clear());
    }
    for (const field of [required<HTMLTextAreaElement>("#mnemocode-source"), this.#dates.input]) {
      field.addEventListener("input", () => this.#clear());
    }
    document.addEventListener("recovery-source-change", (event) => {
      if (event instanceof CustomEvent && event.detail === "mnemocode") this.#clear();
    });
    required<HTMLButtonElement>("#encode-mnemocode").addEventListener("click", () =>
      this.#encode(),
    );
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
    this.#maskNote.hidden = !direct;
    this.#maskNote.className = "field-note";
    this.#maskNote.textContent = `Direct: ${UNMASKED_NOTE}. ${ALWAYS_MASKED_NOTE.replace("this form shows", "English words and word numbers show")}`;
  }

  #clear(): void {
    this.#backupCheck.offer(undefined);
    RenderedSecrets.replace(this.#result);
    RecoverySecretLifecycle.concealControl(
      required<HTMLButtonElement>("#toggle-mnemocode-created"),
    );
  }

  #encode(): void {
    this.#clear();
    try {
      const mode = selectedMode(this.#mode);
      const dates = this.#dates.values(mode);
      const result = encodeMnemoCode(
        this.#context.readMnemonic("mnemocode", "#mnemocode-source"),
        mode,
        selectedFormat(this.#format),
        dates,
      );
      this.#show(result);
      this.#backupCheck.offer(
        new EncodedBackupCheck({
          mnemonic: result.mnemonic,
          format: result.format,
          mode: result.mode,
          dates,
        }),
      );
    } catch (cause) {
      this.#result.textContent =
        cause instanceof Error ? cause.message : "MnemoCode encoding failed.";
    }
  }

  #show(result: MnemoCodeEncodeResult): void {
    appendMetadata(this.#result, result.mode, result.format);
    const recordActions = renderSensitiveShares(
      this.#result,
      [result.payload],
      this.#context.writeClipboard,
      [`${formatLabel(result.format)} of ${Masking.of(result.mode).holds}`],
      [EncodedForm.of(result.format).apartCodes(result.payload)],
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
      "The saved text record includes the mode, representation, and payload. Dates are not saved.";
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
