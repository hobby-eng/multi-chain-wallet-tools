import { RenderedSecrets } from "./secrets.js";
import { MnemoCodeDisclosureFields } from "./recovery-mnemocode-disclosure.js";
import { MnemoCodeDisclosure } from "@ckd/recovery-backup/mnemocode-disclosure.js";
import { splitShares } from "@ckd/recovery-backup/mnemocode-shares.js";
import {
  encodeMnemoCode,
  mnemoCodeDatesFor,
  type MnemoCodeFormat,
} from "@ckd/recovery-backup/mnemocode.js";
import { ShareBackupCheck } from "@ckd/recovery-backup/mnemocode-backup-check.js";
import {
  EncodedForm,
  Masking,
  PHRASE_WORDS,
  SHARE_FORMAT_NAMES,
  type ShareFormat,
} from "@ckd/recovery-backup/mnemocode-facts.js";
import { BackupCheckSection } from "./recovery-mnemocode-backup-check.js";
import { selectedMode } from "./recovery-mnemocode-fields.js";
import { appendRememberedWord } from "./recovery-mnemocode-results.js";
import { latestShares } from "./recovery-mnemocode-share-store.js";
import { chosenShareSet, installShareSets } from "./recovery-mnemocode-share-choice.js";
import { backupSteps, type BackupFiles } from "./recovery-mnemocode-backup-steps.js";
import { InputRevision } from "./recovery-input-revision.js";
import {
  installSecretToggle,
  renderSensitiveShares,
  required,
  shownTextsIn,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";
import { ShareActions } from "./recovery-mnemocode-share-actions.js";
import { ShareResultView } from "./recovery-mnemocode-share-result-view.js";
/** The share forms offered, in the command line's display order. */
const SHARE_FORMS: readonly ShareFormat[] = [
  "words",
  "ur",
  "indexes",
  "unicode",
  "colors",
  "colors-unicode",
];
/** Owns the Encode tab's split controls and the lifetime of its current share result. */
export class MnemoCodeSplitSection {
  readonly #context: RecoveryFeatureContext;
  readonly #mode = required<HTMLSelectElement>("#mnemocode-encode-mode");
  readonly #dates = required<HTMLTextAreaElement>("#mnemocode-encode-dates");
  readonly #form = required<HTMLSelectElement>("#mnemocode-split-form");
  readonly #status = required<HTMLElement>("#mnemocode-split-status");
  readonly #result = required<HTMLElement>("#mnemocode-split-result");
  readonly #backupCheck = new BackupCheckSection("mnemocode-split", undefined);
  readonly #copy = required<HTMLInputElement>("#mnemocode-split-copy");
  readonly #disclosure = new MnemoCodeDisclosureFields();
  readonly #original = MnemoCodeDisclosureFields.installOriginal();
  readonly #inputs: InputRevision;

  /** Bind one split operation to the common context and source lifetime. */
  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    installShareSets(required<HTMLSelectElement>("#mnemocode-split-set"));
    this.#form.replaceChildren(
      ...SHARE_FORMS.map((form) => {
        const option = document.createElement("option");
        option.value = form;
        option.textContent = SHARE_FORMAT_NAMES[form];
        return option;
      }),
    );
    // Shares shown for other inputs would be mistaken for the current ones.
    // What is typed into the backup check belongs to the shares shown, not to a new split.
    const section = required<HTMLElement>("#mnemocode-split-stage");
    const check = required<HTMLElement>("#mnemocode-split-check-section");
    check.dataset.resultInteraction = "";
    this.#result.dataset.resultInteraction = "";
    this.#inputs = ShareActions.inputs(section, context, () => this.#changed());
    for (const field of [
      this.#mode,
      this.#dates,
      required<HTMLTextAreaElement>("#mnemocode-source"),
      required<HTMLSelectElement>("#mnemocode-encode-format"),
      this.#disclosure.masked,
    ])
      if (!section.contains(field)) this.#inputs.watch(field);
    document.addEventListener("recovery-source-change", (event) => {
      if (event instanceof CustomEvent && event.detail === "mnemocode") this.#inputs.revise();
    });
    installSecretToggle(
      "#toggle-mnemocode-split-result",
      shownTextsIn("#mnemocode-split-result"),
      "Show split result",
      "Hide split result",
    );
    // A split of codes is the backup step of a pipeline that splits them.
    backupSteps.register({
      name: "split",
      role: "backup",
      applies: (plan) => !plan.embroidery && plan.split !== undefined,
      run: (_plan, files) => this.#split(files),
      forget: () => this.#inputs.revise(),
    });
    this.#changed();
  }

  #changed(): void {
    latestShares.forget("split");
    RenderedSecrets.replace(this.#result);
    // Only this section's Show button: the records of Encode keep theirs.
    required<HTMLElement>("#mnemocode-split-output").dispatchEvent(
      new CustomEvent("secret-content-reset"),
    );
    this.#status.textContent = "";
    this.#status.classList.remove("warning");
    this.#backupCheck.offer(undefined);
  }

  /** Splits the phrase as the stages chose, shows the shares and gives each its own file. */
  async #split(files: BackupFiles): Promise<boolean> {
    if (!ShareActions.available(this.#context)) return false;
    this.#inputs.revise();
    const current = ShareActions.capture(this.#inputs, this.#context);
    const mode = selectedMode(this.#mode);
    const set = chosenShareSet();
    const form = this.#form.value as ShareFormat;
    const dates = this.#dates.value;
    const wholeCopy = this.#copy.checked;
    const originalCopy = MnemoCodeDisclosureFields.originalChoice(this.#original);
    const maskedWords = this.#disclosure.masked.checked;
    const wholeFormat = required<HTMLSelectElement>("#mnemocode-encode-format")
      .value as MnemoCodeFormat;
    // Snapshot every request and presentation choice before the first asynchronous turn.
    const request = {
      phrase: this.#context.readMnemonic("mnemocode", "#mnemocode-source"),
      mode,
      dates: mnemoCodeDatesFor(mode, dates),
      threshold: set.threshold,
      count: set.count,
      form,
    };
    const outcome = await this.#context.jobs.runHeavy("A MnemoCode share split", () =>
      Promise.resolve(splitShares(request)),
    );
    if (!current()) return false;
    required<HTMLElement>("#mnemocode-split-output").hidden = false;
    // The phrase the shares hold, and both fingerprints, are MnemoCode's encode of it, in a form
    // that every mode writes.
    const held = encodeMnemoCode(outcome.original, mode, "unicode", request.dates);
    const clipboard = ShareActions.clipboard(this.#context, current);
    const masking = Masking.of(mode);
    const holds = masking.holds;
    renderSensitiveShares(
      this.#result,
      outcome.shares,
      clipboard,
      outcome.shares.map((_, index) => `Share ${index + 1} of ${set.count}, holds ${holds}`),
      outcome.shares.map((share) => ShareResultView.apartCodes(share, form)),
      current,
      // Each share's QR code is the QR code block's, made as Encode's QR choice says.
      { qr: false },
    );
    // MnemoCode's words for what the shares hold and for both fingerprints (PHRASE_WORDS).
    const fingerprints =
      `${PHRASE_WORDS.originalFingerprint} ${held.originalFingerprint}` +
      (masking.masked
        ? ` · ${PHRASE_WORDS.encodedFingerprint} ${held.encodedFingerprint ?? ""}. ${PHRASE_WORDS.fingerprintRoles}`
        : ".");
    this.#result.append(
      ...ShareResultView.notes([
        `The shares hold ${holds}. ${set.note}. ${SHARE_FORMAT_NAMES[form]}; each share was checked: together they restore it.`,
        `${fingerprints} ${ShareResultView.FINGERPRINT_NOTE}`,
      ]),
      ...(masking.masked
        ? ShareResultView.notes(
            [
              "Only the same dates turn the masked phrase back into the original seed phrase. Keep the dates: the shares do not store them.",
            ],
            "warning-callout",
          )
        : []),
    );
    // The Original Seedshift's last word, which the restore asks for.
    appendRememberedWord(this.#result, outcome.originalLastWord, clipboard, current);
    // The whole phrase in Encode's representation, as MnemoCode's encode --sskr --format shows it.
    let alreadyShown: string | undefined;
    if (wholeCopy) {
      const copy = encodeMnemoCode(outcome.original, mode, wholeFormat, request.dates);
      renderSensitiveShares(
        this.#result,
        [copy.payload],
        clipboard,
        [
          masking.masked
            ? "Complete masked/decoy backup after Seedshift"
            : "Complete original wallet backup",
        ],
        [EncodedForm.of(copy.format).apartCodes(copy.payload)],
        current,
        { qr: false },
      );
      if (copy.format === "english") alreadyShown = copy.payload;
    }
    MnemoCodeDisclosureFields.render(
      this.#result,
      [
        ...MnemoCodeDisclosure.original(outcome.original, wholeFormat, originalCopy),
        ...MnemoCodeDisclosure.masked(held.shiftedEnglish, mode, maskedWords, alreadyShown),
      ],
      clipboard,
      current,
    );
    // Each share is a file of its own, so that the shares can be kept apart.
    outcome.shares.forEach((share, at) =>
      files.addText(`share-${at + 1}.txt`, `share ${at + 1}`, `${share}\n`),
    );
    // A QR code for each share, if one is chosen, as MnemoCode's share QR folder holds them.
    files.written = outcome.shares.map((share, at) => ({
      label: `Share ${at + 1}`,
      text: share,
      fileName: `share-${at + 1}-qr.png`,
    }));
    latestShares.shares = {
      records: outcome.records,
      form,
      masked: Masking.of(mode).masked,
      origin: "split",
    };
    this.#backupCheck.offer(
      new ShareBackupCheck({
        mnemonic: outcome.original,
        mode,
        threshold: set.threshold,
        dates: request.dates,
      }),
    );
    ShareActions.guard(this.#result, current);
    this.#status.textContent = `Split into ${set.count} shares.`;
    return true;
  }
}
