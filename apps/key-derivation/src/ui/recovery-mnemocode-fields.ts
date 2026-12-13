// Controls that the MnemoCode tabs share: the mode and representation selects with their "How it
// works" popovers, the Seedshift dates, the Original Seedshift's last word, and the words of the
// seed phrase.
import {
  mnemoCodeDatesFor,
  mnemoCodeTakesDates,
  type MnemoCodeDates,
  type MnemoCodeFormat,
  type MnemoCodeMode,
  MNEMOCODE_PHRASE_WORD_COUNTS,
  MASKING_MODES,
  ENCODED_FORMATS,
  type MnemoCodePhraseWords,
} from "@ckd/recovery-backup/mnemocode.js";
import {
  MNEMOCODE_MODE_HELP,
  MNEMOCODE_FORMAT_HELP,
  renderMnemoCodeHelp,
  type MnemoCodeHelp,
} from "./recovery-mnemocode-help.js";
import { PHRASE_FILE_IMPORT, required } from "./recovery-workspace-shared.js";
import { installTextFileImport } from "@ckd/ui/text-file-import.js";
import { FieldImportRevision } from "@ckd/ui/field-import-revision.js";
import {
  isMaskingMode,
  isEncodedFormat,
  LAST_WORD_TEXTS,
  Masking,
} from "@ckd/recovery-backup/mnemocode-facts.js";
import { ErrorCatalog } from "@ckd/core/error-catalog.js";

const ERRORS = new ErrorCatalog("wallet.mnemocode-fields", {
  mode: () => "Choose a supported MnemoCode mode.",
  format: () => "Choose a supported MnemoCode representation.",
});

export function selectedMode(select: HTMLSelectElement): MnemoCodeMode {
  const value = select.value;
  if (!isMaskingMode(value)) throw ERRORS.create("mode", []);
  return value;
}

export function selectedFormat(select: HTMLSelectElement): MnemoCodeFormat {
  const value = select.value;
  if (!isEncodedFormat(value)) throw ERRORS.create("format", []);
  return value;
}

/** Every tab reads the library's choices and the same help titles, rather than copying lists. */
export function installModeAndFormatChoices(prefix: string, auto = false, datesOnly = false): void {
  const option = (value: string, label: string): HTMLOptionElement => {
    const item = document.createElement("option");
    item.value = value;
    item.textContent = label;
    return item;
  };
  required<HTMLSelectElement>(`#mnemocode-${prefix}-mode`).replaceChildren(
    ...MASKING_MODES.filter((mode) => !datesOnly || mnemoCodeTakesDates(mode)).map((mode) =>
      option(mode, MNEMOCODE_MODE_HELP[mode].title),
    ),
  );
  required<HTMLSelectElement>(`#mnemocode-${prefix}-format`).replaceChildren(
    ...(auto ? [option("auto", "Auto-detect")] : []),
    ...ENCODED_FORMATS.map((format) => option(format, MNEMOCODE_FORMAT_HELP[format].title)),
  );
}

/** A Seedshift dates field, shown only for a mode that uses dates. */
export class DatesField {
  readonly #input: HTMLTextAreaElement;
  readonly #field: HTMLElement;
  readonly #imports: FieldImportRevision;
  #mode: MnemoCodeMode | undefined;

