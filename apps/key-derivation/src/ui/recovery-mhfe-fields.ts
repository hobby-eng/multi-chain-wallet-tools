import { BIP39_WORD_COUNTS } from "@ckd/core/bip39-word-counts.js";
import { SecretToggle } from "@ckd/ui/secret-toggle.js";
import { ErrorCatalog } from "@ckd/core/error-catalog.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { PasswordControl, PasswordDisclosure } from "./password-control.js";
import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";
import { RenderedSecrets } from "./secrets.js";
// Input fields that the MHFE operation tabs share: the PIM with its checkbox, a password with its
// Show button, the check word review of a password, its strength warning, a container field, the
// password and PIM of a container to recover, the length of its original seed phrase and the
// repair word choice. Each owns its elements; the rules come from the package's classes.
import type {
  MhfeContainerFacts,
  MhfeParameters,
  WordCount,
} from "@ckd/recovery-mhfe-wasm/core/client.js";
import {
  MhfeRepairChoices,
  type MhfeRepairWordCount,
} from "@ckd/recovery-backup/mhfe-repair-choices.js";
import type { MhfePasswordReview } from "@ckd/recovery-mhfe-wasm/passwords/passwords.js";
import type { MhfePasswordRepair } from "@ckd/recovery-mhfe-wasm/runtime/runtime.js";
import type { MhfeEngine } from "./recovery-mhfe-engine.js";
import type { MhfeRun } from "./recovery-mhfe-run.js";
import type { MhfeWaiting } from "./recovery-mhfe-task.js";
import {
  reviewAnswers,
  reviewExplanation,
  reviewNeedsChoice,
  reviewOutcome,
  type ReviewAnswer,
} from "./recovery-mhfe-status.js";
import { installSecretToggle, required } from "./recovery-workspace-shared.js";
import { IntegerInput } from "@ckd/core/validation.js";

/** The status line of a review dropped because the password changed while it ran. */
const REVIEW_DROPPED = "The password changed while it was reviewed. Press the button again.";
/** The error of an answer used after the password changed, between the review and the long work. */
const REVIEW_OUTDATED = "The password changed after it was reviewed. Press the button again.";

/**
 * The page's one refusal of a PIM, before any work: another value that is no whole number, or a
 * PIM outside the package's range. `whose` names the field where a tab has several, such as
 * "Password 2: ", and is empty otherwise.
 */
const PIM_ERRORS = new ErrorCatalog("wallet.mhfe-pim", {
  "not-typed": (whose: string) =>
    `${whose}Type the PIM as a whole number, or choose one from the list.`,
  range: (whose: string, most: number) =>
    `${whose}Type a PIM from 0 to ${most}, or choose one from the list.`,
});

/**
 * A PIM chosen from a list, `#mhfe-{prefix}-pim-choice`, of 0, the default, and common values, each
 * with the time it multiplies; "Another…" shows the field `#mhfe-{prefix}-pim` for any other value.
 */
export class PimField {
  /** The values offered besides another; the package's highest PIM is the limit (settled()). */
  static readonly #OFFERED = [0, 1, 2, 3, 5, 10, 20, 50, 100, 200, 500] as const;
  static readonly #OTHER = "other";
  readonly #choice: HTMLSelectElement;
  readonly #input: HTMLInputElement;

