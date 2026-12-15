import { UiEventScope } from "@ckd/ui/ui-event-scope.js";
import type { EncodedAddress } from "./network-profile.js";
import { Bip38Input, Bip38InputError } from "./bip38-input.js";
import { CopyFeedback } from "@ckd/ui/copy-feedback.js";
import { copyPlainText, textElement } from "./ui-common.js";

/** The cards of one BIP38 batch, decrypted or encrypted: their rows, Copy buttons and listeners. */
export abstract class Bip38ResultList<T> {
  protected readonly list: HTMLElement;
  readonly #onError: (cause: unknown) => void;
  #events: UiEventScope;
  #disposed = false;
  #generation = 0;

  constructor(list: HTMLElement, onError: (cause: unknown) => void) {
    this.list = list;
    this.#onError = onError;
    this.#events = new UiEventScope(onError);
  }

  /** Appends the card of a key the batch's operation completed. */
  abstract success(position: number, value: T): void;
  /** The heading of the card of a key that failed. */
  protected abstract failureTitle(position: number): string;
  /** The refusal shown for a failure whose cause is no known refusal. */
  protected abstract readonly fallback: "failed" | "encryptFailed";

  /** The key's P2PKH address with its Copy button, and its other form where the coin has one. */
  protected addressRows(value: {
    readonly address: string;
    readonly otherForm: EncodedAddress["otherForm"];
  }): HTMLElement[] {
    return [
      this.row("Verified P2PKH address", value.address),
      // Bitcoin Cash's legacy form, which BIP38 hashes and its older paper wallets printed.
      ...(value.otherForm === null
        ? []
        : [this.row(value.otherForm.label, value.otherForm.address)]),
    ];
  }

  /** A row with a public value and its Copy button. */
  protected row(label: string, value: string): HTMLElement {
    const row = document.createElement("div");
    row.className = "policy-row";
    row.append(
      textElement("span", "", label),
      textElement("code", "", value),
      this.copyButton("Copy", () => value),
    );
    return row;
  }

  /** The row that names the key's public-key encoding. */
  protected compressionRow(compressed: boolean): HTMLElement {
    const row = document.createElement("div");
    row.className = "policy-row";
    row.append(
      textElement("span", "", "Public-key encoding"),
      textElement("code", "", compressed ? "Compressed public key" : "Uncompressed public key"),
    );
    return row;
  }

  protected copyButton(label: string, read: () => string): HTMLButtonElement {
    const copy = document.createElement("button");
    copy.textContent = label;
    copy.className = "secondary compact";
    copy.type = "button";
    this.#events.listen(copy, "click", () => {
      const generation = this.#generation;
      if (!copy.disabled)
        CopyFeedback.after(copy, copyPlainText(read())).catch((cause: unknown) => {
          if (!this.#disposed && generation === this.#generation) this.#onError(cause);
        });
    });
    return copy;
  }

  /** Appends a card with `title` and `rows`. */
  protected card(title: string, rows: readonly HTMLElement[]): void {
    this.assertActive();
    const card = document.createElement("article");
    card.className = "bip38-result-card";
    card.append(textElement("h3", "", title), ...rows);
    this.list.append(card);
  }

  /** Removes the cards and their listeners. */
  clear(): void {
    this.#generation += 1;
    this.#events.dispose();
    if (!this.#disposed) this.#events = new UiEventScope(this.#onError);
    this.list.replaceChildren();
  }

  /** Unknown operational errors receive a fixed diagnostic without their cause or input text. */
  failure(position: number, cause: unknown): void {
    this.assertActive();
    const card = document.createElement("article");
    card.className = "bip38-result-card bip38-result-error";
    card.append(
      textElement("h3", "", this.failureTitle(position)),
      textElement("p", "", Bip38Input.message(cause, this.fallback)),
    );
    this.list.append(card);
  }

  /** Page departure releases both result data and its native listeners. */
  dispose(): void {
    this.#disposed = true;
    this.clear();
  }

  protected assertActive(): void {
    if (this.#disposed) throw new Bip38InputError("released");
  }
}
