// The QR form of a tab whose record can be kept as the hidden record of MnemoCode's hidden QR:
// "Ordinary" or "Hidden in a decoy QR", with the decoy's kind, fields and Generate (DecoyFields)
// shown while the hidden form is chosen. The SeedQR tab and the share tabs use it alike, each
// with its own ids: #{prefix}-qr-form, #{prefix}-qr-form-hidden and #{prefix}-decoy.
import { DecoyFields } from "./recovery-decoy-fields.js";
import { required } from "./recovery-workspace-shared.js";

export class HiddenQrForm {
  readonly fields: DecoyFields;
  /** The elements whose edits retire what was made of the form: the choice and the decoy. */
  readonly watched: readonly HTMLElement[];
  readonly #hidden: HTMLInputElement;
  readonly #decoy: HTMLElement;

  /** Installs the choice and the decoy's fields; `onChange` runs after the choice changes. */
  constructor(prefix: string, onChange: () => void = () => undefined) {
    const form = required<HTMLElement>(`#${prefix}-qr-form`);
    this.#hidden = required<HTMLInputElement>(`#${prefix}-qr-form-hidden`);
    this.#decoy = required<HTMLElement>(`#${prefix}-decoy`);
    this.fields = new DecoyFields(prefix);
    this.watched = [form, this.#decoy];
    form.addEventListener("change", () => {
      this.#decoy.hidden = !this.chosen;
      onChange();
    });
    this.#decoy.hidden = !this.chosen;
  }

  /** Whether the record goes into a decoy QR rather than an ordinary one. */
  get chosen(): boolean {
    return this.#hidden.checked;
  }
}
