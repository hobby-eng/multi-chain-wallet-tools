// A new container password where one is set (Encrypt, the new password of Change password), as
// `mhfe` offers it (mhfe src/bin/mhfe/made_password.rs): the person's own, typed twice, or one made
// when the person presses Generate: five dice words or five words and a check word, which
// MhfePasswords.make() makes, or random characters of the length and kinds chosen, which the page
// makes itself (CharacterPasswordRecipe), since MHFE's own have one fixed alphabet. A password made
// goes into the password field itself, read-only and concealed until Show; the second field then
// asks for it typed back from the person's written copy, as mhfe does, and only an exact copy is
// used. The "?" of the field says what was made and that it is not stored. The result names how it
// was made, never the words.
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import type { MhfePasswords } from "@ckd/recovery-mhfe-wasm/passwords/passwords.js";
import type { RecoveryJobGate } from "./recovery-job-gate.js";
import { SecretValue } from "@ckd/core/secret-value.js";
import { ErrorCatalog } from "@ckd/core/error-catalog.js";
import { CharacterPasswordOptions, recipeSummary } from "./recovery-mhfe-character-options.js";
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
  /** Who made it: "MHFE", or "this page" for random characters. */
  readonly maker: string;
  /** What was made, such as "5 words from the EFF list, about 64.6 bits". */
  readonly description: string;
  readonly checkWord: boolean;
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
  readonly #characters: CharacterPasswordOptions;
  readonly #madeHere: () => boolean;
  #made: Made | undefined;
  /** Counts the passwords asked for, so that a late one for an older choice is dropped. */
  #revision = 0;
  /** What `madeHere` said when it was last applied; reconsider() acts when it changes. */
  #wasMadeHere = true;

  /**
   * `prefix` names the fields, as in `#mhfe-{prefix}-password-kind`; `own` are the password field
   * and its repetition, and `status` is the tab's line. `madeHere` says whether the page may make a
   * password now: where its operation cannot run, such as Encrypt at a memory level the browser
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
    // Another length or kind of character drops a password made: it no longer fits the choice.
    this.#characters = new CharacterPasswordOptions(`${id}-chars`, () => this.#drop());
    WipeRegistry.of(document).register(this.#kindSelect, () => this.wipe());
    window.addEventListener("pagehide", () => this.wipe());
    this.#kindSelect.addEventListener("change", () => this.#choose());
    this.#generate.addEventListener("click", () => void this.#make());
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
    return { password, repeat: password, made: `made by ${made.maker}: ${made.description}.` };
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

  /**
   * Retires generated bytes and pending permission, and sets the characters back as the page
   * starts; JavaScript strings cannot be erased.
   */
  wipe(): void {
    this.forget();
    this.#own.password.clear();
    this.#own.repeat.clear();
    this.#characters.reset();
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

  /**
   * Generate: a new password of the kind chosen replaces the one before, concealed until Show, and
   * shown at once while Show is on.
   */
  async #make(): Promise<void> {
    this.#drop();
    this.#own.password.clear();
    this.#own.repeat.clear();
    const revision = this.#revision;
    const ready = this.#jobs.captureReadiness();
    try {
      const kind = this.kind;
      if (kind === "own" || !ready() || !this.#madeHere()) return;
      const made =
        kind === "characters" ? this.#characterPassword() : await this.#byMhfe(kind, ready);
      if (revision !== this.#revision || !ready() || !this.#generate.isConnected) {
        made?.secret.wipe();
        return;
      }
      if (made === undefined) return;
      this.#made = made;
      // Concealed from the start, it stays as it is: one shown with Show shows the new one too.
      this.#own.password.input.value = made.secret.value;
      this.#showMade(made);
    } catch (cause) {
      if (revision === this.#revision) this.#refuse(cause);
    }
  }

  /** Random characters of the length and kinds chosen, made by the page itself. */
  #characterPassword(): Made {
    const recipe = this.#characters.recipe();
    return {
      secret: recipe.make(),
      maker: "this page",
      description: recipeSummary(recipe),
      checkWord: false,
    };
  }

  /**
   * Words, with or without a check word, made by MHFE; undefined when the choice moved on or the
   * page lost its readiness (`ready`) before MHFE was asked.
   */
  async #byMhfe(kind: "words" | "checkWord", ready: () => boolean): Promise<Made | undefined> {
    const revision = this.#revision;
    const passwords = await this.#engine.passwords();
    if (revision !== this.#revision || !ready()) return undefined;
    const made = await passwords.make({ kind });
    // Every returned password is owned immediately, even a result whose permission expired.
    const secret = SecretValue.text(made.password);
    made.password = "";
    return {
      secret,
      maker: "MHFE",
      description: `${this.#words(kind, secret.value)}, about ${made.bits.toFixed(1)} bits`,
      checkWord: made.checkWord,
    };
  }

  #refuse(cause: unknown): void {
    this.#status.classList.add("warning");
    this.#status.textContent = describe(cause, "MHFE could not make a password.");
  }

  #words(kind: "words" | "checkWord", password: string): string {
    const words = password.trim().split(/\s+/u).length;
    return kind === "checkWord"
      ? `${words - 1} words from the EFF list and a check word`
      : `${words} words from the EFF list`;
  }

  /** The notes in the field's "?" on the password made, or none. */
  #showMade(made: Made | undefined): void {
    this.#summary.textContent = made === undefined ? "" : `Generated: ${made.description}.`;
    this.#summary.hidden = made === undefined;
    this.#checkWordNote.hidden = made?.checkWord !== true;
    this.#once.hidden = made === undefined;
  }

  /**
   * One's own: both fields, typed. A made kind: the first field read-only with Generate, off where
   * no password may be made, and the second for the copy typed back, with its "?". Random
   * characters show their length and kinds where the page makes them. `madeHere` is asked only
   * for a made kind, never while the tab is still being built.
   */
  #render(): void {
    const kind = this.kind;
    const own = kind === "own";
    const madeHere = !own && this.#madeHere();
    this.#own.password.input.readOnly = !own;
    this.#confirmLabel.textContent = own ? this.#confirmTitle : "Type the generated password back";
    this.#copyHelp.hidden = own;
    this.#generate.hidden = own;
    this.#generate.disabled = !own && !madeHere;
    this.#characters.hidden = kind !== "characters" || !madeHere;
  }
}
