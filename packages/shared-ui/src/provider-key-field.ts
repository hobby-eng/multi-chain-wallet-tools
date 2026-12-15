// A field for the person's own key to a data provider (Cardano's Demeter API key), shared by the
// connected tools. The value is concealed as typed and shown only on request; the field takes
// no part in a form submission and nothing of it is stored: no storage API is used, the field and
// its form carry autocomplete="off", and it is emptied by Clear and when the page is hidden, which
// also keeps it out of the back-forward cache. A lookup reads the text once, at its start, into the
// caller's own checked form of it. The field names no provider: the page's markup and the notice
// its caller gives do.

import { SecretToggle } from "./secret-toggle.js";

/** The concealed text field of a provider key, with its Show/Hide toggle. */
export class ProviderKeyField {
  readonly #input: HTMLInputElement;
  readonly #toggle: SecretToggle;

  /**
   * Takes the field `input` and its toggle `toggle`, concealed, and empties the field whenever
   * `view` hides the page.
   */
  constructor(input: HTMLInputElement, toggle: HTMLButtonElement, view: Window) {
    this.#input = input;
    this.#toggle = new SecretToggle(toggle, { subject: "API key", short: true }, (revealed) =>
      input.classList.toggle("concealed", !revealed),
    );
    toggle.addEventListener("click", () => this.#toggle.toggle());
    view.addEventListener("pagehide", () => this.clear());
  }

  /**
   * The field of id `inputId` in `document` and its toggle (`${inputId}-toggle`), with `notice`,
   * what a person needs before a lookup can start, written into `${inputId}-notice`; throws when
   * the page lacks any of them.
   */
  static install(document: Document, inputId: string, notice: string): ProviderKeyField {
    const input = document.getElementById(inputId);
    const toggle = document.getElementById(`${inputId}-toggle`);
    const noticeText = document.getElementById(`${inputId}-notice`);
    const view = document.defaultView;
    if (
      !(input instanceof HTMLInputElement) ||
      !(toggle instanceof HTMLButtonElement) ||
      noticeText === null ||
      !view
    )
      throw new Error(`The page lost the provider key field ${inputId}, its toggle or its notice.`);
    noticeText.textContent = notice;
    return new ProviderKeyField(input, toggle, view);
  }

  /** The text as typed, read by `parse`, which checks it and keeps it in its own form. */
  read<T>(parse: (text: string) => T): T {
    return parse(this.#input.value);
  }

  /** Empties the field and conceals it again. */
  clear(): void {
    this.#input.value = "";
    this.#toggle.conceal();
  }
}
