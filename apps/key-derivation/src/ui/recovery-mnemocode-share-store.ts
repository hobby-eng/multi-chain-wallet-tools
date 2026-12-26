// The shares the page shows, made by "Split into Shamir shares" or written again by the repair of
// "A code of a Shamir share", for the card exports, which print either as cards, as MnemoCode's
// sskr-split and sskr-export do: feature modules, built separately, meet here without importing
// each other. The shares are recovery material: they are kept only while their result is shown.
import type { ShareFormat } from "@ckd/recovery-backup/mnemocode-facts.js";
import { SecretValue } from "@ckd/core/secret-value.js";

/** A temporary view for the selected card export; copied native strings cannot be recalled. */
export interface HeldShares {
  /** The shares as SSKR UR records, in the order shown. */
  readonly records: readonly string[];
  /** The number shown over each share: its place among those typed, of which a repair may leave one out. */
  readonly numbers?: readonly number[] | undefined;
  /** The form they are written in. */
  readonly form: ShareFormat;
  /** A Seedshift split: they hold the masked phrase (decoy), which only the dates turn back. */
  readonly masked: boolean;
}

/** Owns retained share records in bytes, with only their form and masking outside their owner. */
export class ShownShares implements Disposable {
  #records: SecretValue<readonly string[]> | undefined;
  // A stable current view preserves caller identity; its records getter retains only the byte owner.
  #view: HeldShares | undefined;
  readonly #listeners = new Set<() => void>();

  /** Current view identity; each records read is temporary and is refused after replacement/wipe. */
  get shares(): HeldShares | undefined {
    return this.#view;
  }

  /** Keeps the shares of a new result, or forgets them when that result is cleared. */
  set shares(shares: HeldShares | undefined) {
    const metadata =
      shares === undefined
        ? undefined
        : { numbers: shares.numbers, form: shares.form, masked: shares.masked };
    const next = shares === undefined ? undefined : SecretValue.utf16Texts(shares.records);
    let view: HeldShares | undefined;
    if (next !== undefined && metadata !== undefined) {
      const records = next;
      view = Object.freeze({
        ...metadata,
        get records() {
          return records.value;
        },
      });
    }
    this.#records?.wipe();
    this.#records = next;
    this.#view = view;
    for (const listener of this.#listeners) listener();
  }

  /** Observe public availability/format changes; callbacks do not receive retained records. */
  onChange(listener: () => void): void {
    this.#listeners.add(listener);
  }

  /** Revoke the current set and wipe its owned bytes as far as the runtime permits. */
  wipe(): void {
    this.shares = undefined;
  }

  /** End the same share-set lifetime as explicit wipe. */
  [Symbol.dispose](): void {
    this.wipe();
  }
}

/** The shares of Encode's split, for its cards and the sheet for heirs. */
export const shownSplit = new ShownShares();
/** The shares that Forgotten wrote again, for their own cards. */
export const shownRepair = new ShownShares();