  /** `prefix` names the fields, as in `#mhfe-{prefix}-pim`. */
  constructor(prefix: string) {
    this.#choice = required<HTMLSelectElement>(`#mhfe-${prefix}-pim-choice`);
    this.#input = required<HTMLInputElement>(`#mhfe-${prefix}-pim`);
    this.#choice.replaceChildren(
      ...PimField.#OFFERED.map((pim) =>
        option(String(pim), pim === 0 ? "0 · default" : `${pim} · ${pim + 1}× the time`),
      ),
      option(PimField.#OTHER, "Another…"),
    );
    this.#choice.value = "0";
    const synchronize = (): void => {
      this.#input.hidden = this.#choice.value !== PimField.#OTHER;
    };
    this.#choice.addEventListener("change", synchronize);
    synchronize();
  }

  /**
   * The PIM chosen, and for another one as typed: NaN while that field is empty or holds no
   * number. For what the page shows; work takes settled().
   */
  value(): number {
    if (this.#choice.value !== PimField.#OTHER) return Number(this.#choice.value);
    if (this.#input.validity.badInput) return Number.NaN;
    return IntegerInput.wholeNumber(this.#input.value);
  }

  /**
   * The PIM to work with. Refuses, before any work, another value that is no whole number
   * (wallet.mhfe-pim.not-typed) or a PIM above `maxPim`, the package's highest
   * (wallet.mhfe-pim.range), naming the field with `whose`, such as "Password 2: ".
   */
  settled(maxPim: number, whose = ""): number {
    const pim = this.value();
    if (!Number.isSafeInteger(pim)) throw PIM_ERRORS.create("not-typed", [whose]);
    if (pim < 0 || pim > maxPim) throw PIM_ERRORS.create("range", [whose, maxPim]);
    return pim;
  }

  /** Whether `error` is one of settled()'s refusals, whose message a page shows as it is. */
  static refused(error: unknown): error is Error {
    return PIM_ERRORS.matches(error, ["not-typed", "range"]);
  }

  /** Takes the choice of `other`, as a new password's PIM starts as the first one's. */
  copy(other: PimField): void {
    this.#choice.value = other.#choice.value;
    this.#input.value = other.#input.value;
    this.#choice.dispatchEvent(new Event("change"));
  }

  set disabled(disabled: boolean) {
    this.#choice.disabled = disabled;
    this.#input.disabled = disabled;
  }
}

/**
 * Encrypt's container length, `#mhfe-container-length`: "same" or "24". A 24-word phrase has only a
 * 24-word container, so for one the list shows 24 words, locked, and the person's choice comes
 * back for a shorter phrase. `words` counts the phrase to encrypt.
 */
export class ContainerLengthChoice {
  static readonly #FULL = String(Math.max(...BIP39_WORD_COUNTS));
  readonly #select: HTMLSelectElement;
  readonly #words: () => number;
  #chosen: string;

  constructor(select: HTMLSelectElement, words: () => number) {
    this.#select = select;
    this.#words = words;
    this.#chosen = select.value;
    select.addEventListener("change", () => {
      if (!select.disabled) this.#chosen = select.value;
    });
  }

  /** Shows what the phrase now allows: 24 words, locked, for a 24-word phrase. */
  adapt(): void {
    const full = this.#isFull();
    this.#select.value = full ? ContainerLengthChoice.#FULL : this.#chosen;
    this.#select.disabled = full;
  }

  /** Whether the container is as long as the phrase: never for a 24-word phrase. */
  get sameLength(): boolean {
    return !this.#isFull() && this.#select.value === "same";
  }

  #isFull(): boolean {
    return String(this.#words()) === ContainerLengthChoice.#FULL;
  }
}

/** An option of a select, built without HTML parsing; shared by the MHFE tabs' lists. */
export function option(value: string, text: string): HTMLOptionElement {
  const element = document.createElement("option");
  element.value = value;
  element.textContent = text;
  return element;
}

/**
 * A password or passphrase input with a Show/Hide button, `#toggle-{id}`, of its own or, for a new
 * password and its repetition (pair()), shared with the other field.
 */
export class PasswordField {
  readonly #control: PasswordControl;

  /** The input `#{id}` with its own Show button, which `label` names for screen readers. */
  constructor(id: string, label: string);
  /** A field of a pair, whose control shares its Show button (pair()). */
  constructor(control: PasswordControl);
  constructor(field: string | PasswordControl, label = "") {
    this.#control =
      typeof field === "string"
        ? new PasswordControl(
            required<HTMLInputElement>(`#${field}`),
            required<HTMLButtonElement>(`#toggle-${field}`),
            label,
          )
        : field;
  }

  /**
   * A new password `#{id}` and its repetition `#{id}-confirm`, with one Show button for both,
   * `#toggle-{id}s`, at the end of their heading row; `label` names both fields for screen
   * readers, such as "both password fields".
   */
  static pair(id: string, label: string): { password: PasswordField; repeat: PasswordField } {
    const password = required<HTMLInputElement>(`#${id}`);
    const repeat = required<HTMLInputElement>(`#${id}-confirm`);
    const shared = new PasswordDisclosure(
      [password, repeat],
      required<HTMLButtonElement>(`#toggle-${id}s`),
      label,
    );
    return {
      password: new PasswordField(new PasswordControl(password, shared)),
      repeat: new PasswordField(new PasswordControl(repeat, shared)),
    };
  }

  /** Native input used by operation progress to drop the typed password. */
  get input(): HTMLInputElement {
    return this.#control.input;
  }
  /** Transient typed text; not a retained password copy. */
  get value(): string {
    return this.#control.value;
  }
  /** Drops the native field's reference. */
  clear(): void {
    this.#control.clear();
  }
  /** Shows the text as dots again, as after a Hide; a pair's other field too. */
  conceal(): void {
    this.#control.setVisible(false);
  }
}

/** The choice of a review, or why the operation must wait. */
export type ReviewResult = ReviewChoice | MhfeWaiting;

/** The repair chosen for the password in the fields, and the line that says what it did. */
export interface ReviewChoice {
  readonly repair: MhfePasswordRepair;
  readonly outcome: string;
}

/** What a review did, as the end of a status line: " Password: …", or nothing. */
export function reviewSaid(choice: ReviewChoice): string {
  return choice.outcome === "" ? "" : ` ${choice.outcome}`;
}

/**
 * The check word review of one password (MHFE-PASSWORD-CHECK-1), asked before any long work. A
 * password whose review needs no answer goes on at once. Otherwise the answers are shown, in the
 * package's order, and the user presses the action button again; typing in a password field drops
 * the answers, so that a choice never applies to another text. Typing, or a reset, also drops a
 * review that is still running: its answers would belong to a text no longer in the fields.
 */
export class PasswordReview {
  readonly #engine: MhfeEngine;
  readonly #box: HTMLFieldSetElement;
  readonly #explanation: HTMLElement;
  readonly #answers: HTMLElement;
  readonly #toggle: HTMLButtonElement;
  readonly #fields: readonly PasswordField[];
  readonly #name: string;
  #pending: { text: string; review: MhfePasswordReview; answers: ReviewAnswer[] } | undefined;
  /** Counts resets; a review that sees it move was for a text no longer in the fields. */
  #revision = 0;
  /** The answers given since the last reset; a reset starts a new set, so older ones do not hold. */
  #given = new WeakSet<ReviewChoice>();

  /** `id` is the fieldset's id; `fields` are the entries whose change voids the review. */
  constructor(engine: MhfeEngine, id: string, fields: readonly PasswordField[]) {
    this.#engine = engine;
    this.#box = required<HTMLFieldSetElement>(`#${id}`);
    this.#explanation = required<HTMLElement>(`#${id} .mhfe-review-explanation`);
    this.#answers = required<HTMLElement>(`#${id} .mhfe-review-answers`);
    this.#fields = fields;
    this.#name = `${id}-answer`;
    this.#toggle = required<HTMLButtonElement>(`#toggle-${id}`);
    this.#toggle.addEventListener("click", () =>
      this.#reveal(this.#answers.classList.contains("concealed")),
    );
    RecoverySecretLifecycle.register(this.#toggle, () => this.#reveal(false));
    for (const field of fields) field.input.addEventListener("input", () => this.reset());
    this.reset();
  }

  /** The answers show words of the password, so they stay concealed until the user shows them. */
  #reveal(revealed: boolean): void {
    RenderedSecrets.present(this.#answers, revealed);
    SecretToggle.present(this.#toggle, revealed, { subject: "words" });
  }

  /**
   * The repair to pass on, or what the user must do first. `repeat` is a new password's second
   * entry; `run` is the operation's, whose Cancel also stops the review.
   */
  async choose(run: MhfeRun, password: string, repeat?: string): Promise<ReviewResult> {
    const pending = this.#pending;
    if (pending !== undefined && pending.text === password) return this.#chosen(pending);
    // A new review voids the answers of an earlier one, and one still running is dropped.
    this.reset();
    const revision = this.#revision;
    const passwords = await run.step(() => this.#engine.passwords());
    const review = await run.step(() =>
      passwords.review(repeat === undefined ? { password } : { password, passwordRepeat: repeat }),
    );
    if (revision !== this.#revision) return { wait: REVIEW_DROPPED };
    if (!reviewNeedsChoice(review))
      return this.#give({ repair: "asTyped", outcome: reviewOutcome(review, "asTyped") });
    this.#show(password, review);
    return { wait: "Choose how to use the password, then press the button again." };
  }

  /**
   * Throws unless the fields still hold the password that `choice` was given for. A tab calls it
   * right before the long work when an await lies between the review and that work, since typing
   * meanwhile would pair the choice with a text that was never reviewed.
   */
  assertCurrent(choice: ReviewChoice): void {
    if (!this.#given.has(choice)) throw new Error(REVIEW_OUTDATED);
  }

  reset(): void {
    this.#revision += 1;
    this.#given = new WeakSet();
    this.#pending = undefined;
    this.#box.hidden = true;
    RenderedSecrets.replace(this.#answers);
    this.#reveal(false);
    this.#explanation.textContent = "";
  }

  #chosen(pending: { review: MhfePasswordReview; answers: ReviewAnswer[] }): ReviewResult {
    const selected = this.#answers.querySelector<HTMLInputElement>(
      `input[name="${this.#name}"]:checked`,
    );
    const answer = pending.answers[Number(selected?.value)];
    if (answer === undefined) return { wait: "Choose how to use the password." };
    if (answer.repair === "typeAgain") {
      for (const field of this.#fields) field.clear();
      this.reset();
      this.#fields[0]?.input.focus();
      return { wait: "Type the password again." };
    }
    this.reset();
    return this.#give({
      repair: answer.repair,
      outcome: reviewOutcome(pending.review, answer.repair),
    });
  }

  /** Hands out a choice for the text in the fields now; the next reset withdraws it. */
  #give(choice: ReviewChoice): ReviewChoice {
    this.#given.add(choice);
    return choice;
  }

  #show(text: string, review: MhfePasswordReview): void {
    const answers = reviewAnswers(review);
    this.#explanation.textContent = reviewExplanation(review);
    this.#answers.replaceChildren(
      ...answers.map((answer, index) => {
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = this.#name;
        radio.value = String(index);
        // The first answer is preselected, as the command-line tool's list cursor is.
        radio.checked = index === 0;
        const label = document.createElement("label");
        label.className = "checkbox-row";
        // The answers name words of the password: on the page only while shown (AUD-035-SEC001).
        // The radio keeps a name of its own while they are hidden from assistive technology.
        const name = document.createElement("span");
        name.className = "visually-hidden";
        name.textContent = `Answer ${String(index + 1)} of ${String(answers.length)}`;
        const words = document.createElement("span");
        new RenderedSecrets(words, answer.label, false);
        const note = document.createElement("span");
        note.className = "answer-note";
        new RenderedSecrets(note, answer.note, false);
        label.append(radio, name, " ", words, " ", note);
        return label;
      }),
    );
    this.#pending = { text, review, answers };
    this.#box.hidden = false;
  }
}

/**
 * The warning that `subject` is weak, by the package's rough estimate of its bits, followed by
 * `advice`: one sentence for a new password and for a passphrase that a wallet check depends on.
 */
export function strengthWarning(subject: string, advice: string): (bits: number) => string {
  return (bits) =>
    `${subject} is weak: about ${Math.round(bits)} bits, by a rough estimate. ${advice}`;
}

/**
 * A warning under a new password, or under a passphrase that a wallet check depends on, shown only
 * when the package calls it weak. It never blocks the operation, as in the command-line tool.
 */
export class StrengthNote {
  /** Pause after the last key before the estimate runs. */
  static readonly #DELAY_MS = 400;
  readonly #engine: MhfeEngine;
  readonly #input: HTMLInputElement;
  readonly #note: HTMLElement;
  readonly #weakText: (bits: number) => string;
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** Answers to older text are dropped. */
  #request = 0;
  #enabled = true;

  /** `note` shows the warning, which `weakText` words from the estimated bits. */
  constructor(
    engine: MhfeEngine,
    input: HTMLInputElement,
    note: HTMLElement,
    weakText: (bits: number) => string,
  ) {
    this.#engine = engine;
    this.#input = input;
    this.#note = note;
    this.#weakText = weakText;
    input.addEventListener("input", () => this.#schedule());
    this.#note.hidden = true;
  }

  /** Turns the warning on or off, for a passphrase that matters only with the wallet check. */
  set enabled(enabled: boolean) {
    if (enabled === this.#enabled) return;
    this.#enabled = enabled;
    this.#schedule();
  }

  #schedule(): void {
    clearTimeout(this.#timer);
    this.#request += 1;
    if (!this.#enabled || this.#input.value === "") {
      this.#note.hidden = true;
      return;
    }
    this.#timer = setTimeout(() => void this.#estimate(this.#request), StrengthNote.#DELAY_MS);
  }

  async #estimate(request: number): Promise<void> {
    try {
      const passwords = await this.#engine.passwords();
      const { bits, weak } = await passwords.strength({ password: this.#input.value });
      if (request !== this.#request) return;
      this.#note.textContent = weak ? this.#weakText(bits) : "";
      this.#note.hidden = !weak;
    } catch {
      // A text the package refuses is reported when the operation starts; the warning stays away.
      if (request === this.#request) this.#note.hidden = true;
    }
  }
}

/**
 * A concealed container field with its Show button. It reads no QR image, as the MHFE panel shows
 * no container as a plain-text QR code: a container is typed from its written copy.
 */
export class ContainerField {
  readonly textarea: HTMLTextAreaElement;

  /** `id` is the textarea's id. */
  constructor(id: string) {
    this.textarea = required<HTMLTextAreaElement>(`#${id}`);
    installSecretToggle(`#toggle-${id}`, `#${id}`, { subject: "container", short: true });
  }

  get value(): string {
    return this.textarea.value;
  }
}

/**
 * The answer chosen in `select`, a list whose first option, value "", stands for none chosen yet
 * (the MHFE tabs preselect no answer of their questions); undefined while that one is chosen.
 */
export function chosenAnswer(select: HTMLSelectElement): string | undefined {
  return select.value === "" ? undefined : select.value;
}

/**
 * Shows or hides the answer `option`, a selector of one of the options of `select`; a hidden
 * answer is no longer chosen. True when that took a choice away.
 */
export function offerAnswer(select: HTMLSelectElement, option: string, offered: boolean): boolean {
  const answer = document.querySelector<HTMLOptionElement>(option);
  if (answer === null) return false;
  answer.hidden = !offered;
  answer.disabled = !offered;
  if (offered || select.value !== answer.value) return false;
  select.value = "";
  return true;
}

/** The password and settings with which a container's phrase is recovered. */
export interface RecoverySettings {
  readonly password: string;
  readonly passwordRepair: MhfePasswordRepair;
  readonly pim: number;
}

/** Settings admitted by the password review and the answer that remains current for them. */
export interface ReviewedRecoverySettings {
  readonly settings: RecoverySettings;
  readonly outcome: string;
  readonly choice: ReviewChoice;
}

/**
 * The password of a container to recover, with its check word review and its PIM: the fields of
 * Decrypt, Check and the old container of Change password, named `#mhfe-{prefix}-password`,
 * `#mhfe-{prefix}-password-review` and the PIM of `prefix`.
 */
export class ContainerPassword {
  readonly password: PasswordField;
  readonly pim: PimField;
  readonly review: PasswordReview;
  readonly #engine: MhfeEngine;

  constructor(engine: MhfeEngine, prefix: string, label: string) {
    this.#engine = engine;
    this.password = new PasswordField(`mhfe-${prefix}-password`, label);
    this.pim = new PimField(prefix);
    this.review = new PasswordReview(engine, `mhfe-${prefix}-password-review`, [this.password]);
  }

  /** The PIM, settled against the package's range before any work (PimField.settled). */
  async settledPim(run: MhfeRun, whose = ""): Promise<number> {
    const { maxPim } = await run.step(() => this.#engine.coreParameters());
    return this.pim.settled(maxPim, whose);
  }

  /**
   * The password as reviewed and the PIM, with the line that says what the review did;
   * a waiting outcome while the review needs an answer. The PIM is settled first, named by
   * `whose`, so that no review or work runs for a field that holds no usable PIM.
   */
  async reviewed(run: MhfeRun, whose = ""): Promise<ReviewedRecoverySettings | MhfeWaiting> {
    const pim = await this.settledPim(run, whose);
    const choice = await this.review.choose(run, this.password.value);
    if ("wait" in choice) return choice;
    const settings = {
      password: this.password.value,
      passwordRepair: choice.repair,
      pim,
    };
    return { settings, outcome: reviewSaid(choice), choice };
  }

  /** The password as reviewed and the PIM, for a search with the owner's wallet. */
  async settings(run: MhfeRun): Promise<RecoverySettings | MhfeWaiting> {
    const outcome = await this.reviewed(run);
    return "wait" in outcome ? outcome : outcome.settings;
  }
}

/**
 * "How many words does your original seed phrase have?", as `mhfe` asks it
 * (src/bin/mhfe/phrase_length.rs): the lengths a container's phrase can have, as readContainer()
 * gives them, and "Detect automatically" where the package detects the length
 * (`confirmationFor["0"]`). Until a container is read, the lengths of the package's parameters.
 */
export class PhraseLengthChoice {
  /** The value of the answer that detects the length, the package's `words: 0`. */
  static readonly DETECT = "0";
  readonly #select: HTMLSelectElement;
  readonly #lengths: (lengths: {
    all: readonly number[];
    builtIn: readonly number[];
  }) => readonly number[];
  readonly #misses: string;
  readonly #detectFirst: boolean;
  /** The lengths of the package's parameters, offered until a container is read. */
  #start: (() => void) | undefined;

  /**
   * `lengths` picks the lengths offered: every length, or those with a built-in check;
   * `misses` says what detection may not find, beside its answer ("" says nothing); with
   * `detectFirst`, detection is chosen until the person chooses a length, as `mhfe decrypt` does.
   * The tab's Clear offers the parameters' lengths again, with no length chosen.
   */
  constructor(
    engine: MhfeEngine,
    select: HTMLSelectElement,
    options: { lengths: "all" | "builtIn"; misses?: string; detectFirst?: boolean },
  ) {
    this.#select = select;
    this.#lengths = (offered) => (options.lengths === "all" ? offered.all : offered.builtIn);
    this.#misses = options.misses ?? "";
    this.#detectFirst = options.detectFirst === true;
    engine.whenPassed(() => {
      void engine.coreParameters().then(({ wordCounts, builtInCheckWordCounts }) => {
        const lengths = this.#lengths({ all: wordCounts, builtIn: builtInCheckWordCounts });
        this.#start = () => this.#offer(lengths, true);
        // A container read meanwhile has offered its own lengths already.
        if (this.#select.dataset["read"] === undefined) this.#start();
      });
    });
    WipeRegistry.of(document).register(select, () => {
      delete this.#select.dataset["read"];
      this.reset();
      this.#start?.();
      // What follows the answer, such as Decrypt's several passwords, follows it back.
      this.#select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  /** Offers the lengths a container's phrase can have; a length chosen before stays if it fits. */
  adapt(
    facts: Pick<MhfeContainerFacts, "phraseLengths" | "builtInCheckLengths" | "confirmationFor">,
  ): void {
    this.#select.dataset["read"] = "";
    this.#offer(
      this.#lengths({ all: facts.phraseLengths, builtIn: facts.builtInCheckLengths }),
      facts.confirmationFor[PhraseLengthChoice.DETECT] !== undefined,
    );
  }

  /** Takes the choice away, so that the person chooses a length again. */
  reset(): void {
    this.#select.value = "";
  }

  /** The length chosen, 0 to detect it; throws while none is chosen. */
  value(): 0 | WordCount {
    const chosen = this.chosen();
    if (chosen === undefined)
      throw new Error("Choose how many words your original seed phrase has.");
    return chosen;
  }

  /** The length chosen, 0 to detect it, or undefined while none is chosen. */
  chosen(): 0 | WordCount | undefined {
    const value = this.#select.value;
    return value === "" ? undefined : (Number(value) as 0 | WordCount);
  }

  /** Calls `listener` when another answer is chosen. */
  onChange(listener: () => void): void {
    this.#select.addEventListener("change", listener);
  }

  #offer(lengths: readonly number[], detects: boolean): void {
    const previous = this.#select.value;
    const options = lengths.map((words) => this.#option(String(words), `${words} words`));
    if (detects) options.push(this.#option(PhraseLengthChoice.DETECT, this.#detectLabel()));
    const chooser = this.#option("", "Choose…");
    const detectFirst = this.#detectFirst && detects;
    this.#select.replaceChildren(
      ...(options.length > 1 && !detectFirst ? [chooser] : []),
      ...options,
    );
    if (options.some((option) => option.value === previous && previous !== ""))
      this.#select.value = previous;
    else if (detectFirst) this.#select.value = PhraseLengthChoice.DETECT;
    this.#select.disabled = options.length === 1;
  }

  #detectLabel(): string {
    return this.#misses === "" ? "Detect automatically" : `Detect automatically (${this.#misses})`;
  }

  #option(value: string, text: string): HTMLOptionElement {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = text;
    return option;
  }
}

/**
 * The repair word count chosen in the select `#id`; 0 means none. The package refuses a count it
 * does not make, with its own message.
 */
export function selectedRepairCount(
  id: string,
  parameters: Pick<MhfeParameters, "repairWordCounts">,
  kind: "required",
): MhfeRepairWordCount;
/** Reads an optional repair count using the producer's current choices. */
export function selectedRepairCount(
  id: string,
  parameters: Pick<MhfeParameters, "repairWordCounts">,
  kind?: "optional",
): 0 | MhfeRepairWordCount;
/** Translates a native select value; the library refuses absent, coerced or unsupported choices. */
export function selectedRepairCount(
  id: string,
  parameters: Pick<MhfeParameters, "repairWordCounts">,
  kind: "required" | "optional" = "optional",
): 0 | MhfeRepairWordCount {
  const selected = document.querySelector<HTMLSelectElement>(`#${id}`);
  const choices = new MhfeRepairChoices(parameters);
  return kind === "required"
    ? choices.required(selected?.value)
    : choices.optional(selected?.value);
}
