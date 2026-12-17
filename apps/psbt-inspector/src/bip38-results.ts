import { OwnedConcealedText } from "@ckd/ui/owned-concealed-text.js";
import { SecretToggle } from "@ckd/ui/secret-toggle.js";
import type { Bip38Decryption } from "./bip38-decryptor.js";
import { Bip38ResultList } from "./bip38-result-list.js";
import { textElement } from "./ui-common.js";

/**
 * Recovered keys: owns their secret fields, without capturing immutable private keys. While hidden
 * a field holds dots only, so neither the accessibility tree nor a copy reads the key; a password
 * field alone would keep it in the field (AUD-037-SEC001).
 */
export class Bip38Results extends Bip38ResultList<Bip38Decryption> {
  readonly #toggle: HTMLButtonElement;
  readonly #fields = new Map<HTMLInputElement, OwnedConcealedText>();
  #revealed = false;
  protected readonly fallback = "failed";

  constructor(list: HTMLElement, toggle: HTMLButtonElement, onError: (cause: unknown) => void) {
    super(list, onError);
    this.#toggle = toggle;
  }

  /** A recovered secret's field, named by its kind and its key's place (`card`) for assistive technology. */
  #secret(label: string, value: string, copyLabel: string, card: string): HTMLElement {
    const row = document.createElement("div");
    row.className = "bip38-secret-output";
    const input = document.createElement("input");
    // The label beside it names no field, and every card has one: the name says which (AUD-036-UI001).
    input.setAttribute("aria-label", `${label} · ${card}`);
    input.type = this.#revealed ? "text" : "password";
    input.readOnly = true;
    input.dataset.bip38Secret = "true";
    const owner = new OwnedConcealedText(input, !this.#revealed);
    owner.value = value;
    this.#fields.set(input, owner);
    const copy = this.copyButton(copyLabel, () => owner.value);
    copy.disabled = !this.#revealed;
    copy.dataset.copyBip38Secret = "true";
    row.append(textElement("label", "", label), input, copy);
    return row;
  }

  /** Conceals current fields and disables copying; it does not erase retained results. */
  conceal(): void {
    this.#visibility(false);
  }
  toggle(): void {
    this.assertActive();
    this.#visibility(!this.#revealed);
  }

  #visibility(value: boolean): void {
    this.#revealed = value;
    for (const [field, owner] of this.#fields) {
      field.type = value ? "text" : "password";
      owner.concealed = !value;
    }
    for (const button of this.list.querySelectorAll<HTMLButtonElement>("[data-copy-bip38-secret]"))
      button.disabled = !value;
    SecretToggle.present(this.#toggle, value, { subject: "private keys" });
  }

  /** Clears still-referenced fields and listeners before detaching the result elements. */
  override clear(): void {
    this.conceal();
    for (const owner of this.#fields.values()) owner.clear();
    this.#fields.clear();
    super.clear();
    this.conceal();
    this.#toggle.disabled = true;
  }

  /** Renders a current recovered key; only the DOM field owns its retained textual presentation. */
  success(position: number, value: Bip38Decryption): void {
    const card = `Recovered key #${position}`;
    this.card(card, [
      ...this.addressRows(value),
      this.compressionRow(value.compressed),
      this.#secret("Private key · WIF", value.wif, "Copy WIF", card),
      this.#secret("Private key · hexadecimal", value.privateKeyHex, "Copy hex", card),
    ]);
    this.#toggle.disabled = false;
  }

  protected failureTitle(position: number): string {
    return `Key #${position} could not be decrypted`;
  }
}
