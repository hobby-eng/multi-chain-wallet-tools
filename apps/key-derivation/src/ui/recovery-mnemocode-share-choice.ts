// The share set and share form chosen in "Split into Shamir shares", read where another part of the
// MnemoCode panel needs them too: the split itself, and the sheet for heirs, which names how many
// shares restore the phrase and how they look. MnemoCode checks the set again when it splits.
import type { ShareFormat } from "@ckd/recovery-backup/mnemocode-facts.js";
import { ShareSetChoice } from "@ckd/recovery-backup/mnemocode-share-set.js";
import { required } from "./recovery-workspace-shared.js";

/** The value of the "Other" answer of the share set question. */
export const OTHER_SET = "other";

export function chosenSetValue(): string | undefined {
  return document.querySelector<HTMLInputElement>('input[name="mnemocode-split-set"]:checked')
    ?.value;
}

/** The set chosen, or the person's own. */
export function chosenShareSet(): ShareSetChoice {
  const chosen = chosenSetValue();
  if (chosen !== OTHER_SET) {
    const preset = ShareSetChoice.PRESETS.find((set) => set.label === chosen);
    if (preset === undefined) throw new Error("Choose how many shares to make.");
    return preset;
  }
  return ShareSetChoice.typed(
    required<HTMLInputElement>("#mnemocode-split-threshold").value,
    required<HTMLInputElement>("#mnemocode-split-count").value,
  );
}

export function chosenShareForm(): ShareFormat {
  return required<HTMLSelectElement>("#mnemocode-split-form").value as ShareFormat;
}
