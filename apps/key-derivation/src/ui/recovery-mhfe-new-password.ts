// A new container password where one is set (Encode, the new password of Change password), as
// `mhfe` offers it (mhfe src/bin/mhfe/made_password.rs): the person's own, typed twice, or one that
// MhfePasswords.make() makes when the person presses Generate: five dice words, five words and a
// check word, or sixteen random characters. A password made goes into the password field itself,
// read-only and concealed until Show; the second field then asks for it typed back from the
// person's written copy, as mhfe does, and only an exact copy is used. The "?" of the field says
// what was made and that it is not stored. The result names how it was made, never the words.
import type { MhfePasswords } from "@ckd/recovery-mhfe-wasm/passwords/passwords.js";
import type { RecoveryJobGate } from "./recovery-job-gate.js";
import { SecretValue } from "@ckd/core/secret-value.js";
import { ErrorCatalog } from "@ckd/core/error-catalog.js";
import type { PasswordField } from "./recovery-mhfe-fields.js";
import { describe } from "./recovery-mhfe-status.js";
import { required } from "./recovery-workspace-shared.js";

type MadeKind = "words" | "checkWord" | "characters";

const ERRORS = new ErrorCatalog("wallet.mhfe-password-choice", {
  generate: () => "Press Generate to make the password first.",
  copy: () => "Type the generated password back from your written copy.",
  differs: () => "That is not the password generated: correct your copy from what you wrote down.",
  kind: () => "Choose a supported password kind.",
});

/** A password made, held only until it is used or the choice changes. */
interface Made {
  readonly secret: SecretValue<string>;
  readonly summary: string;
}

/** The password for an operation, its repetition, and how it was made, for the result. */
export interface NewPassword {
  readonly password: string;
  readonly repeat: string;
  /** "made by MHFE: 5 words from the EFF list, about 64.6 bits."; undefined for one's own. */
  readonly made?: string;
}

/** The package edge needed to make one container password; recipes stay in MHFE. */
export interface NewPasswordEngine {
  passwords(): Promise<Pick<MhfePasswords, "make">>;
}

/** Owns one generated password until use, replacement or readiness loss; text views are temporary. */
export class NewPasswordChoice implements Disposable {
  readonly #engine: NewPasswordEngine;
  readonly #jobs: RecoveryJobGate;
  readonly #own: { readonly password: PasswordField; readonly repeat: PasswordField };
  readonly #kindSelect: HTMLSelectElement;
  readonly #generate: HTMLButtonElement;
  readonly #confirmLabel: HTMLLabelElement;
  readonly #confirmTitle: string;
  readonly #copyHelp: HTMLElement;
  readonly #summary: HTMLElement;
  readonly #checkWordNote: HTMLElement;
  readonly #once: HTMLElement;
  readonly #status: HTMLElement;
  readonly #madeHere: () => boolean;
  #made: Made | undefined;
  /** Counts the passwords asked for, so that a late one for an older choice is dropped. */
  #revision = 0;
  /** What `madeHere` said when it was last applied; reconsider() acts when it changes. */
  #wasMadeHere = true;

  /**
   * `prefix` names the fields, as in `#mhfe-{prefix}-password-kind`; `own` are the password field
   * and its repetition, and `status` is the tab's line. `madeHere` says whether the page may make a
   * password now: where its operation cannot run, such as Encode at a memory level the browser
   * cannot run, a made kind is only a setting of the mhfe command, Generate is off, and a password
   * made before is dropped. Without it a password can always be made.
   */
  constructor(
    engine: NewPasswordEngine,
    prefix: string,
    own: { readonly password: PasswordField; readonly repeat: PasswordField },
    status: HTMLElement,
    jobs: RecoveryJobGate,
    madeHere: () => boolean = () => true,
  ) {
    this.#engine = engine;
    this.#jobs = jobs;
    this.#madeHere = madeHere;
    this.#own = own;
    this.#status = status;
    const id = `mhfe-${prefix}`;
    this.#kindSelect = required<HTMLSelectElement>(`#${id}-password-kind`);
    this.#generate = required<HTMLButtonElement>(`#${id}-generate`);
    this.#confirmLabel = required<HTMLLabelElement>(`label[for="${id}-password-confirm"]`);
    this.#confirmTitle = this.#confirmLabel.textContent ?? "";
    this.#copyHelp = required<HTMLElement>(`#${id}-copy-help`);
    this.#summary = required<HTMLElement>(`#${id}-made-summary`);
    this.#checkWordNote = required<HTMLElement>(`#${id}-made-check-word-note`);
    this.#once = required<HTMLElement>(`#${id}-made-once`);
    document.querySelector("#clear-all")?.addEventListener("click", () => this.wipe());
    window.addEventListener("pagehide", () => this.wipe());
    this.#kindSelect.addEventListener("change", () => this.#choose());
    this.#generate.addEventListener("click", () => void this.#make());
    // A made password is typed back from the written copy, never carried over: it does not leave
    // its field, and the field for the copy takes no paste or drop.
    this.#refuseWhileMade(own.password.input, ["copy", "cut", "dragstart"]);
    this.#refuseWhileMade(own.repeat.input, ["paste", "drop"]);
    jobs.onChange((change) => {
      if (change === "ready" && !jobs.ready) this.wipe();
    });
    this.#render();
  }

  /** The kind chosen; "own" until another is chosen. */
  get kind(): "own" | MadeKind {
    const kind = this.#kindSelect.value;
    if (kind === "own" || kind === "words" || kind === "checkWord" || kind === "characters")
      return kind;
    throw ERRORS.create("kind", []);
  }

