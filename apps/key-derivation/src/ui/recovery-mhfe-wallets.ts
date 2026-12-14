import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { RenderedSecrets } from "./secrets.js";
import { DerivationErrorText } from "./derivation-error-text.js";
// The Hidden wallets tab of the MHFE panel: on a 24-word container every password other than the
// container's own opens another valid wallet. mhfe 0.8.0 has no command of its own for them: they
// are part of `mhfe decrypt`, whose command this tab shows. A session holds the Argon2 work area;
// each password typed shows the wallet it opens. Nothing is listed or counted, on screen or in a
// status line, and the session closes itself after a while without use.
import { MhfeError, type MhfeHiddenWallets } from "@ckd/recovery-mhfe-wasm/core/client.js";
import { InputRevision } from "./recovery-input-revision.js";
import { assertRunsHere, MemoryLevelField, MhfeCommandView } from "./recovery-mhfe-command.js";
import { DecryptCommandSource } from "./recovery-mhfe-command-sources.js";
import { weakPasswordText } from "./recovery-mhfe-encode.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import { MarkedContainer } from "./recovery-mhfe-marked-container.js";
import type { MhfeRun } from "./recovery-mhfe-run.js";
import {
  ContainerField,
  PasswordField,
  PasswordReview,
  PimField,
  StrengthNote,
} from "./recovery-mhfe-fields.js";
import {
  OPEN_STAGES,
  progressCallback,
  describe,
  type StageProgress,
} from "./recovery-mhfe-status.js";
import { MhfeTask, type MhfeWaiting } from "./recovery-mhfe-task.js";
import {
  paragraph,
  renderRecoveredMnemonic,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";

/** A session closes itself after 10 minutes without an open. */
const IDLE_CLOSE_MS = 10 * 60 * 1000;

export class MhfeWalletsTab {
  readonly #context: RecoveryFeatureContext;
  readonly #engine: MhfeEngine;
  readonly #task: MhfeTask;
  readonly #cancel = required<HTMLButtonElement>("#mhfe-wallets-stop");
  readonly #status = required<HTMLElement>("#mhfe-wallets-status");
  readonly #result = required<HTMLElement>("#mhfe-wallets-result");
  readonly #sessionBlock = required<HTMLElement>("#mhfe-wallets-session");
  readonly #sessionNote = required<HTMLElement>("#mhfe-wallets-session-note");
  readonly #openButton = required<HTMLButtonElement>("#mhfe-wallets-open");
  readonly #container: ContainerField;
  readonly #pim = new PimField("wallets");
  readonly #level = new MemoryLevelField("wallets");
  readonly #commandSource = new DecryptCommandSource("wallets", this.#level, () => [this.#pim]);
  readonly #mainPassphrase = new PasswordField(
    "mhfe-wallets-main-passphrase",
    "BIP39 passphrase of the main wallet",
  );
  readonly #passwords = PasswordField.pair(
    "mhfe-wallets-password",
    "both hidden wallet password fields",
  );
  readonly #password = this.#passwords.password;
  readonly #repeat = this.#passwords.repeat;
  readonly #review: PasswordReview;
  readonly #marked: MarkedContainer;
  readonly #inputs: InputRevision;
  #active: MhfeRun | undefined;
  #refusals = new Set<string>();
  #session: MhfeHiddenWallets | undefined;
  #endSession: (() => void) | undefined;
  #ended: Promise<void> | undefined;
  #idleTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(context: RecoveryFeatureContext, engine: MhfeEngine) {
    this.#context = context;
    this.#engine = engine;
    this.#container = new ContainerField("mhfe-wallets-container");
    this.#task = new MhfeTask(context, engine, {
      status: this.#status,
      cancel: this.#cancel,
      name: "An MHFE hidden-wallet session",
      failure: "The session could not start.",
      inputs: required<HTMLElement>("#mhfe-wallets-panel"),
      onEdit: () => {
        this.#clearResult();
      },
    });
    this.#review = new PasswordReview(engine, "mhfe-wallets-password-review", [
      this.#password,
      this.#repeat,
    ]);
    this.#inputs = new InputRevision(required<HTMLElement>("#mhfe-wallets-panel"), () => {
      try {
        this.#active?.cancel();
      } finally {
        this.#clearResult();
      }
    });
    new StrengthNote(
      engine,
      this.#password.input,
      required<HTMLElement>("#mhfe-wallets-strength"),
      weakPasswordText,
    );
    // The session's passwords come only once it is open, so a search with the owner's wallet
    // takes the password of the block's own field.
    this.#marked = new MarkedContainer(context, engine, {
      prefix: "wallets",
      field: this.#container,
      status: this.#status,
      recovery: { pim: this.#pim },
      // Refused before the container is read: the package would work at level 0.
      guard: () => assertRunsHere(this.#commandSource),
      resume: () => this.#start(),
    });
    new MhfeCommandView(context, engine, this.#commandSource, {
      prefix: "wallets",
      panel: required<HTMLElement>("#mhfe-wallets-panel"),
      // The search for missing words is not closed at a level the browser cannot run: its
      // search by the container's own wallet takes none, and one that recovers candidates is
      // refused when it starts (MarkedContainerHost.guard).
      gated: [required<HTMLButtonElement>("#mhfe-wallets-start")],
    });
    required<HTMLButtonElement>("#mhfe-wallets-start").addEventListener("click", () =>
      this.#start(),
    );
    this.#openButton.addEventListener("click", () => void this.#open());
    required<HTMLButtonElement>("#mhfe-wallets-close").addEventListener(
      "click",
      () => void this.#close("Session closed. Its memory and the passwords used were discarded."),
    );
    window.addEventListener("pagehide", () => void this.#close(""));
    WipeRegistry.of(document).register(this.#openButton, () => void this.#close(""));
    // A failed known answer ends the session as Clear does, cancelling an open that still runs:
    // no wallet is shown after it, and the passwords and memory go (R67 L-1).
    context.jobs.onChange((change) => {
      if (change === "ready" && !context.jobs.ready)
        void this.#close("A self-test failed. The session was closed and its memory discarded.");
    });
    const concealShown = (): void => {
      for (const button of this.#result.querySelectorAll<HTMLButtonElement>(
        'button[aria-pressed="true"]',
      ))
        button.click();
    };
    window.addEventListener("blur", concealShown);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") concealShown();
    });
    this.#sessionBlock.hidden = true;
  }

  #start(): void {
    if (!this.#task.available) return;
    if (!this.#clearResult()) return;
    void this.#task.run((run) => this.#openSession(run), { holds: () => this.#sessionEnds() });
  }

  /**
   * Opens the session; the job gate stays held until it ends (#sessionEnds). Only a 24-word
   * container has hidden wallets: the package refuses another with NO_HIDDEN_WALLETS before any
   * work.
   */
  async #openSession(run: MhfeRun): Promise<void> {
    const read = await this.#marked.read(run);
    if (read === undefined) return;
    const { client, facts } = read;
    const { hiddenWalletRefusals, maxPim } = await run.step(() => this.#engine.coreParameters());
    const pim = this.#pim.settled(maxPim);
    this.#refusals = new Set(hiddenWalletRefusals);
    this.#status.textContent = "Starting the session: MHFE reserves its 2 GiB of memory.";
    const session = await run.step(() =>
      client.openHiddenWallets({
        container: facts.container,
        pim,
        mainPassphrase: this.#mainPassphrase.value,
      }),
    );
    // Publish the close lifetime before a native setter can reenter Close.
    this.#ended = new Promise<void>((resolve) => {
      this.#endSession = resolve;
    });
    this.#session = session;
    const current = (): boolean => this.#session === session;
    try {
      this.#mainPassphrase.clear();
      if (!current()) return;
      this.#lockInputs(true);
      if (!current()) return;
      this.#sessionBlock.hidden = false;
      if (!current()) return;
      this.#status.textContent = "";
      if (current()) this.#restartIdleTimer();
    } catch (cause) {
      if (current()) await this.#close("");
      throw cause;
    }
  }

  /** Settles once the open session ends, at once when none opened. */
  #sessionEnds(): Promise<void> {
    const ended = this.#ended ?? Promise.resolve();
    this.#ended = undefined;
    return ended;
  }

  async #open(): Promise<void> {
    const session = this.#session;
    if (session === undefined || this.#openButton.disabled) return;
    const captured = this.#inputs.capture();
    const current = (): boolean => captured() && this.#session === session;
    this.#openButton.disabled = true;
    this.#status.classList.remove("warning");
    try {
      // The review runs under Cancel too: a Cancel during it ends the session like one during
      // the open, since CANCELLED does not keep the session.
      const opened = await this.#engine.runCancellable(
        this.#cancel,
        () => this.#engine.cancelCore(),
        (run) => {
          this.#active = run;
          run.bindCurrent(current);
          return this.#openWallet(run, session);
        },
      );
      if (opened === undefined || !current()) return;
      if ("wait" in opened) {
        this.#status.textContent = opened.wait;
        return;
      }
      this.#showWallet(opened.phrase);
      // No number and no count: the main screen must not tell how many wallets were opened.
      this.#status.textContent = `Opened in ${opened.progress.elapsed()}.`;
      this.#restartIdleTimer();
    } catch (cause) {
      // A close already owns cleanup and its status; a late open refusal cannot overwrite it.
      if (this.#session !== session) return;
      this.#status.classList.add("warning");
      this.#status.textContent = describe(cause, "The wallet could not be opened.");
      // The refusals after which the session stays open are the package's (parameters()).
      if (cause instanceof MhfeError && this.#refusals.has(cause.code) && current()) {
        this.#password.clear();
        this.#repeat.clear();
        this.#password.input.focus();
      } else {
        await this.#close(
          `${this.#status.textContent} The session was closed and its memory discarded.`,
        );
      }
    } finally {
      this.#active = undefined;
      this.#openButton.disabled = false;
    }
  }

  /**
   * The review of the typed password, then the wallet it opens; a waiting outcome while the review
   * waits for the user's answer.
   */
  async #openWallet(
    run: MhfeRun,
    session: MhfeHiddenWallets,
  ): Promise<{ phrase: string; progress: StageProgress } | MhfeWaiting> {
    const password = this.#password.value;
    const passwordRepeat = this.#repeat.value;
    const choice = await this.#review.choose(run, password, passwordRepeat);
    if ("wait" in choice) return choice;
    const progress = await run.step(() => this.#engine.progress(OPEN_STAGES));
    this.#review.assertCurrent(choice);

    const wallet = await run.step(() =>
      session.open({
        password,
        passwordRepeat,
        passwordRepair: choice.repair,
        onProgress: progressCallback(
          run,
          progress,
          this.#status,
          this.#password.input,
          this.#repeat.input,
        ),
      }),
    );
    for (const field of [this.#password.input, this.#repeat.input]) field.value = "";
    return { phrase: wallet.phrase, progress };
  }

  /** Only the wallet just opened is shown; the next open replaces it. */
  #showWallet(phrase: string): void {
    const heading = document.createElement("h3");
    heading.textContent = "Hidden wallet, 24 words";
    RenderedSecrets.replace(this.#result, heading);
    // No Copy: clipboard history would keep a list of the hidden wallets opened. The fingerprint
    // appears only with the phrase, in the Seed Diagnostic under Show phrase.
    renderRecoveredMnemonic(
      this.#result,
      phrase,
      undefined,
      this.#context.useMnemonicInDeriver,
      this.#context.mnemonicToSeed,
    );
    this.#result.append(
      paragraph(
        "No need to write it down: the container and this password give it again.",
        "field-note",
      ),
    );
  }

  /** Ends the session: the package overwrites the passwords and the passphrase it holds. */
  async #close(message: string): Promise<void> {
    const session = this.#session;
    if (session === undefined) return;
    this.#session = undefined;
    const active = this.#active;
    this.#active = undefined;
    const endSession = this.#endSession;
    this.#endSession = undefined;
    let clean = true;
    const release = (operation: () => void): void => {
      try {
        operation();
      } catch {
        clean = false;
      }
    };
    release(() => active?.cancel());
    clearTimeout(this.#idleTimer);
    release(() => RenderedSecrets.replace(this.#result));
    release(() => this.#password.clear());
    release(() => this.#repeat.clear());
    release(() => this.#review.reset());
    release(() => {
      this.#sessionBlock.hidden = true;
    });
    release(() => this.#lockInputs(false));
    try {
      await session.close();
    } catch (cause) {
      message += ` Session cleanup reported: ${describe(cause, "The session worker stopped.")}`;
    } finally {
      // Even a failed close reply cannot retain the worker's Argon2 arena.
      release(() => this.#engine.cancelCore());
      release(() => endSession?.());
      if (!clean) message += ` ${DerivationErrorText.CLEANUP_FAILURE}`;
      this.#status.textContent = "";
      if (message !== "")
        this.#status.textContent =
          `${message} Fund hidden wallets only from sources linked neither to you nor to the main ` +
          "wallet; Change password changes them.";
    }
  }

  #clearResult(): boolean {
    try {
      RenderedSecrets.replace(this.#result);
      return true;
    } catch (cause) {
      this.#status.classList.add("warning");
      this.#status.textContent = DerivationErrorText.of(cause, DerivationErrorText.CLEANUP_FAILURE);
      return false;
    }
  }

  #restartIdleTimer(): void {
    const session = this.#session;
    if (session === undefined) return;
    clearTimeout(this.#idleTimer);
    this.#sessionNote.textContent =
      "Session open. The 2 GiB of Argon2 memory and the passwords used stay inside it until you close it; " +
      "it closes itself after 10 minutes without an open.";
    if (this.#session !== session) return;
    this.#idleTimer = setTimeout(
      () => void this.#close("The session closed itself after 10 minutes without use."),
      IDLE_CLOSE_MS,
    );
  }

  #lockInputs(locked: boolean): void {
    const session = this.#session;
    for (const input of [
      this.#container.textarea,
      this.#pim,
      this.#level,
      this.#mainPassphrase.input,
    ]) {
      if (locked && this.#session !== session) return;
      input.disabled = locked;
    }
  }
}
