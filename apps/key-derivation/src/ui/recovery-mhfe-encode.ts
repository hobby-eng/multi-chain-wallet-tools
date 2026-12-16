// The Encrypt tab of the MHFE panel: a BIP39 phrase into a container as long as a 12- to 21-word
// phrase, or on the user's choice into one of 24 words, with optional repair words for the
// container phrase. Both extras start off: the person chooses 24 words and repair words.
// It asks nothing about a BIP39 passphrase, as the command-line tool asks nothing: in a tool that
// encrypts a phrase such a question looks suspicious, and without an answer the package's list of
// what to keep names any passphrase of the wallet (mhfe docs/BROWSER-PACKAGE.md). A phrase taken
// from Generate & Derive with its BIP39 passphrase is known to have one: the page then says so
// (walletHasPassphrase), and the list names the passphrase itself, which never leaves the page.
import { NewContainerResult } from "./recovery-mhfe-cards.js";
import { MhfeInputText } from "@ckd/recovery-backup/mhfe-input-text.js";
import { MhfeCommandView } from "./recovery-mhfe-command.js";
import { EncryptSettings } from "./recovery-mhfe-command-sources.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import type { MhfeRun } from "./recovery-mhfe-run.js";
import { countWords } from "@ckd/core/text-lines.js";
import {
  ContainerLengthChoice,
  PasswordField,
  PasswordReview,
  StrengthNote,
  reviewSaid,
  strengthWarning,
} from "./recovery-mhfe-fields.js";
import {
  ENCRYPT_STAGES,
  REHEARSE,
  clearOnFirstProgress,
  listed,
  readBackDiffers,
  StageProgress,
} from "./recovery-mhfe-status.js";
import { NewPasswordChoice } from "./recovery-mhfe-new-password.js";
import { MhfeTask, type MhfeTaskOutcome } from "./recovery-mhfe-task.js";
import {
  renderReadBackWords,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";
import { RenderedSecrets } from "./secrets.js";

/** The warning under a new password that the package calls weak. */
export const weakPasswordText = strengthWarning(
  "This password",
  "The Password tab makes a strong one.",
);

export class MhfeEncodeTab {
  readonly #context: RecoveryFeatureContext;
  readonly #engine: MhfeEngine;
  readonly #status = required<HTMLElement>("#mhfe-encrypt-status");
  readonly #readBack = required<HTMLElement>("#mhfe-encrypt-read");
  readonly #source = required<HTMLTextAreaElement>("#mhfe-source");
  readonly #passwords = PasswordField.pair("mhfe-encrypt-password", "both password fields");
  readonly #password = this.#passwords.password;
  readonly #repeat = this.#passwords.repeat;
  readonly #review: PasswordReview;
  readonly #newPassword: NewPasswordChoice;
  readonly #settings: EncryptSettings;
  readonly #result: NewContainerResult;
  readonly #task: MhfeTask;

  constructor(context: RecoveryFeatureContext, engine: MhfeEngine) {
    this.#context = context;
    this.#engine = engine;
    this.#review = new PasswordReview(engine, "mhfe-encrypt-password-review", [
      this.#password,
      this.#repeat,
    ]);
    new StrengthNote(
      engine,
      this.#password.input,
      required<HTMLElement>("#mhfe-encrypt-strength"),
      weakPasswordText,
    );
    this.#newPassword = new NewPasswordChoice(
      engine,
      "encrypt",
      { password: this.#password, repeat: this.#repeat },
      this.#status,
      context.jobs,
      // Read only once the person chooses a kind, after the settings below exist.
      () => this.#settings.runsHere(),
    );
    // A 24-word phrase has only a 24-word container, typed or linked: the link gives its length
    // without its words. The work takes the containers the package offers for it (#encrypt).
    const length = new ContainerLengthChoice(
      required<HTMLSelectElement>("#mhfe-container-length"),
      () => this.#words(),
    );
    this.#source.addEventListener("input", () => length.adapt());
    this.#settings = new EncryptSettings(this.#newPassword, length);
    const command = new MhfeCommandView(context, engine, this.#settings, {
      prefix: "encrypt",
      panel: required<HTMLElement>("#mhfe-create-panel"),
      gated: [required<HTMLButtonElement>("#mhfe-encrypt")],
    });
    // A phrase linked or unlinked changes the length, and the command with it.
    document.addEventListener("recovery-source-change", (event) => {
      if (!(event instanceof CustomEvent) || event.detail !== "mhfe") return;
      length.adapt();
      command.refresh();
    });
    this.#result = new NewContainerResult(
      required<HTMLElement>("#mhfe-encrypt-result"),
      engine,
      context,
    );
    this.#task = new MhfeTask(context, engine, {
      status: this.#status,
      cancel: required<HTMLButtonElement>("#mhfe-encrypt-stop"),
      name: "MHFE encryption",
      failure: "MHFE encryption failed.",
      inputs: required<HTMLElement>("#mhfe-create-panel"),
      source: "mhfe",
      onEdit: () => {
        RenderedSecrets.replace(this.#readBack);
        this.#result.reset();
      },
    });
    required<HTMLButtonElement>("#mhfe-encrypt").addEventListener("click", () => this.#start());
  }

  /**
   * The words of the phrase to encrypt: the linked phrase's count, or the field's. A link whose
   * source changed has no length until the work starts, which refuses it.
   */
  #words(): number {
    try {
      return this.#context.linkedWordCount?.("mhfe") ?? countWords(this.#source.value);
    } catch {
      return 0;
    }
  }

  #start(): void {
    if (!this.#task.available) return;
    RenderedSecrets.replace(this.#readBack);
    this.#result.reset();
    void this.#task.run((run) => this.#encrypt(run), {
      failed: (cause) => this.#result.failed(cause),
    });
  }

  async #encrypt(run: MhfeRun): Promise<MhfeTaskOutcome> {
    const client = await run.step(() => this.#engine.client());
    const parameters = await run.step(() => this.#engine.coreParameters());
    // Refused before the phrase is read: a level the browser cannot run, or a PIM out of range.
    const settings = this.#settings.forBrowser(parameters);
    const linked = this.#context.linkedValue("mhfe");
    using phrase = new MhfeInputText(linked?.mnemonic ?? this.#source.value);
    // Only the answer goes to MHFE, never the passphrase.
    const walletHasPassphrase = linked !== null && linked.passphrase !== "";
    const typed = this.#newPassword.passwords();
    const facts = await run.step(() => phrase.use((text) => client.readPhrase(text)));
    if (phrase.use((text) => readBackDiffers(text, facts.phrase)))
      renderReadBackWords(
        this.#readBack,
        facts.phrase,
        "MHFE read your phrase as these words, written out in full. Check them against your backup.",
        this.#context.writeClipboard,
      );
    const choice = await this.#review.choose(run, typed.password, typed.repeat);
    if ("wait" in choice) return choice;
    // A 24-word phrase has one container, of 24 words, which is its own length: "Same length"
    // takes it, since the package refuses a same-length container for such a phrase.
    const sameLength =
      settings.sameLength && facts.containers.some((offered) => offered.sameLength);
    // About one phrase in four billion also passes the check of another length; automatic detection
    // would then not give it back on its own. The package says so for each container it offers:
    // never for a same-length one, which keeps the phrase's own length.
    const container = facts.containers.find((offered) => offered.sameLength === sameLength);
    const otherLengths = container?.otherLengths ?? [];
    const lengthNote =
      otherLengths.length === 0
        ? ""
        : ` Write down that your phrase has ${facts.words} words and select that length when you recover: ` +
          `by chance it also passes the check of ${listed(otherLengths)} words.`;
    const progress = new StageProgress(ENCRYPT_STAGES, parameters.rounds).expectStage(
      this.#engine.stageSeconds(settings.pim),
    );
    this.#review.assertCurrent(choice);
    const outcome = reviewSaid(choice);
    this.#status.textContent = `Starting · ${facts.words}-word phrase accepted.${outcome}${lengthNote}`;
    const clearPasswords = clearOnFirstProgress(...this.#newPassword.inputs());
    const sealed = await run.step(() =>
      phrase.use((text) =>
        client.encrypt({
          phrase: text,
          password: typed.password,
          passwordRepeat: typed.repeat,
          passwordRepair: choice.repair,
          pim: settings.pim,
          memoryLevel: settings.memoryLevel,
          sameLength,
          repairWordCount: settings.repairWords,
          ...(walletHasPassphrase ? { walletHasPassphrase } : {}),
          onProgress: (report) =>
            run.publish(() => {
              clearPasswords();
              progress.show(this.#status, report, lengthNote);
            }),
          onUnverified: (result) => run.publish(() => this.#result.unverified(result)),
        }),
      ),
    );
    await this.#result.seal(
      sealed,
      {
        verified: "Verified: the container turns back into your original seed phrase.",
        next: REHEARSE,
        ...(typed.made === undefined ? {} : { password: typed.made }),
      },
      run,
    );
    this.#newPassword.forget();
    this.#status.textContent = `Encryption complete in ${progress.elapsed()}.${lengthNote}`;
    this.#status.classList.toggle("warning", lengthNote !== "");
  }
}
