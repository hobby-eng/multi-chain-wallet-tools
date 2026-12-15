// The visible text of a QR code with a hidden record, the decoy of a hidden SeedQR on the SeedQR
// tab or the chosen text of a MnemoCode record's hidden QR: a choice of kind and, for each kind,
// its own fields, built from the library's kinds (packages/recovery-backup/src/decoy-qr-text.ts)
// so that the page holds no second list of them. Only the chosen kind's fields show. Generate
// fills the chosen kind's fields with invented samples (decoy-samples.ts). The values are the
// visible text of a QR: not secret, but read only when the QR is made or a sample replaces them.
import {
  DECOY_KINDS,
  decoyKind,
  type DecoyField,
  type DecoyKind,
  type DecoyValues,
} from "@ckd/recovery-backup/decoy-qr-text.js";
import { decoySample, sameValues, shareDecoyTexts } from "@ckd/recovery-backup/decoy-samples.js";
import { required } from "./recovery-workspace-shared.js";

type DecoyControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** Rows of a decoy text field of several lines. */
const TEXT_ROWS = 3;

/** The control that asks `field`, with the id its label names. */
function decoyControl(field: DecoyField, id: string): DecoyControl {
  let control: DecoyControl;
  if (field.input === "choice") {
    control = document.createElement("select");
    for (const choice of field.choices ?? []) {
      const option = document.createElement("option");
      option.value = choice.value;
      option.textContent = choice.label;
      control.append(option);
    }
  } else if (field.input === "lines") {
    control = document.createElement("textarea");
    control.rows = TEXT_ROWS;
  } else {
    control = document.createElement("input");
    control.type = field.type ?? "text";
    if (field.inputMode !== undefined) control.inputMode = field.inputMode;
  }
  control.id = id;
  control.autocomplete = "off";
  control.spellcheck = false;
  return control;
}

/** One kind's block of fields, shown while the kind is chosen. */
class DecoyKindFields {
  readonly kind: DecoyKind;
  readonly block = document.createElement("div");
  readonly #controls: readonly (readonly [DecoyField, DecoyControl])[];

  constructor(kind: DecoyKind, prefix: string) {
    this.kind = kind;
    this.block.className = "operation-block";
    this.#controls = kind.fields.map((field) => {
      const control = decoyControl(field, `${prefix}-decoy-${kind.id}-${field.name}`);
      const label = document.createElement("label");
      label.htmlFor = control.id;
      label.append(field.label);
      if (field.note !== undefined) {
        const note = document.createElement("span");
        note.className = "answer-note";
        note.textContent = field.note;
        label.append(" ", note);
      }
      label.append(control);
      this.block.append(label);
      return [field, control] as const;
    });
  }

  /** The values typed, by field name. */
  values(): DecoyValues {
    return Object.fromEntries(
      this.#controls.map(([field, control]) => [field.name, control.value]),
    );
  }

  /** The visible text of the values typed; refuses as the kind refuses. */
  text(): string {
    return this.kind.text(this.values());
  }

  /**
   * Puts `values` into every field, an empty one where `values` has none, as an edit: each field
   * reports its input, so that what was made of the older values goes (InputRevision).
   */
  fill(values: DecoyValues): void {
    for (const [field, control] of this.#controls) {
      control.value = values[field.name] ?? "";
      control.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
}

/**
 * The decoy's kind, its fields and Generate: #{prefix}-decoy-kind, #{prefix}-decoy-fields and
 * #{prefix}-decoy-generate.
 */

export class DecoyFields {
  readonly #choice: HTMLSelectElement;
  readonly #kinds: readonly DecoyKindFields[];
  /** The kind and values that Generate last filled in, while no field has been edited since. */
  #generated: { readonly kind: DecoyKind; readonly values: DecoyValues } | undefined;

  /** `prefix` names the tab's fields: "seedqr" for the SeedQR tab's decoy. */
  constructor(prefix = "seedqr") {
    this.#choice = required<HTMLSelectElement>(`#${prefix}-decoy-kind`);
    this.#kinds = DECOY_KINDS.map((kind) => new DecoyKindFields(kind, prefix));
    for (const { kind } of this.#kinds) {
      const option = document.createElement("option");
      option.value = kind.id;
      option.textContent = kind.label;
      this.#choice.append(option);
    }
    required<HTMLElement>(`#${prefix}-decoy-fields`).append(
      ...this.#kinds.map(({ block }) => block),
    );
    this.#choice.addEventListener("change", () => this.#showChosen());
    required<HTMLButtonElement>(`#${prefix}-decoy-generate`).addEventListener("click", () =>
      this.#generate(),
    );
    this.#showChosen();
  }

  /** The chosen kind. */
  get kind(): DecoyKind {
    return this.#chosen().kind;
  }

  /** The visible text of the chosen kind; refuses an empty required field or a malformed value. */
  text(): string {
    return this.#chosen().text();
  }

  /**
   * The visible texts of `count` QR codes of one backup, such as its shares. While the fields hold
   * what Generate filled in, the first is that text and each other one a new invented set of the
   * same kind, so that the shares do not look alike; values a person typed are the text of all.
   */
  texts(count: number): readonly string[] {
    const chosen = this.#chosen();
    const texts = [chosen.text()];
    const generated = this.#generated;
    if (
      generated === undefined ||
      generated.kind !== chosen.kind ||
      !sameValues(generated.values, chosen.values())
    )
      return Array.from({ length: count }, () => texts[0] ?? "");
    return shareDecoyTexts(chosen.kind.id, generated.values, count, (values) =>
      chosen.kind.text(values),
    );
  }

  #chosen(): DecoyKindFields {
    // decoyKind refuses a value that names no kind; the select offers exactly the kinds.
    const kind = decoyKind(this.#choice.value);
    const fields = this.#kinds.find((candidate) => candidate.kind === kind);
    if (fields === undefined) throw new TypeError("The decoy form has no fields for its kind.");
    return fields;
  }

  /** Replaces the chosen kind's values with a new set of samples, other than those shown. */
  #generate(): void {
    const chosen = this.#chosen();
    const values = decoySample(chosen.kind.id, chosen.values());
    chosen.fill(values);
    this.#generated = { kind: chosen.kind, values };
  }

  #showChosen(): void {
    const chosen = this.#chosen();
    for (const fields of this.#kinds) fields.block.hidden = fields !== chosen;
  }
}
