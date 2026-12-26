// Cards of the shares that Forgotten wrote again, as MnemoCode's sskr-export prints them: the
// repaired shares themselves, never a new split, so that a card replaces a damaged one of the same
// set (AUD-045-FUN003). The settings are those of Encode's cards
// (recovery-mnemocode-card-settings.ts); the block shows while the shares' form prints as cards.
import { shareFormatHasCards } from "@ckd/recovery-backup/mnemocode-cards.js";
import type { RecoveryFeature } from "./recovery-feature.js";
import {
  CardOutput,
  NO_CARDS,
  REPAIRED_CARDS,
  cardTextFields,
  type PrintedCards,
} from "./recovery-mnemocode-card-settings.js";
import { CardSave } from "./recovery-mnemocode-card-save.js";
import { shownRepair } from "./recovery-mnemocode-share-store.js";
import { required, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";

/** The block under the repaired shares: a file format, the card settings and Save cards. */
class RepairedShareCards implements PrintedCards {
  readonly printsShares = true;
  readonly #section: HTMLElement;
  readonly #settings = required<HTMLElement>(`#${REPAIRED_CARDS.ids}-settings`);
  readonly #fileFormat = required<HTMLSelectElement>(`#${REPAIRED_CARDS.ids}-file-format`);
  readonly #shareQr = required<HTMLInputElement>(`#${REPAIRED_CARDS.ids}-share-qr`);

  constructor(context: RecoveryFeatureContext, section: HTMLElement) {
    this.#section = section;
    const output = new CardOutput(this, REPAIRED_CARDS);
    const save = new CardSave(context, {
      ids: REPAIRED_CARDS.ids,
      root: section,
      job: "MnemoCode cards of repaired shares",
      texts: {
        drawing: "Rendering cards…",
        stale:
          "Something changed while the cards were drawn, so nothing was saved. Save the cards again.",
        failed: "The cards could not be drawn.",
        saved: "cards of the repaired shares, in the order shown above.",
      },
      capture: () => {
        const shares = shownRepair.shares;
        if (shares === undefined) throw new Error("Repair the shares again to print them.");
        const request = {
          ...output.settings(),
          records: [...shares.records],
          numbers: shares.numbers,
          shareFormat: shares.form,
          ...(this.sharesAsQr ? { layout: "qr" as const } : {}),
        };
        return (exporter) => exporter.renderShares(request);
      },
    });
    // The block is a part of the repair's result: its choices leave the shares as they are.
    for (const type of ["input", "change"])
      section.addEventListener(type, () => {
        this.#synchronize();
        save.revise();
      });
    shownRepair.onChange(() => {
      this.#synchronize();
      save.sourceChanged();
    });
    this.#synchronize();
  }

  get sharesAsQr(): boolean {
    return this.#shareQr.checked;
  }

  watch(listener: () => void): void {
    this.#shareQr.addEventListener("change", listener);
  }

  #synchronize(): void {
    const shares = shownRepair.shares;
    this.#section.hidden = shares === undefined || !shareFormatHasCards(shares.form);
    this.#settings.hidden = this.#fileFormat.value === NO_CARDS;
  }
}

/** Installed with the mnemocode-cards feature; a build without SSKR repairs no shares. */
export const recoveryFeature: RecoveryFeature = {
  install: (context) => {
    const section = document.querySelector<HTMLElement>(`#${REPAIRED_CARDS.ids}s`);
    if (section === null) return;
    // Native maxlength counts UTF-16 units and silently truncates text before MnemoCode checks it.
    for (const field of cardTextFields(REPAIRED_CARDS)) field.removeAttribute("maxlength");
    new RepairedShareCards(context, section);
  },
};
