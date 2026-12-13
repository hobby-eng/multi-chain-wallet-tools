// The Split stage of Encode: "Shamir shares", one backup or a set of shares, and the form shares are
// written in, read where another part of the MnemoCode panel needs them too: the split itself, a
// cross-stitch pattern's shares, and the sheet for heirs, which names how many shares restore the
// phrase and how they look. MnemoCode checks the set again when it splits.
import { ShareSetChoice } from "@ckd/recovery-backup/mnemocode-share-set.js";
import { required } from "./recovery-workspace-shared.js";

/** The value of the answer that splits nothing: one backup. */
export const NO_SPLIT = "";
/** The value of the "Other" answer of the share set question. */
export const OTHER_SET = "other";

/** The answer of "Shamir shares"; none in a build without the question (no SSKR). */
export function chosenSetValue(): string {
  return document.querySelector<HTMLSelectElement>("#mnemocode-split-set")?.value ?? NO_SPLIT;
}

/** Fills "Shamir shares": one backup, MnemoCode's usual sets, then Other for any set SSKR allows. */
export function installShareSets(select: HTMLSelectElement): void {
  const option = (value: string, label: string): HTMLOptionElement => {
    const item = document.createElement("option");
    item.value = value;
    item.textContent = label;
    return item;
  };
  select.replaceChildren(
    option(NO_SPLIT, "No split · one backup"),
    ...ShareSetChoice.PRESETS.map((set) => option(set.label, `${set.label} · ${set.note}`)),
    option(OTHER_SET, `Other · ${ShareSetChoice.OTHER_NOTE}`),
  );
}

/** The set chosen, or the person's own; refused where the answer is one backup. */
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

/** The set chosen, or none for one backup. */
export function chosenSplit(): ShareSetChoice | undefined {
  return chosenSetValue() === NO_SPLIT ? undefined : chosenShareSet();
}