  /**
   * The password and its repetition for the operation: one's own as typed twice, or the password
   * made by Generate once its copy, typed back into the second field, matches it exactly. A made
   * kind without a password or without an exact copy throws; a wrong copy is emptied.
   */
  passwords(): NewPassword {
    this.#jobs.assertReady();
    if (this.kind === "own")
      return { password: this.#own.password.value, repeat: this.#own.repeat.value };
    const made = this.#made;
    if (made === undefined) throw ERRORS.create("generate", []);
    const copy = this.#own.repeat.value;
    if (copy === "") throw ERRORS.create("copy", []);
    const password = made.secret.value;
    if (copy !== password) {
      this.#own.repeat.clear();
      throw ERRORS.create("differs", []);
    }
    return { password, repeat: password, made: made.summary };
  }

  /** The fields that hold the password, emptied once the work has started. */
  inputs(): HTMLInputElement[] {
    return [this.#own.password.input, this.#own.repeat.input];
  }

  /**
   * Applies a change of `madeHere`. Once the page may make no password, a password made is
   * dropped with its field, one still being made is dropped and wiped when it arrives, and
   * Generate is off until the page may again. Nothing happens while the answer stays.
   */
  reconsider(): void {
    const madeHere = this.#madeHere();
    if (madeHere === this.#wasMadeHere) return;
    this.#wasMadeHere = madeHere;
    if (!madeHere) this.#drop();
    this.#render();
  }

  /** Forgets a password made, once it was used: the next one is made anew from "own". */
  forget(): void {
    this.#kindSelect.value = "own";
    this.#drop();
    this.#render();
  }

  /** Retires generated bytes and pending permission; JavaScript strings cannot be erased. */
  wipe(): void {
    this.forget();
    this.#own.password.clear();
    this.#own.repeat.clear();
  }
  /** Ends the generated-password lifetime. */
  [Symbol.dispose](): void {
    this.wipe();
  }

  /** A new kind drops a password made and both fields: neither belongs to the new kind. */
  #choose(): void {
    this.#drop();
    this.#own.password.clear();
    this.#own.repeat.clear();
    try {
      this.#render();
    } catch (cause) {
      this.#refuse(cause);
    }
  }

  /** Drops a password made, its field and its notes, and any make still running. */
  #drop(): void {
    this.#revision += 1;
    const made = this.#made;
    this.#made = undefined;
    made?.secret.wipe();
    if (made !== undefined) {
      this.#own.password.clear();
      this.#own.repeat.clear();
    }
    this.#showMade(undefined);
  }

  /** Generate: a new password of the kind chosen replaces the one before, concealed until Show. */
  async #make(): Promise<void> {
    this.#drop();
    this.#own.password.clear();
    this.#own.repeat.clear();
    const revision = this.#revision;
    const ready = this.#jobs.captureReadiness();
    try {
      const kind = this.kind;
      if (kind === "own" || !ready() || !this.#madeHere()) return;
      const passwords = await this.#engine.passwords();
      if (revision !== this.#revision || !ready()) return;
      const made = await passwords.make({ kind });
      // Every returned password is owned immediately, even a result whose permission expired.
      const secret = SecretValue.text(made.password);
      made.password = "";
      if (revision !== this.#revision || !ready() || !this.#generate.isConnected) {
        secret.wipe();
        return;
      }
      this.#made = {
        secret,
        summary: `made by MHFE: ${this.#description(kind, secret.value)}, about ${made.bits.toFixed(1)} bits.`,
      };
      this.#own.password.conceal();
      this.#own.password.input.value = secret.value;
      this.#showMade(made.checkWord);
    } catch (cause) {
      if (revision === this.#revision) this.#refuse(cause);
    }
  }

  /** Cancels `types` on `input` while a made kind is chosen; one's own password is left alone. */
  #refuseWhileMade(input: HTMLInputElement, types: readonly string[]): void {
    for (const type of types)
      input.addEventListener(type, (event) => {
        if (this.#kindSelect.value !== "own") event.preventDefault();
      });
  }

  #refuse(cause: unknown): void {
    this.#status.classList.add("warning");
    this.#status.textContent = describe(cause, "MHFE could not make a password.");
  }

  #description(kind: MadeKind, password: string): string {
    if (kind === "characters") return `${password.length} random characters`;
    const words = password.trim().split(/\s+/u).length;
    return kind === "checkWord"
      ? `${words - 1} words from the EFF list and a check word`
      : `${words} words from the EFF list`;
  }

  /** The notes in the field's "?" on the password made; `checkWord` undefined while there is none. */
  #showMade(checkWord: boolean | undefined): void {
    const made = this.#made;
    this.#summary.textContent =
      made === undefined ? "" : made.summary.replace(/^made by MHFE: /u, "Generated: ");
    this.#summary.hidden = made === undefined;
    this.#checkWordNote.hidden = checkWord !== true;
    this.#once.hidden = made === undefined;
  }

  /**
   * One's own: both fields, typed. A made kind: the first field read-only with Generate, off where
   * no password may be made, and the second for the copy typed back, with its "?". `madeHere` is
   * asked only for a made kind, never while the tab is still being built.
   */
  #render(): void {
    const own = this.kind === "own";
    this.#own.password.input.readOnly = !own;
    this.#confirmLabel.textContent = own ? this.#confirmTitle : "Type the generated password back";
    this.#copyHelp.hidden = own;
    this.#generate.hidden = own;
    this.#generate.disabled = !own && !this.#madeHere();
  }
}
