import { diagnoseMnemonic } from "@ckd/core/bip39.js";
import { MnemonicFingerprint } from "@ckd/core/mnemonic-fingerprint.js";
import { requireQueryElement } from "@ckd/ui/dom.js";
import type { RecoveryFeatureContext } from "./recovery-workspace-shared.js";
import type { RecoverySourceTarget } from "./recovery-source-link.js";
import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";
import { SeedDiagnosticView } from "./seed-diagnostic-view.js";
import { Bip39InputText } from "./bip39-input-text.js";
import { SELF_TEST_NOT_PASSED } from "./crypto-self-test-gate.js";

type DiagnosticContext = Pick<
  RecoveryFeatureContext,
  "jobs" | "linkedValue" | "linkedSourceRevealed" | "mnemonicToSeed"
>;

/**
 * The passphrase that a tool's backup stores with the phrase or applies to it, where its settings
 * decide that: the diagnostic then shows the fingerprint of the wallet the backup restores, and
 * says which one it is (AUD-045-FUN002).
 */
export interface BackedUpPassphrase {
  /** The fields that decide it. */
  readonly fields: readonly string[];
  /** The passphrase, empty where the backup leaves it out; `linked` is the linked wallet's. */
  readonly read: (linked: string | undefined) => string;
}

/**
 * Owns the diagnostic's native bindings, disclosure and readiness for one recovery source field.
 * @help deriver-recovery-seed-diagnostic
 */
export class RecoveryMnemonicDiagnostic {
  readonly #context: DiagnosticContext;
  readonly #target: Exclude<RecoverySourceTarget, "matcher">;
  readonly #input: HTMLTextAreaElement;
  readonly #passphrase: BackedUpPassphrase | undefined;
  readonly #root: HTMLElement;
  #revision = 0;

  /** Bind native events; neither a closed gate nor concealment may start a fingerprint KDF. */
  constructor(
    context: DiagnosticContext,
    target: Exclude<RecoverySourceTarget, "matcher">,
    inputSelector: string,
    revealButtonSelector: string,
    passphrase?: BackedUpPassphrase,
  ) {
    this.#context = context;
    this.#target = target;
    this.#input = requireQueryElement<HTMLTextAreaElement>(document, inputSelector);
    const reveal = requireQueryElement<HTMLButtonElement>(document, revealButtonSelector);
    this.#passphrase = passphrase;
    this.#root = RecoveryMnemonicDiagnostic.create();
    this.#input.after(this.#root);
    this.#input.addEventListener("input", this.#update);
    for (const field of passphrase?.fields ?? [])
      requireQueryElement<HTMLElement>(document, field).addEventListener("input", this.#update);
    reveal.addEventListener("click", () => queueMicrotask(this.#update));
    RecoverySecretLifecycle.onConceal(reveal, this.#update);
    for (const type of ["recovery-source-change", "recovery-source-visibility"])
      document.addEventListener(type, (event) => {
        if (event instanceof CustomEvent && event.detail === target) this.#update();
      });
    context.jobs.onChange((change) => {
      if (change === "ready") this.#update();
    });
    this.#update();
  }

  readonly #update = (): void => {
    const revision = ++this.#revision;
    const context = this.#context;
    if (!context.jobs.ready) {
      SeedDiagnosticView.unavailable(document, this.#root, SELF_TEST_NOT_PASSED);
      return;
    }
    const ready = context.jobs.captureReadiness();
    const current = (): boolean => ready() && revision === this.#revision;
    let linked: ReturnType<DiagnosticContext["linkedValue"]>;
    try {
      linked = context.linkedValue(this.#target);
    } catch {
      if (!current()) return;
      SeedDiagnosticView.unavailable(
        document,
        this.#root,
        "The linked recovery source is unavailable. Choose it again to inspect it.",
      );
      return;
    }
    if (!current()) return;
    const revealed =
      linked === null
        ? !this.#input.classList.contains("concealed")
        : context.linkedSourceRevealed(this.#target);
    // A tool without such settings shows the linked wallet, or the phrase typed on its own.
    const passphrase = !revealed
      ? ""
      : this.#passphrase === undefined
        ? (linked?.passphrase ?? "")
        : this.#passphrase.read(linked?.passphrase);
    RecoveryMnemonicDiagnostic.render(
      this.#root,
      linked?.mnemonic ?? this.#input.value,
      passphrase,
      revealed,
      context.mnemonicToSeed,
      current,
      this.#passphrase === undefined
        ? undefined
        : passphrase === ""
          ? "without a BIP39 passphrase"
          : "with the backup's BIP39 passphrase",
    );
  };

  /** A new native panel with one retained, non-secret heading. */
  static create(): HTMLElement {
    const diagnostic = document.createElement("section");
    diagnostic.className = "seed-diagnostic recovered-seed-diagnostic";
    const heading = document.createElement("div");
    heading.className = "seed-diagnostic-head";
    const title = document.createElement("h3");
    title.textContent = "Seed Diagnostic";
    // The heading's chip, as in the Seed Diagnostic of Generate & Derive (index.html).
    const scope = document.createElement("span");
    scope.className = "status-chip";
    scope.append(document.createElement("i"), " Local only");
    heading.append(title, scope);
    diagnostic.append(heading);
    return diagnostic;
  }

  /**
   * Inspect bounded phrase input; seed bytes end before rendering, including failed rendering.
   * `wallet` says which wallet of the phrase the fingerprint is of, where that is a choice.
   */
  static render(
    root: HTMLElement,
    mnemonic: string,
    passphrase: string,
    revealed: boolean,
    mnemonicToSeed: RecoveryFeatureContext["mnemonicToSeed"],
    current: () => boolean = () => true,
    wallet?: string,
  ): void {
    if (!current()) return;
    try {
      using report = diagnoseMnemonic(mnemonic);
      let fingerprint: string | null = null;
      if (report.checksumValid && revealed && current()) {
        fingerprint = MnemonicFingerprint.fromPhrase(report.normalized, passphrase, mnemonicToSeed);
      }
      if (!current()) return;
      SeedDiagnosticView.render(root.ownerDocument, root, report, fingerprint, revealed, wallet);
    } catch (cause) {
      if (!current()) return;
      const message = Bip39InputText.of(cause);
      if (message === undefined) throw cause;
      SeedDiagnosticView.unavailable(root.ownerDocument, root, message);
    }
  }

  /** Compatibility installer for each recovery feature's source controls. */
  static install(
    context: DiagnosticContext,
    target: Exclude<RecoverySourceTarget, "matcher">,
    inputSelector: string,
    revealButtonSelector: string,
    passphrase?: BackedUpPassphrase,
  ): void {
    new RecoveryMnemonicDiagnostic(
      context,
      target,
      inputSelector,
      revealButtonSelector,
      passphrase,
    );
  }
}
