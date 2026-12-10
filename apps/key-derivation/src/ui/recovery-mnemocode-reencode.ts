// Re-encode an old backup through MnemoCode's confirmation owner, then the existing Encode tab. A
// SeedStitch legend line stands for the word numbers of the phrase it holds, whose Seedshift the
// mode names, as in Decode; raw codes may end with repair words, which put them right first, and
// Shamir shares are restored first (recovery-mnemocode-reencode-shares.ts).
import { readHiddenQrRecord } from "@ckd/recovery-backup/mnemocode-hidden-qr.js";
import { fingerprintWithoutPassphrase } from "@ckd/recovery-backup/fingerprint.js";
import {
  MnemoCodeReEncoding,
  MnemoCodeReEncodingDraft,
  MnemoCodeReEncodingError,
  RE_ENCODING_WORDS,
  type ReEncodingInput,
} from "@ckd/recovery-backup/mnemocode-reencoding.js";
import {
  effectiveMnemoCodeMode,
  mnemoCodeRecord,
  type MnemoCodeFormat,
} from "@ckd/recovery-backup/mnemocode.js";
import {
  legendCorrectionWarning,
  readStitchLegendLine,
  STITCH_LEGEND_FORM,
} from "@ckd/recovery-backup/mnemocode-stitch.js";
import { SecretValue } from "@ckd/core/secret-value.js";
import { installStitchPdfImport } from "./recovery-mnemocode-stitch-pdf.js";
import { BackupFilePick } from "./recovery-mnemocode-file-pick.js";
import { CARDS_WORD_COUNT_NOTE } from "@ckd/recovery-backup/mnemocode-files.js";
import { InputRevision } from "./recovery-input-revision.js";
import { WalletEvidenceField } from "./recovery-mnemocode-evidence.js";
import { installTextFileImport } from "@ckd/ui/text-file-import.js";
import { qrText } from "@ckd/ui/qr-text.js";
import {
  DatesField,
  LastWordField,
  chosenPhraseWords,
  installModeAndFormatChoices,
  installOptionHelp,
  installPhraseWordCounts,
  selectedMode,
  WholeRead,
} from "./recovery-mnemocode-fields.js";
import {
  appendRepairReport,
  LEGEND_REPAIR_WORDS,
  recordRepairWords,
  RepairWordsChoice,
} from "./recovery-mnemocode-repair-words.js";
import {
  MNEMOCODE_AUTO_FORMAT_HELP,
  MNEMOCODE_DECODE_MODE_HELP,
  MNEMOCODE_FORMAT_HELP,
} from "./recovery-mnemocode-help.js";
import { appendRecoveredFingerprint } from "./recovery-mnemocode-results.js";
import { reEncodeShares } from "./recovery-mnemocode-reencode-shares-selection.js";
import type { ReEncodeShares } from "./recovery-mnemocode-reencode-shares.js";
import { Masking } from "@ckd/recovery-backup/mnemocode-facts.js";
import { attachMnemoCodeWordHints } from "./recovery-mnemocode-word-hints.js";
import {
  installFieldImports,
  installSecretToggle,
  paragraph,
  renderRecoveredSecret,
  required,
  RECORD_FILE_IMPORT,
  PHRASE_FILE_IMPORT,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";

const PREFIX = "mnemocode-reencode";

function reencodingErrorText(cause: unknown, fallback: string): string {
  if (cause instanceof MnemoCodeReEncodingError)
    return "Read the old backup again before confirming its phrase.";
  return cause instanceof Error ? cause.message : fallback;
}

export class MnemoCodeReEncodeTab {
  readonly #context: RecoveryFeatureContext;
  readonly #input = required<HTMLTextAreaElement>(`#${PREFIX}-input`);
  readonly #mode = required<HTMLSelectElement>(`#${PREFIX}-mode`);
  readonly #format = required<HTMLSelectElement>(`#${PREFIX}-format`);
  readonly #words = required<HTMLSelectElement>(`#${PREFIX}-words`);
  readonly #repair = new RepairWordsChoice("reencode", "read");
  /** What a QR code or a file other than cards put in the field, which no word count cuts. */
  readonly #whole = new WholeRead();
  readonly #lastWord = new LastWordField("reencode");
  readonly #dates = new DatesField("reencode");
  readonly #result = required<HTMLElement>(`#${PREFIX}-result`);
  readonly #confirm = required<HTMLElement>(`#${PREFIX}-confirmation`);
  readonly #person = required<HTMLInputElement>(`#${PREFIX}-person`);
  readonly #continue = required<HTMLButtonElement>(`#${PREFIX}-continue`);
  readonly #status = required<HTMLElement>(`#${PREFIX}-status`);
  readonly #evidence = new WalletEvidenceField(PREFIX);
  /** Re-encode's share path, in a build with MnemoCode's shares. */
  readonly #shares: ReEncodeShares | undefined;
  readonly #inputs: InputRevision;
  readonly #walletInputs: InputRevision;
  #snapshot: MnemoCodeReEncodingDraft | undefined;
  #session: MnemoCodeReEncoding | undefined;
  #current: () => boolean = () => false;
  #linked = false;
  #handoffRevision = 0;
  #confirmedPassphrase: SecretValue<string> | undefined;

  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    this.#shares =
      reEncodeShares === undefined
        ? undefined
        : new reEncodeShares(context, {
            read: required<HTMLButtonElement>(`#${PREFIX}-read`),
            cancel: required<HTMLButtonElement>(`#${PREFIX}-stop`),
            status: this.#status,
            result: this.#result,
          });
    installModeAndFormatChoices("reencode", true);
    installPhraseWordCounts(this.#words);
    this.#evidence.optional = false;
    this.#inputs = new InputRevision(required(`#${PREFIX}-inputs`), () => this.#clear());
    this.#walletInputs = new InputRevision(required(`#${PREFIX}-wallet-inputs`), () =>
      this.#resetConfirmation(),
    );
    this.#inputs.bindPageLifetime();
    context.jobs.onChange((change) => {
      if (change === "ready" && !context.jobs.ready) this.#inputs.revise();
    });
    installSecretToggle(
      `#toggle-${PREFIX}-input`,
      `#${PREFIX}-input`,
      "Show",
      "Hide",
      "old backup",
    );
    installSecretToggle(
      `#toggle-${PREFIX}-last-word`,
      `#${PREFIX}-last-word`,
      "Show",
      "Hide",
      "last word",
    );
    attachMnemoCodeWordHints(this.#input, "codes");
    attachMnemoCodeWordHints(this.#lastWord.input, "phrase");
    installTextFileImport(document, this.#lastWord.input, {
      accept: PHRASE_FILE_IMPORT.accept,
      preserveWhitespace: false,
    });
    installFieldImports(
      this.#input,
      (text) => {
        this.#status.textContent = text;
      },
      {
        file: { ...RECORD_FILE_IMPORT, normalize: (text) => this.#whole.remember(text.trim()) },
        qr: {
          readHidden: readHiddenQrRecord,
          onDecoded: (decoded) => this.#whole.remember(qrText(decoded).trim()),
        },
      },
    );
    installStitchPdfImport(this.#input, (text) => {
      this.#status.textContent = text;
    });
    new BackupFilePick(context, "reencode", "backups", (chosen) => {
      if (chosen.kind !== "backup") return;
      if (chosen.cards === undefined) this.#whole.remember(chosen.text);
      else this.#whole.forget();
      this.#input.value = chosen.text;
      if (chosen.form !== undefined && chosen.form !== "legend") this.#format.value = chosen.form;
      this.#input.dispatchEvent(new Event("input", { bubbles: true }));
      if (chosen.cards !== undefined) {
        this.#status.textContent = CARDS_WORD_COUNT_NOTE;
        this.#words.focus();
      }
    });
    installOptionHelp(
      this.#mode,
      `#${PREFIX}-mode-help`,
      (value) => MNEMOCODE_DECODE_MODE_HELP[value as ReEncodingInput["mode"]],
    );
    installOptionHelp(this.#format, `#${PREFIX}-format-help`, (value) =>
      value === "auto"
        ? MNEMOCODE_AUTO_FORMAT_HELP
        : MNEMOCODE_FORMAT_HELP[value as MnemoCodeFormat],
    );
    for (const control of [this.#input, this.#mode, this.#format]) {
      for (const event of ["input", "change"])
        control.addEventListener(event, () => this.#showDates());
    }
    required<HTMLButtonElement>(`#${PREFIX}-read`).addEventListener("click", () => this.#read());
    required<HTMLButtonElement>(`#${PREFIX}-wallet-check`).addEventListener(
      "click",
      () => void this.#checkWallet(),
    );
    this.#person.addEventListener("change", () => {
      const checked = this.#person.checked;
      this.#walletInputs.revise();
      this.#person.checked = checked;
      this.#continue.disabled =
        this.#session === undefined ||
        (!this.#person.checked && this.#session.confirmation === undefined);
    });
    this.#continue.addEventListener("click", () => this.#use());
    this.#showDates();
    this.#clear();
  }

  /**
   * The dates and the last word that the mode asks for, a record's own mode, else the one chosen;
   * and the repair-word question, which a record or a legend answers itself.
   */
  #showDates(): void {
    let mode = selectedMode(this.#mode);
    let unused: string | undefined;
    try {
      const legend = readStitchLegendLine(this.#input.value);
      const input = legend?.codes ?? this.#input.value;
      mode = effectiveMnemoCodeMode(input, mode);
      unused =
        legend === undefined ? recordRepairWords(mnemoCodeRecord(input)) : LEGEND_REPAIR_WORDS;
    } catch {
      // A legend line that does not read yet names no mode: the chosen one stands. Reading reports
      // other invalid input; an edit must still revoke old confirmation.
    }
    this.#dates.showFor(mode);
    this.#lastWord.showFor(mode);
    this.#repair.fitTo(mode, this.#format.value as MnemoCodeFormat | "auto", unused);
  }

  #revokeLink(): void {
    if (!this.#linked) return;
    this.#linked = false;
    document.dispatchEvent(new CustomEvent("recovery-source-change", { detail: "mnemocode" }));
  }

  #clear(): void {
    this.#shares?.revise();
    this.#handoffRevision += 1;
    this.#confirmedPassphrase?.wipe();
    this.#confirmedPassphrase = undefined;
    this.#snapshot?.wipe();
    this.#session?.wipe();
    this.#snapshot = undefined;
    this.#session = undefined;
    this.#revokeLink();
    this.#result.replaceChildren();
    this.#confirm.hidden = true;
    this.#person.checked = false;
    this.#continue.disabled = true;
    this.#status.textContent = "";
  }

  #resetConfirmation(): void {
    this.#handoffRevision += 1;
    this.#confirmedPassphrase?.wipe();
    this.#confirmedPassphrase = undefined;
    this.#session?.wipe();
    this.#session =
      this.#snapshot !== undefined && this.#current() ? this.#snapshot.open() : undefined;
    this.#revokeLink();
    this.#person.checked = false;
    this.#continue.disabled = true;
    this.#status.textContent = "";
  }

  #read(): void {
    if (!this.#context.jobs.ready) return;
    this.#clear();
    this.#current = this.#inputs.capture();
    try {
      // Shares given in place of codes go through Restore's search first, as MnemoCode's
      // re-encode takes them.
      const shares = this.#shares;
      if (shares?.holds(this.#input.value) === true) {
        void this.#readShares(shares, this.#current);
        return;
      }
      // A legend holds a whole phrase: every word number of it is read, as the mode chosen holds it.
      const legend = readStitchLegendLine(this.#input.value);
      const input = legend?.codes ?? this.#input.value;
      const mode = selectedMode(this.#mode);
      const lastWord = this.#lastWord.value(effectiveMnemoCodeMode(input, mode));
      const snapshot: ReEncodingInput = Object.freeze({
        input,
        mode,
        format:
          legend === undefined
            ? (this.#format.value as MnemoCodeFormat | "auto")
            : STITCH_LEGEND_FORM,
        dates: this.#dates.input.value,
        // A record, and the codes of a QR code or a file other than cards, are read whole.
        ...(legend === undefined
          ? {
              layout: {
                words: this.#whole.holds(this.#input) ? undefined : chosenPhraseWords(this.#words),
                repair: this.#repair.value,
              },
            }
          : {}),
        ...(lastWord === undefined ? {} : { lastWord }),
      });
      this.#open(new MnemoCodeReEncodingDraft(snapshot));
      const correction = legend === undefined ? undefined : legendCorrectionWarning(legend);
      if (correction !== undefined) this.#result.append(paragraph(correction, "warning-callout"));
    } catch (cause) {
      this.#refused(cause);
    }
  }

  /**
   * Restores the shares typed with the old mode, dates and last word, in the worker; the phrase
   * they give opens, or the person chooses among several.
   */
  async #readShares(shares: ReEncodeShares, current: () => boolean): Promise<void> {
    const mode = selectedMode(this.#mode);
    const phrases = await shares.restore({
      shares: this.#input.value,
      mode,
      dates: Masking.of(mode).masked ? this.#dates.input.value : undefined,
      lastWord: this.#lastWord.value(mode),
    });
    if (phrases === undefined || !current()) return;
    const open = (phrase: string): void => {
      if (!current()) return;
      this.#result.replaceChildren();
      try {
        this.#open(MnemoCodeReEncodingDraft.ofRestoredPhrase(phrase));
      } catch (cause) {
        this.#refused(cause);
      }
    };
    const [only] = phrases;
    if (phrases.length === 1 && only !== undefined) open(only);
    else shares.choose(phrases, open);
  }

  /** Opens `draft`'s confirmation and shows the old phrase, to be confirmed. */
  #open(draft: MnemoCodeReEncodingDraft): void {
    this.#snapshot = draft;
    this.#session = draft.open();
    this.#confirm.hidden = false;
    const phrase = this.#session.phrase;
    renderRecoveredSecret(
      this.#result,
      phrase,
      { reveal: "Show old phrase", hide: "Hide old phrase", copy: "Copy old phrase" },
      undefined,
      undefined,
      undefined,
      undefined,
      this.#current,
    );
    appendRecoveredFingerprint(
      this.#result,
      fingerprintWithoutPassphrase(phrase, this.#context.mnemonicToSeed),
    );
    appendRepairReport(this.#result, this.#session.repair);
    this.#result.append(
      paragraph(
        "A valid BIP39 checksum does not confirm the old backup. Recognise the phrase or its fingerprint, or compare it with the wallet before making the new backup.",
        "warning-callout",
      ),
      paragraph(
        `${RE_ENCODING_WORDS.oldBackupStillOpens} The new dates and representation are chosen in Encode; its share, card and backup-check options apply to the same confirmed phrase.`,
        "field-note",
      ),
    );
  }

  /** Says why the old backup was not read, and keeps nothing of it. */
  #refused(cause: unknown): void {
    this.#snapshot?.wipe();
    this.#session?.wipe();
    this.#snapshot = undefined;
    this.#session = undefined;
    this.#status.textContent = reencodingErrorText(cause, "The old backup could not be read.");
  }

  async #checkWallet(): Promise<void> {
    if (!this.#context.jobs.ready) return;
    this.#resetConfirmation();
    const session = this.#session;
    if (session === undefined) return;
    const current = this.#walletInputs.capture();
    try {
      const wallet = this.#evidence.request();
      if (wallet === undefined) throw new Error("Choose the wallet to compare with.");
      // One phrase compared with the wallet: MnemoCode does it at once, here.
      await this.#context.jobs.runHeavy("Confirm the old MnemoCode backup", () => {
        const match = session.confirmByWallet(wallet);
        if (!current() || !this.#current() || session !== this.#session) return Promise.resolve();
        this.#status.textContent = [
          match.warning,
          match.matched ? session.confirmationLine(wallet) : RE_ENCODING_WORDS.notMatched,
        ]
          .filter(Boolean)
          .join(" ");
        this.#continue.disabled = !match.matched;
        return Promise.resolve();
      });
    } catch (cause) {
      if (current() && this.#current() && session === this.#session)
        this.#status.textContent = reencodingErrorText(cause, "Wallet comparison failed.");
    }
  }

  #use(): void {
    if (!this.#context.jobs.ready) return;
    const session = this.#session;
    if (session === undefined || !this.#current()) return;
    try {
      if (this.#person.checked) session.confirmByPerson();
      session.confirmedPhrase();
      const link = this.#context.useRecoverySource;
      if (link === undefined) throw new Error("The shared backup source owner is unavailable.");
      const oldCurrent = this.#current;
      const revision = this.#handoffRevision;
      this.#confirmedPassphrase?.wipe();
      this.#confirmedPassphrase = SecretValue.text(this.#evidence.passphrase);
      this.#linked = true;
      // The source owner retains only a revocable capability, never an expired session or factor.
      link(
        {
          label: "Confirmed old MnemoCode backup",
          read: () =>
            oldCurrent() &&
            revision === this.#handoffRevision &&
            this.#session !== undefined &&
            this.#confirmedPassphrase !== undefined
              ? {
                  mnemonic: this.#session.confirmedPhrase(),
                  passphrase: this.#confirmedPassphrase.value,
                }
              : null,
        },
        "mnemocode",
      );
    } catch (cause) {
      this.#status.textContent = reencodingErrorText(cause, "The phrase is not confirmed.");
    }
  }
}
