// The SeedQR tab's hidden form, the part of the tab that needs
// MnemoCode and comes only with it (recovery-seedqr-hidden-selection.ts): Encode can keep a
// Standard SeedQR as the hidden record of MnemoCode's hidden QR behind a decoy that ordinary
// scanners show, and Decode's image import reads such a record before the visible text.
import { HiddenSeedQr, readHiddenSeedQr } from "@ckd/recovery-backup/hidden-seedqr.js";
import { HIDDEN_SEEDQR_CHECK } from "@ckd/recovery-backup/hidden-seedqr-self-test.js";
import type { HiddenQrReader } from "@ckd/ui/qr-image-import.js";
import type { QrImageView } from "@ckd/ui/qr-image-view.js";
import type { InputRevision } from "./recovery-input-revision.js";
import { mnemoCodeSelfTest } from "./recovery-mnemocode-self-test.js";
import { HiddenQrForm } from "./recovery-hidden-qr-form.js";
import { renderHiddenQrCard } from "./recovery-hidden-qr-card.js";
import { required } from "./recovery-workspace-shared.js";

/** Encode's hidden SeedQR: the choice of QR form, the decoy, and the one PNG shown. */
export class HiddenSeedQrEncode {
  readonly #format = required<HTMLSelectElement>("#seedqr-format");
  readonly #compact = required<HTMLOptionElement>('#seedqr-format option[value="compact"]');
  readonly #form = new HiddenQrForm("seedqr", () => this.#synchronize());
  #shown: HiddenSeedQr | undefined;
  #image: QrImageView | undefined;

  /** Installs the choice and the decoy's fields; `inputs` counts their edits as the tab's. */
  constructor(inputs: InputRevision) {
    for (const element of this.#form.watched) inputs.watch(element);
    this.#synchronize();
    mnemoCodeSelfTest.addCheck(HIDDEN_SEEDQR_CHECK);
  }

  /** Whether Encode makes a SeedQR hidden in a decoy QR rather than an ordinary one. */
  get chosen(): boolean {
    return this.#form.chosen;
  }

  /**
   * Shows the Standard SeedQR of `mnemonic` hidden behind the decoy in `result`, with Save PNG
   * while `current` holds and the record is shown. Refuses as the decoy and HiddenSeedQr refuse:
   * a field left empty or malformed, or a decoy too long to share one QR with the SeedQR.
   */
  show(result: HTMLElement, mnemonic: string, current: () => boolean): void {
    this.wipe();
    const kind = this.#form.fields.kind;
    const shown = new HiddenSeedQr(mnemonic, this.#form.fields.text());
    this.#shown = shown;
    this.#image = renderHiddenQrCard(
      result,
      shown,
      {
        title: "Standard SeedQR in a decoy QR",
        fileName: `${kind.id}-qr.png`,
        saveLabel: "Save the decoy QR as PNG",
      },
      () => this.#shown,
      current,
    );
  }

  /**
   * Wipes the PNG shown, as far as the runtime allows, and its image; its card goes with the tab's
   * result.
   */
  wipe(): void {
    this.#image?.wipe();
    this.#image = undefined;
    this.#shown?.wipe();
    this.#shown = undefined;
  }

  /** Only a Standard SeedQR is hidden: CompactSeedQR closes while the hidden form is chosen. */
  #synchronize(): void {
    this.#compact.disabled = this.chosen;
    if (this.chosen) this.#format.value = "standard";
  }
}

/** What the SeedQR tab takes from its hidden form. */
export interface SeedQrHiddenForm {
  /** Decode's image import: the Standard SeedQR digits that a PNG keeps hidden. */
  readonly readHidden: HiddenQrReader;
  /** Installs Encode's part; `inputs` is the tab's count of edits. */
  install(inputs: InputRevision): HiddenSeedQrEncode;
}

/** The hidden form of the SeedQR tab. */
export const hiddenSeedQr: SeedQrHiddenForm = {
  readHidden: readHiddenSeedQr,
  install: (inputs) => new HiddenSeedQrEncode(inputs),
};
