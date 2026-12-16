import { SecretValue } from "@ckd/core/secret-value.js";

export { clearDerivationResult } from "@ckd/core/secrets.js";

const CONCEALED_TEXT = "Hidden";
/** Separated codes are another private presentation of the joined backup payload. */
export const APART_CODES = "apart-codes";
/** The read-only field that shows a recovered phrase, seed or passphrase (renderRecoveredSecret). */
export const RECOVERED_SECRET = "recovered-secret";
/** Marks every element a RenderedSecrets owns, whatever class styles it. */
const OWNED_ATTRIBUTE = "data-private-text";
// Joined and separated backup encodings must retire with owned private values.
const PRIVATE_TEXT_SELECTOR = `.secret-value, .share-secret, .${APART_CODES}, .${RECOVERED_SECRET}, [${OWNED_ATTRIBUTE}]`;

/** Input-free refusal of a presentation transition or failure to finish native cleanup. */
export class RenderedSecretsError extends Error {
  /** Stable page code; native exceptions and supplied text are never retained. */
  readonly code: "ui.secret.cleanup" | "ui.secret.retired";

  /** Describe only which presentation operation failed. */
  constructor(code: RenderedSecretsError["code"]) {
    super(code);
    this.name = "RenderedSecretsError";
    this.code = code;
  }
}

/** Owns a rendered private text snapshot and revokes its native presentation on retirement. */
export class RenderedSecrets implements Disposable {
  static readonly #values = new WeakMap<HTMLElement, RenderedSecrets>();
  static readonly #changing = new WeakSet<HTMLElement>();
  static readonly #presenters = new WeakMap<HTMLElement, (revealed: boolean) => void>();
  readonly #element: HTMLElement;
  #value: SecretValue<readonly string[]> | undefined;
  #retired = false;

