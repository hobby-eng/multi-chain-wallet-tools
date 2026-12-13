import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";

/**
 * One Show/Hide button for concealed native inputs: one field, or a new password and its
 * repetition, which it shows and conceals together. It follows the page's automatic concealment
 * (RecoverySecretLifecycle). `label` names what it shows for screen readers, such as "both
 * password fields".
 */
export class PasswordDisclosure {
  readonly #inputs: readonly HTMLInputElement[];
  readonly #toggle: HTMLButtonElement;
  readonly #label: string;

  constructor(inputs: readonly HTMLInputElement[], toggle: HTMLButtonElement, label: string) {
    this.#inputs = inputs;
    this.#toggle = toggle;
    this.#label = label;
    // Shows while every field is concealed, and otherwise conceals them all.
    toggle.addEventListener("click", () =>
      this.setVisible(inputs.every((input) => input.type === "password")),
    );
    RecoverySecretLifecycle.register(toggle, () => this.setVisible(false));
    this.setVisible(false);
  }

  /** Explicit host disclosure and automatic concealment use exactly the same presentation. */
  setVisible(revealed: boolean): void {
    for (const input of this.#inputs) input.type = revealed ? "text" : "password";
    this.#toggle.textContent = revealed ? "Hide" : "Show";
    this.#toggle.setAttribute("aria-pressed", String(revealed));
    this.#toggle.setAttribute("aria-label", `${revealed ? "Hide" : "Show"} ${this.#label}`);
  }
}

/**
 * Concealed native input and its disclosure button, its own or one it shares with the other field
 * of a pair (PasswordDisclosure), including automatic concealment.
 */
export class PasswordControl {
  readonly input: HTMLInputElement;
  readonly #disclosure: PasswordDisclosure;

  /** `input` with its own Show button `toggle`, which `label` names for screen readers. */
  constructor(input: HTMLInputElement, toggle: HTMLButtonElement, label: string);
  /** `input` with the `shared` Show button of a pair. */
  constructor(input: HTMLInputElement, shared: PasswordDisclosure);
  constructor(
    input: HTMLInputElement,
    disclosure: HTMLButtonElement | PasswordDisclosure,
    label = "",
  ) {
    this.input = input;
    this.#disclosure =
      disclosure instanceof PasswordDisclosure
        ? disclosure
        : new PasswordDisclosure([input], disclosure, label);
  }
  /** A transient native string view; the control retains no extra string copy. */
  get value(): string {
    return this.input.value;
  }
  /** Explicit host disclosure and automatic concealment use exactly the same presentation. */
  setVisible(revealed: boolean): void {
    this.#disclosure.setVisible(revealed);
  }
  /** Drops the native field's reference; JavaScript cannot erase prior string views. */
  clear(): void {
    this.input.value = "";
  }
}