  /** `prefix` names the tab, as in `#mnemocode-{prefix}-dates`. */
  constructor(prefix: string) {
    this.#input = required<HTMLTextAreaElement>(`#mnemocode-${prefix}-dates`);
    this.#field = required<HTMLElement>(`#mnemocode-${prefix}-dates-field`);
    this.#imports = new FieldImportRevision(document, this.#input);
    installTextFileImport(document, this.#input, {
      label: "Open a dates text file",
      accept: PHRASE_FILE_IMPORT.accept,
      preserveWhitespace: false,
    });
  }

  /** The editable native field; callers attach operation edits and read marked date patterns. */
  get input(): HTMLTextAreaElement {
    return this.#input;
  }

  /** Ends pending imports when the operation stops accepting dates, even if it later reopens. */
  set available(available: boolean) {
    if (this.#input.disabled === available) this.#imports.revise();
    this.#input.disabled = !available;
  }

  /** Hidden date controls reject pending file publication until a dates mode is selected. */
  showFor(mode: MnemoCodeMode): void {
    if (this.#mode !== mode) this.#imports.revise();
    this.#mode = mode;
    const takesDates = mnemoCodeTakesDates(mode);
    this.#field.hidden = !takesDates;
    this.available = takesDates;
  }

  /** The dates for `mode` as typed; Direct has none, and text left in the hidden field is ignored. */
  values(mode: MnemoCodeMode): MnemoCodeDates {
    return mnemoCodeDatesFor(mode, this.#input.value);
  }
}

/**
 * The last word that Encode named for the Original Seedshift, shown only for that mode, as
 * MnemoCode's Decode and Restore ask it: empty gives the one or two phrases its codes allow.
 */
export class LastWordField {
  readonly #input: HTMLInputElement;
  readonly #field: HTMLElement;

  /**
   * `prefix` names the tab, as in `#mnemocode-{prefix}-last-word`; the field's label and note are
   * MnemoCode's words, set here once for every tab.
   */
  constructor(prefix: string) {
    this.#input = required<HTMLInputElement>(`#mnemocode-${prefix}-last-word`);
    this.#field = required<HTMLElement>(`#mnemocode-${prefix}-last-word-field`);
    required<HTMLElement>(`#mnemocode-${prefix}-last-word-label`).textContent =
      LAST_WORD_TEXTS.question;
    required<HTMLElement>(`#mnemocode-${prefix}-last-word-note`).textContent =
      LAST_WORD_TEXTS.questionNote;
  }

  /** The editable native field. */
  get input(): HTMLInputElement {
    return this.#input;
  }

  /** Shows the field for a mode whose Encode names a last word; a hidden field is not read. */
  showFor(mode: MnemoCodeMode): void {
    const shown = Masking.of(mode).namesLastWord;
    this.#field.hidden = !shown;
    this.#input.disabled = !shown;
  }

  /** The word typed for `mode`; none when it is empty or the mode names no word. */
  value(mode: MnemoCodeMode): string | undefined {
    const word = this.#input.value.trim();
    return Masking.of(mode).namesLastWord && word !== "" ? word : undefined;
  }
}

/**
 * Keeps a "How it works" popover in step with the selected option: its body, before the "More"
 * link that the build adds to every popover, or no popover for an option that needs none.
 */
export function installOptionHelp(
  control: HTMLSelectElement | HTMLInputElement,
  helpSelector: string,
  helpFor: (value: string, checked: boolean) => MnemoCodeHelp | undefined,
): void {
  const mark = required<HTMLDetailsElement>(helpSelector);
  const popover = required<HTMLElement>(`${helpSelector} .mnemocode-help-body`);
  const update = (): void => {
    const checked = control instanceof HTMLInputElement && control.checked;
    const help = helpFor(control.value, checked);
    // A choice whose title says it all, such as English words, has no "How it works".
    mark.hidden = help?.introduction === undefined;
    if (mark.hidden) mark.open = false;
    else if (help !== undefined) renderMnemoCodeHelp(popover, help);
  };
  control.addEventListener("change", update);
  update();
}

/** Adds the lengths a seed phrase may have (MnemoCode's list) after a choice's first option. */
export function installPhraseWordCounts(select: HTMLSelectElement): void {
  for (const words of MNEMOCODE_PHRASE_WORD_COUNTS) {
    const option = document.createElement("option");
    option.value = String(words);
    option.textContent = `${words} words`;
    select.append(option);
  }
}

/** The word count chosen, or undefined for the first option, where every code typed is read. */
export function chosenPhraseWords(select: HTMLSelectElement): MnemoCodePhraseWords {
  return MNEMOCODE_PHRASE_WORD_COUNTS.find((words) => String(words) === select.value);
}

/**
 * The text that a QR code image or a file other than printed cards put into a field: it holds all
 * its codes, so no word count cuts it, as MnemoCode's command line reads such a file
 * (AUD-019-FUN001). Codes typed, and those of printed cards, may end with decoys.
 */
export class WholeRead {
  #text: string | undefined;

  /** Remembers `text` as read whole, and gives it back, for an import's own result. */
  remember(text: string): string {
    this.#text = text.trim();
    return text;
  }

  /** Forgets what was read whole, as when the field is filled from printed cards. */
  forget(): void {
    this.#text = undefined;
  }

  /** Whether `field` holds what was read whole, unchanged. */
  holds(field: HTMLTextAreaElement): boolean {
    return this.#text !== undefined && field.value.trim() === this.#text;
  }
}