  /** Capture exact code units; only an explicit reveal writes the decoded view to native text. */
  constructor(element: HTMLElement, text: string, revealed: boolean) {
    this.#element = element;
    if (RenderedSecrets.#changing.has(element)) throw new RenderedSecretsError("ui.secret.retired");
    RenderedSecrets.#changing.add(element);
    try {
      const previous = RenderedSecrets.#values.get(element);
      if (previous !== undefined && !previous.#retire())
        throw new RenderedSecretsError("ui.secret.cleanup");
      this.#value = SecretValue.utf16Texts([text]);
      RenderedSecrets.#values.set(element, this);
      this.#show(revealed);
    } catch {
      // Construction can fail after bytes or native text were installed; revoke both first.
      this.#retire();
      throw new RenderedSecretsError("ui.secret.cleanup");
    } finally {
      RenderedSecrets.#changing.delete(element);
    }
  }

  #show(revealed: boolean): void {
    if (this.#retired || this.#value === undefined) return;
    const text = revealed ? (this.#value.value[0] ?? "") : CONCEALED_TEXT;
    this.#element.textContent = text;
    this.#element.setAttribute(OWNED_ATTRIBUTE, "");
    if (RenderedSecrets.#isField(this.#element)) {
      // A form field shows its value, which its text no longer reaches once a value was set. It
      // stays named for assistive technology, as "Hidden" until shown: the aria-hidden a retired
      // owner left would take a reused field out of the accessibility tree.
      this.#element.value = text;
      this.#element.removeAttribute("aria-hidden");
      return;
    }
    this.#element.setAttribute("aria-hidden", String(!revealed));
  }

  /**
   * Shows or conceals `element` and every owned text inside it: the class that styles concealed
   * text, and the owned text itself, which holds only "Hidden" while concealed, so that selection,
   * native copy and assistive technology reach no private text (AUD-035-SEC001).
   */
  static present(element: HTMLElement, revealed: boolean): void {
    element.classList.toggle("concealed", !revealed);
    this.#presenters.get(element)?.(revealed);
    this.setVisible(element, revealed);
  }

  /**
   * Gives a private element that is not one text, such as a palette of colours, its own way to
   * show and hide what it holds: present() calls `presenter`, and retiring the element calls it
   * with false. It starts concealed.
   */
  static presentWith(element: HTMLElement, presenter: (revealed: boolean) => void): void {
    element.setAttribute(OWNED_ATTRIBUTE, "");
    this.#presenters.set(element, presenter);
    presenter(false);
  }

  /** A paragraph of private text with `className`, concealed until present() reveals it. */
  static paragraph(text: string, className: string): HTMLParagraphElement {
    const element = document.createElement("p");
    element.className = `concealed ${className}`;
    new RenderedSecrets(element, text, false);
    return element;
  }

  static #isField(element: HTMLElement): element is HTMLTextAreaElement | HTMLInputElement {
    const tag = element.tagName.toUpperCase();
    return (tag === "TEXTAREA" || tag === "INPUT") && "value" in element;
  }

  static #elements(root: HTMLElement): HTMLElement[] {
    return [
      ...(root.matches(PRIVATE_TEXT_SELECTOR) ? [root] : []),
      ...root.querySelectorAll<HTMLElement>(PRIVATE_TEXT_SELECTOR),
    ];
  }

  /** Concealment drops owned native text; only live owners can be revealed again. */
  static setVisible(root: HTMLElement, revealed: boolean): void {
    for (const element of this.#elements(root)) {
      const value = this.#values.get(element);
      if (value !== undefined) value.#show(revealed);
    }
  }

  /** Wipe every presentation owner before removing its nodes, including detached references. */
  static clear(root: HTMLElement): void {
    this.replace(root);
  }

  /** Revoke removed private nodes before native replacement; explicitly retained children stay owned. */
  static replace(root: HTMLElement, ...nodes: (Node | string)[]): void {
    const removed = this.#elements(root).filter(
      (element) => !nodes.some((node) => typeof node !== "string" && node.contains(element)),
    );
    const locked = new Set([root, ...removed]);
    if ([...locked].some((element) => this.#changing.has(element)))
      throw new RenderedSecretsError("ui.secret.retired");
    for (const element of locked) this.#changing.add(element);
    let clean = true;
    try {
      // Lock the whole captured set before native callbacks can replace another owner in it.
      for (const element of removed) {
        const presenter = this.#presenters.get(element);
        if (presenter !== undefined) {
          this.#presenters.delete(element);
          clean = this.#attempt(() => presenter(false)) && clean;
        }
        const owner = this.#values.get(element);
        if (owner !== undefined) clean = owner.#retire() && clean;
        else clean = this.#attempt(() => RenderedSecrets.#empty(element)) && clean;
      }
      clean = this.#attempt(() => root.replaceChildren(...nodes)) && clean;
    } finally {
      for (const element of locked) this.#changing.delete(element);
    }
    if (!clean) throw new RenderedSecretsError("ui.secret.cleanup");
  }

  /** Retire the old result's private descendants before showing a status or failure as native text. */
  static text(root: HTMLElement, text: string): void {
    this.clear(root);
    root.textContent = text;
  }

  /**
   * Whether `root` or an element in it still has an owner that holds its text: an action on a
   * result checks it when it runs, so that one kept from a retired result, put back in the page
   * or not, acts on nothing (AUD-037-SEC004, review R4-SEC-05).
   */
  static holds(root: HTMLElement): boolean {
    return this.#elements(root).some((element) => this.#values.get(element)?.held !== undefined);
  }

  /**
   * The text while this owner holds it; undefined once it was retired. An action on the text reads
   * it here when it runs, so that one left over from a retired result has nothing to act on.
   */
  get held(): string | undefined {
    return this.#retired ? undefined : this.#value?.value[0];
  }

  /** Erase owned bytes as far as JavaScript allows and permanently revoke this node's text. */
  wipe(): void {
    if (this.#retired) return;
    if (RenderedSecrets.#changing.has(this.#element))
      throw new RenderedSecretsError("ui.secret.retired");
    RenderedSecrets.#changing.add(this.#element);
    try {
      if (!this.#retire()) throw new RenderedSecretsError("ui.secret.cleanup");
    } finally {
      RenderedSecrets.#changing.delete(this.#element);
    }
  }

  /**
   * Empties a private node that no owner holds. A form field shows its `value`, which its text
   * does not reach, so a retired recovered phrase is emptied there too (R64 L-3, CORE-24).
   */
  static #empty(element: HTMLElement): void {
    element.textContent = "";
    if (RenderedSecrets.#isField(element)) element.value = "";
  }

  static #attempt(operation: () => void): boolean {
    try {
      operation();
      return true;
    } catch {
      return false;
    }
  }

  #retire(): boolean {
    if (this.#retired) return true;
    this.#retired = true;
    this.#value?.wipe();
    this.#value = undefined;
    const textCleared = RenderedSecrets.#attempt(() => RenderedSecrets.#empty(this.#element));
    const attributeCleared = RenderedSecrets.#attempt(() =>
      this.#element.setAttribute("aria-hidden", "true"),
    );
    if (RenderedSecrets.#values.get(this.#element) === this)
      RenderedSecrets.#values.delete(this.#element);
    return textCleared && attributeCleared;
  }

  /** End the same presentation lifetime as clearing or replacing the result. */
  [Symbol.dispose](): void {
    this.wipe();
  }
}

/** Compatibility entry for native result clearing. */
export const clearRenderedSecrets = RenderedSecrets.clear.bind(RenderedSecrets);
