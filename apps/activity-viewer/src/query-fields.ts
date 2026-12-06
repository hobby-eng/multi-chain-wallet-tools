// The Viewer's lookup fields as page code reads and presents them. A build with Dash keeps them in
// the Orchard boundary (orchard-boundary-client.ts), which lets the page see only the values that
// pass the selected coin's check; an address-only build has them in the page (DomQueryFields).
import type { PublicDataNetwork } from "@ckd/public-data-providers/types.js";

export type QueryScope = "single" | "batch";

export interface ViewerQueryFields {
  /**
   * The text of `scope` for a lookup on `network`, as the fields hold it now: the Orchard boundary
   * first screens its whole raw text for private material, refusing and erasing it
   * (PrivateMaterialError), and refuses a value it keeps with the message of the check that refused
   * it; no value crosses before. An address-only build returns the field's text, which the page
   * screens itself.
   */
  lookupText(network: PublicDataNetwork, scope: QueryScope): Promise<string>;
  /**
   * Reads the fields as the public input of the coin `coin` on `network`, or, for null, as the
   * Dash type the Viewer selects. An address-only build reads its fields in the page only.
   */
  selectCoin(coin: string | null, network: PublicDataNetwork): void;
  /** Names the fields for assistive technology, as the visible label names them. */
  setLabel(label: string): void;
  setPlaceholders(single: string, batch: string): void;
  setDisabled(disabled: boolean): void;
  /** Empties both fields. */
  clear(): void;
  /** Calls `listener` after every change of a field. */
  onInput(listener: () => void): void;
  /** Calls the input listeners as if a field had changed. */
  refresh(): void;
}

/** The fields of an address-only build, in the page itself. */
export class DomQueryFields implements ViewerQueryFields {
  readonly #single: HTMLInputElement;
  readonly #batch: HTMLTextAreaElement;

  constructor(single: HTMLInputElement, batch: HTMLTextAreaElement) {
    this.#single = single;
    this.#batch = batch;
  }

  lookupText(_network: PublicDataNetwork, scope: QueryScope): Promise<string> {
    return Promise.resolve(scope === "batch" ? this.#batch.value : this.#single.value);
  }

  selectCoin(): void {}

  // A <label for> of the page names its own field.
  setLabel(): void {}

  setPlaceholders(single: string, batch: string): void {
    this.#single.placeholder = single;
    this.#batch.placeholder = batch;
  }

  setDisabled(disabled: boolean): void {
    this.#single.disabled = disabled;
    this.#batch.disabled = disabled;
  }

  clear(): void {
    this.#single.value = "";
    this.#batch.value = "";
  }

  onInput(listener: () => void): void {
    this.#single.addEventListener("input", listener);
    this.#batch.addEventListener("input", listener);
  }

  refresh(): void {
    this.#single.dispatchEvent(new Event("input"));
  }
}
