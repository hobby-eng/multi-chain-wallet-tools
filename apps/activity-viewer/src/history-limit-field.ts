// The Viewer's "Newest history entries to load" field as the coins besides Dash use it: a coin that
// reads an address's transactions (Cardano) gives it its own bounds while it is selected, and one
// whose reads take no limit hides it.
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
 * The page's "Newest history entries to load" field: given a coin's bounds and note while that coin
 * is selected, hidden and disabled while a coin that takes no limit is, so that its value holds no
 * lookup back, and given its own state (Dash's) back when Dash is.
 */
export class HistoryLimitField {
  readonly #block: HTMLElement | null;
  readonly #input: HTMLInputElement | null;
  readonly #note: HTMLElement | null;
  #own: OwnState | null = null;
  /** The coin whose bounds the field shows, or null. */
  #coin: string | null = null;

  constructor(document: Document) {
    this.#block = document.querySelector<HTMLElement>("#viewer-history-field");
    this.#input = document.querySelector<HTMLInputElement>("#viewer-history-limit");
    this.#note = document.querySelector<HTMLElement>("#viewer-history-note");
  }

  /**
   * Shows the bounds of `selected`, hides the field where it has none, or shows the field's own for
   * Dash (null); called on every coin change and after each lookup of a coin besides Dash.
   */
  present(selected: ExternalActivityAdapter | null): void {
    const block = this.#block;
    const input = this.#input;
    if (block === null || input === null) return;
    if (selected === null) {
      if (this.#own === null) return;
      const own = this.#own;
      input.min = own.min;
      input.max = own.max;
      input.value = own.value;
      block.hidden = own.hidden;
      input.disabled = own.disabled;
      if (this.#note !== null) this.#note.textContent = own.note;
      this.#own = null;
      this.#coin = null;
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
    }
    const bounds = selected.historyLimit;
    block.hidden = bounds === undefined;
    // Dash's rules disable the field in its Orchard mode and while a lookup runs; the coin's own
    // lookups read it whenever none runs.
    input.disabled = bounds === undefined;
    if (bounds === undefined) {
      this.#coin = null;
      return;
    }
    // A coin starts at its default, and keeps what was typed for it after its lookups.
    if (this.#coin !== selected.id) input.value = String(bounds.defaultLimit);
    this.#coin = selected.id;
    input.min = String(bounds.minimum);
    input.max = String(bounds.maximum);
    if (this.#note !== null) this.#note.textContent = bounds.note;
  }
}
