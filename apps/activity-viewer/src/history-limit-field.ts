// The Viewer's "Newest history entries to load" field as the coins besides Dash use it: a coin that
// reads an address's transactions (Cardano) gives it its own bounds while it is selected.
import type { ExternalActivityAdapter } from "./external-activity.js";

/** What the field holds of its own, given back when the coin that changed it is left. */
interface OwnState {
  readonly min: string;
  readonly max: string;
  readonly value: string;
  readonly hidden: boolean;
  readonly disabled: boolean;
  readonly note: string | null;
}

/**
 * The page's "Newest history entries to load" field, given a coin's bounds and note while that
 * coin is selected and its own (Dash's) back when another is.
 */
export class HistoryLimitField {
  readonly #block: HTMLElement | null;
  readonly #input: HTMLInputElement | null;
  readonly #note: HTMLElement | null;
  #own: OwnState | null = null;

  constructor(document: Document) {
    this.#block = document.querySelector<HTMLElement>("#viewer-history-field");
    this.#input = document.querySelector<HTMLInputElement>("#viewer-history-limit");
    this.#note = document.querySelector<HTMLElement>("#viewer-history-field .field-note");
  }

  /**
   * Shows the bounds of `selected`, where it reads history, or the field's own; called on every
   * coin change and after each lookup of a coin besides Dash.
   */
  present(selected: ExternalActivityAdapter | null): void {
    const block = this.#block;
    const input = this.#input;
    if (block === null || input === null) return;
    const bounds = selected?.historyLimit;
    if (bounds === undefined) {
      if (this.#own === null) return;
      const own = this.#own;
      input.min = own.min;
      input.max = own.max;
      input.value = own.value;
      block.hidden = own.hidden;
      input.disabled = own.disabled;
      if (this.#note !== null) this.#note.textContent = own.note;
      this.#own = null;
      return;
    }
    if (this.#own === null) {
      this.#own = {
        min: input.min,
        max: input.max,
        value: input.value,
        hidden: block.hidden === true,
        disabled: input.disabled,
        note: this.#note?.textContent ?? null,
      };
      input.value = String(bounds.defaultLimit);
    }
    input.min = String(bounds.minimum);
    input.max = String(bounds.maximum);
    if (this.#note !== null) this.#note.textContent = bounds.note;
    // Dash's rules disable the field in its Orchard mode and while a lookup runs; the coin's own
    // lookups read it whenever none runs.
    input.disabled = false;
    block.hidden = false;
  }
}
