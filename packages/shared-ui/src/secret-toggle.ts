// Every Show/Hide button of the four tools says and announces its state the same way: its text is
// "Show …" or "Hide …", aria-pressed tells whether the secret is shown, and a short button beside a
// field's label, which says only "Show" or "Hide", gives screen readers the whole action as its
// name. What the button conceals (an input's type, a `concealed` class, copy buttons) stays with
// the host, which knows its fields.

/** What a Show/Hide button reveals, and how much of it the button's own text says. */
export interface SecretToggleWording {
  /**
   * What the button reveals, as the page names it: "recovery phrase", "private keys". A fixed name,
   * never a value: it is written into the button's text and accessible name.
   */
  readonly subject: string;
  /**
   * The button stands beside its field's label, which already names the subject, and says only
   * "Show" or "Hide"; screen readers then hear "Show recovery phrase" from its accessible name.
   */
  readonly short?: boolean;
}

/**
 * One Show/Hide button and whether its secret is shown, concealed until pressed. `apply` shows or
 * conceals the secret itself; it runs before the button changes, so the button never offers "Hide"
 * over a secret still concealed. The constructor already conceals through `apply`, so what `apply`
 * touches must exist when the toggle is made. The host forwards the button's clicks to `toggle()`
 * through its own listeners, so a feature that is disposed or no longer current stops answering
 * them.
 */
export class SecretToggle {
  readonly #button: HTMLElement;
  readonly #wording: SecretToggleWording;
  readonly #apply: (revealed: boolean) => void;
  #revealed = false;

  constructor(
    button: HTMLElement,
    wording: SecretToggleWording,
    apply: (revealed: boolean) => void,
  ) {
    this.#button = button;
    this.#wording = wording;
    this.#apply = apply;
    this.set(false);
  }

  /**
   * Writes the state `revealed` onto a Show/Hide `button` whose secret a host tracks itself: its
   * text, aria-pressed, and the accessible name of a short button.
   */
  static present(button: HTMLElement, revealed: boolean, wording: SecretToggleWording): void {
    const action = `${revealed ? "Hide" : "Show"} ${wording.subject}`;
    button.textContent = wording.short === true ? (revealed ? "Hide" : "Show") : action;
    button.setAttribute("aria-pressed", String(revealed));
    // A long button's text is its whole name; a name left from a short wording would contradict it.
    if (wording.short === true) button.setAttribute("aria-label", action);
    else button.removeAttribute("aria-label");
  }

  /** Whether the secret is shown. */
  get revealed(): boolean {
    return this.#revealed;
  }

  /** Shows the secret when `revealed`, and conceals it otherwise. */
  set(revealed: boolean): void {
    this.#revealed = revealed;
    this.#apply(revealed);
    SecretToggle.present(this.#button, revealed, this.#wording);
  }

  /** The button's press: shows a concealed secret and conceals a shown one. */
  toggle(): void {
    this.set(!this.#revealed);
  }

  /** Conceals the secret, as Clear, a mode change or leaving the page does. */
  conceal(): void {
    this.set(false);
  }
}
