import { CopyFeedback } from "@ckd/ui/copy-feedback.js";
import { defined } from "@ckd/core/defined.js";
import { RecoverySecretToggle } from "./recovery-secret-toggle.js";
import { isTabKey, markTab, tabIndexAfter } from "@ckd/ui/tabs.js";
import { SskrGroupPolicy } from "@ckd/recovery-backup/sskr-groups.js";
import { textLines } from "@ckd/core/text-lines.js";
import type { CoinRegistry, PhraseSeedReaders } from "@ckd/coins/registry-base.js";
import type { WalletMatcherTargetDetector } from "@ckd/recovery/matcher-types.js";
import type { RecoveryJobGate } from "./recovery-job-gate.js";
import type { RecoverySourceReference, RecoverySourceTarget } from "./recovery-source-link.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { createQrAction } from "@ckd/ui/payment-qr.js";
import {
  installQrImageImport,
  type DecodedQrImage,
  type HiddenQrReader,
} from "@ckd/ui/qr-image-import.js";
import { qrText } from "@ckd/ui/qr-text.js";
import { installTextFileImport, type TextFileImportOptions } from "@ckd/ui/text-file-import.js";
import { SeedDiagnosticView } from "./seed-diagnostic-view.js";
import { RecoveryMnemonicDiagnostic } from "./recovery-mnemonic-diagnostic.js";
import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";
import { APART_CODES, RECOVERED_SECRET } from "./secrets.js";

/**
 * A status line that fills after a typing pause keeps its height with this text while it is empty,
 * so that the buttons and results below it do not move when it fills. Such a line has the class
 * reserved-line, which tooling/layout-allowlist.json names as a deliberately empty grid cell.
 */
export const RESERVED_NOTE_LINE = "\u00a0";

export interface RecoveryFeatureContext {
  readonly registry: CoinRegistry;
  readonly detectTargets: WalletMatcherTargetDetector;
  readonly mnemonicToSeed: (mnemonic: string, passphrase: string) => Uint8Array;
  /** The page's readers of the seeds that are not BIP39's, such as Cardano's CIP-3 roots. */
  readonly phraseSeedReaders?: PhraseSeedReaders;
  readonly writeClipboard: (value: string) => Promise<void>;
  readonly downloadText: (text: string, fileName: string, mimeType: string) => void;
  readonly useMnemonicInDeriver: (mnemonic: string, passphrase?: string) => void;
  /** A confirmed recovery result can use the same linked-source owner as Generate & Derive. */
  readonly useRecoverySource?: (
    reference: RecoverySourceReference,
    target: RecoverySourceTarget,
  ) => void;
  /**
   * Said by a result that retired a phrase it had linked, such as a new MHFE container whose card
   * left the page: the panels linked to it end the link at once (LinkedSources.expire).
   */
  readonly recoverySourceRetired?: () => void;
  readonly readMnemonic: (target: RecoverySourceTarget, selector: string) => string;
  readonly linkedValue: (
    target: RecoverySourceTarget,
  ) => { mnemonic: string; passphrase: string } | null;
  /**
   * The word count of the phrase linked into `target`, or null without a link: the length without
   * the words (LinkedSources.linkedWordCount).
   */
  readonly linkedWordCount?: (target: RecoverySourceTarget) => number | null;
  /** True while the phrase linked from Generate & Derive is shown in its card. */
  readonly linkedSourceRevealed: (target: RecoverySourceTarget) => boolean;
  /** Runs heavy jobs one at a time across every panel. */
  readonly jobs: RecoveryJobGate;
  /** A failed feature self-test closes the same controls as the global full self-test. */
  readonly selfTestFailed?: (cause: unknown) => void;
}

export function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (element === null) throw new Error(`Recovery workspace is missing ${selector}.`);
  return element;
}

export function paragraph(text: string, className?: string): HTMLParagraphElement {
  const element = document.createElement("p");
  element.textContent = text;
  if (className !== undefined) element.className = className;
  return element;
}

/** A paragraph with a bold lead-in, such as "Slow mode: ...". */
export function leadParagraph(lead: string, text: string): HTMLParagraphElement {
  const strong = document.createElement("strong");
  strong.textContent = lead;
  const element = document.createElement("p");
  element.append(strong, ` ${text}`);
  return element;
}

export function integer(
  input: HTMLInputElement,
  label: string,
  minimum: number,
  maximum: number,
): number {
  const value = Number(input.value);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${label} must be an integer from ${minimum} to ${maximum}.`);
  }
  return value;
}

export function lines(value: string, preserveEmpty = false): string[] {
  const result = textLines(value);
  return preserveEmpty ? result : result.map((line) => line.trim()).filter(Boolean);
}

interface ThresholdGroupSpec {
  readonly threshold: number;
  readonly count: number;
}

interface ThresholdGroupEditor {
  read(): ThresholdGroupSpec[];
}

const SSKR_GROUP_PARAMETERS = SskrGroupPolicy.parameters();
/** Values of a newly added group: a common 2-of-3 split. */
const NEW_GROUP_SPEC: ThresholdGroupSpec = { threshold: 2, count: 3 };

function groupNumberInput(
  value: number,
  dataName: "groupThreshold" | "groupCount",
): HTMLInputElement {
  const input = document.createElement("input");
  input.type = "number";
  input.min = String(SSKR_GROUP_PARAMETERS.minimum);
  input.max = String(SSKR_GROUP_PARAMETERS.maximumMembers);
  input.value = String(value);
  input.dataset[dataName] = "";
  return input;
}

type ThresholdGroupOptions = Readonly<{
  initial: readonly ThresholdGroupSpec[];
  minimumRows: 0 | 1;
  /**
   * "table" (SSKR): "Groups required" and one aligned table of groups under the section heading.
   * "inline" (Gordian Envelope): each group is a row of two labelled fields, compact enough for one
   * cell of the form grid next to the other Envelope fields.
   */
  layout: "table" | "inline";
}>;

export function installThresholdGroupEditor(
  selector: string,
  options: ThresholdGroupOptions,
): ThresholdGroupEditor {
  const container = required<HTMLElement>(selector);
  // Add group and Remove change what Create reads as a field edit does, so they tell the section
  // as a select does: what Create made with the groups before is then retired (R64 L-2).
  const changed = (): void => {
    container.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const rows =
    options.layout === "inline"
      ? installInlineGroupRows(container, options, changed)
      : installGroupTable(container, options, changed);
  return {
    read: () =>
      [...rows.querySelectorAll<HTMLElement>("[data-threshold-group-row]")].map((row, index) => ({
        threshold: integer(
          requiredWithin<HTMLInputElement>(row, "[data-group-threshold]"),
          `Group ${index + 1} shares required`,
          1,
          SSKR_GROUP_PARAMETERS.maximumMembers,
        ),
        count: integer(
          requiredWithin<HTMLInputElement>(row, "[data-group-count]"),
          `Group ${index + 1} shares created`,
          1,
          SSKR_GROUP_PARAMETERS.maximumMembers,
        ),
      })),
  };
}

/**
 * Renders the group settings as one aligned table: the "Groups required" field written in the editor's
 * HTML comes first, then a header row names the columns once, and each group row holds "Group N", its two
 * numbers and a Remove button. The page writes the help next to the section heading (the
 * `.threshold-settings-heading` around the editor), and "Add group" follows the table. Returns the element that holds the group rows.
 */
function installGroupTable(
  container: HTMLElement,
  options: ThresholdGroupOptions,
  changed: () => void,
): HTMLElement {
  const groupsRequired = container.querySelector<HTMLElement>(".threshold-groups-required");
  const table = document.createElement("div");
  table.className = "threshold-group-table";
  const header = document.createElement("div");
  header.className = "threshold-group-header";
  // Every input carries its own aria-label, so the visual column header is hidden from screen readers.
  header.setAttribute("aria-hidden", "true");
  for (const text of ["Group", "Shares required", "Shares created", ""]) {
    const cell = document.createElement("span");
    cell.textContent = text;
    header.append(cell);
  }
  const rows = document.createElement("div");
  rows.className = "threshold-group-rows";
  if (groupsRequired !== null) table.append(groupsRequired);
  table.append(header, rows);

  const add = document.createElement("button");
  add.type = "button";
  add.className = "secondary compact threshold-group-add";
  add.textContent = "Add group";

  const synchronizeRows = (): void => {
    const groupRows = [...rows.querySelectorAll<HTMLElement>("[data-threshold-group-row]")];
    header.hidden = groupRows.length === 0;
    add.disabled = groupRows.length >= SSKR_GROUP_PARAMETERS.maximumGroups;
    groupRows.forEach((row, index) => {
      const ordinal = index + 1;
      requiredWithin<HTMLElement>(row, "[data-group-name]").textContent = `Group ${ordinal}`;
      requiredWithin<HTMLInputElement>(row, "[data-group-threshold]").setAttribute(
        "aria-label",
        `Group ${ordinal} shares required`,
      );
      requiredWithin<HTMLInputElement>(row, "[data-group-count]").setAttribute(
        "aria-label",
        `Group ${ordinal} shares created`,
      );
      const remove = requiredWithin<HTMLButtonElement>(row, "[data-remove-threshold-group]");
      remove.setAttribute("aria-label", `Remove group ${ordinal}`);
      remove.disabled = groupRows.length <= options.minimumRows;
    });
  };
  const appendRow = (spec: ThresholdGroupSpec): void => {
    const row = document.createElement("div");
    row.className = "threshold-group-row";
    row.dataset.thresholdGroupRow = "";
    const name = document.createElement("span");
    name.className = "threshold-group-name";
    name.dataset.groupName = "";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary compact";
    remove.dataset.removeThresholdGroup = "";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      row.remove();
      synchronizeRows();
      changed();
    });
    row.append(
      name,
      groupNumberInput(spec.threshold, "groupThreshold"),
      groupNumberInput(spec.count, "groupCount"),
      remove,
    );
    rows.append(row);
    synchronizeRows();
  };

  add.addEventListener("click", () => {
    appendRow(NEW_GROUP_SPEC);
    changed();
  });
  container.replaceChildren(table, add);
  for (const spec of options.initial) appendRow(spec);
  synchronizeRows();
  return rows;
}

/** A number field with its label around it, as the inline layout shows it. */
function labelledGroupInput(
  text: string,
  value: number,
  dataName: "groupThreshold" | "groupCount",
  ariaLabel: string,
): HTMLLabelElement {
  const label = document.createElement("label");
  label.textContent = text;
  const input = groupNumberInput(value, dataName);
  input.setAttribute("aria-label", ariaLabel);
  label.append(input);
  return label;
}

/**
 * Builds the inline layout in `container`: one row per group with its two labelled fields and Remove,
 * then "Add group" with the help next to it. Returns the element that holds the group rows.
 */
function installInlineGroupRows(
  container: HTMLElement,
  options: ThresholdGroupOptions,
  changed: () => void,
): HTMLElement {
  const rows = document.createElement("div");
  rows.className = "threshold-inline-rows";
  const add = document.createElement("button");
  add.type = "button";
  add.className = "secondary compact";
  add.textContent = "Add group";

  const synchronizeRemoveButtons = (): void => {
    const buttons = [...rows.querySelectorAll<HTMLButtonElement>("[data-remove-threshold-group]")];
    for (const button of buttons) button.disabled = buttons.length <= options.minimumRows;
    add.disabled = buttons.length >= SSKR_GROUP_PARAMETERS.maximumGroups;
  };
  const appendRow = (spec: ThresholdGroupSpec): void => {
    const row = document.createElement("div");
    row.className = "threshold-inline-row";
    row.dataset.thresholdGroupRow = "";
    const ordinal = rows.childElementCount + 1;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary compact";
    remove.dataset.removeThresholdGroup = "";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove group ${ordinal}`);
    remove.addEventListener("click", () => {
      row.remove();
      synchronizeRemoveButtons();
      changed();
    });
    row.append(
      labelledGroupInput(
        "Shares required",
        spec.threshold,
        "groupThreshold",
        `Group ${ordinal} shares required`,
      ),
      labelledGroupInput(
        "Shares created",
        spec.count,
        "groupCount",
        `Group ${ordinal} shares created`,
      ),
      remove,
    );
    rows.append(row);
    synchronizeRemoveButtons();
  };

  const addRow = document.createElement("div");
  addRow.className = "threshold-inline-add-row";
  // The group help is written in the page beside the editor (index.html; help-links.test.mjs
  // renders it there); in this layout it follows Add group. A synthetic test page has none.
  const help = container.parentElement?.querySelector<HTMLDetailsElement>(
    ":scope > .threshold-group-help",
  );
  addRow.append(add, ...(help ? [help] : []));
  add.addEventListener("click", () => {
    appendRow(NEW_GROUP_SPEC);
    changed();
  });
  container.replaceChildren(rows, addRow);
  for (const spec of options.initial) appendRow(spec);
  synchronizeRemoveButtons();
  return rows;
}

function requiredWithin<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (element === null) throw new Error(`Recovery workspace is missing ${selector}.`);
  return element;
}

function setTab(
  buttons: readonly HTMLButtonElement[],
  panels: readonly HTMLElement[],
  selected: number,
): void {
  buttons.forEach((button, index) => {
    const active = index === selected;
    markTab(button, active);
    const panel = panels[index];
    if (panel !== undefined) panel.hidden = !active;
  });
}

/**
 * The operation tabs of a recovery panel: each button shows its panel and hides the others.
 * @help deriver-recovery-operation-tabs
 */
export function installTabs(root: ParentNode, buttonSelector: string, panelSelector: string): void {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>(buttonSelector)];
  const panels = [...root.querySelectorAll<HTMLElement>(panelSelector)];
  buttons.forEach((button, index) => {
    button.addEventListener("click", () => {
      if (!button.disabled) setTab(buttons, panels, index);
    });
    button.addEventListener("keydown", (event) => {
      if (button.disabled || !isTabKey(event.key)) return;
      const enabled = buttons.filter((tab) => !tab.disabled);
      const next = tabIndexAfter(event.key, enabled.indexOf(button), enabled.length);
      if (next === undefined) return;
      event.preventDefault();
      const selected = defined(enabled[next]);
      setTab(buttons, panels, buttons.indexOf(selected));
      selected.focus();
    });
  });
  setTab(
    buttons,
    panels,
    buttons.findIndex((button) => !button.disabled),
  );
}

/**
 * A Show/Hide button for concealed text. A button beside the label of its field says only "Show" or
 * "Hide", because the label already names the field; `subject` then gives screen readers the full action,
 * such as "Show container".
 * @help deriver-recovery-secret-toggles
 */
export function installSecretToggle(
  buttonSelector: string,
  targetSelector: string,
  revealLabel: string,
  hideLabel: string,
  subject?: string,
): void {
  new RecoverySecretToggle(required<HTMLButtonElement>(buttonSelector), targetSelector, {
    reveal: revealLabel,
    hide: hideLabel,
    subject,
  });
}

/** Compatibility installer for each recovery feature's source diagnostic. */
export const installMnemonicSourceDiagnostic = RecoveryMnemonicDiagnostic.install.bind(
  RecoveryMnemonicDiagnostic,
);

const createSeedDiagnosticElement = RecoveryMnemonicDiagnostic.create.bind(
  RecoveryMnemonicDiagnostic,
);
const updateMnemonicDiagnostic = RecoveryMnemonicDiagnostic.render.bind(RecoveryMnemonicDiagnostic);

/** What leads from codes shown apart to the same codes joined, as MnemoCode's command line says. */
export const JOINED_CODES_CAPTION = "Joined, for copying:";

/**
 * Codes that their form writes joined, such as MnemoCode's Unicode codes, shown apart and separated
 * by spaces, so that a person sees where each code ends and which one to mark with ? (MnemoCode,
 * owner 2026-10-13); then the caption that leads to the joined text, which the caller shows next.
 * Concealed like that text; returns the codes' element for the caller's Show button.
 */
export function appendApartCodes(container: HTMLElement, codes: readonly string[]): HTMLElement {
  const view = paragraph(codes.join(" "), `concealed ${APART_CODES}`);
  container.append(view, paragraph(JOINED_CODES_CAPTION, "field-note"));
  return view;
}

/**
 * Everything that a Show button of `result` reveals: the cards' texts and the codes shown apart
 * beside them (appendApartCodes), which carry a class of their own so that a reader of the cards'
 * texts gets the texts alone.
 */
export function shownTextsIn(result: string): string {
  return `${result} .share-secret, ${result} .${APART_CODES}`;
}

/**
 * Shows each share or record as a concealed card with Copy and QR. Returns the row of buttons that
 * follows the cards, so that a caller can add its own button there instead of on a line of its own:
 * with several cards it is a row holding "Copy all"; with one card, whose Copy already copies
 * everything, it is that card's own row. A card with codes in `apart` shows them apart above its
 * joined text (appendApartCodes); its Show button then needs shownTextsIn. With `qr` false the
 * cards offer no QR code, where the result shows its QR codes apart.
 * @help deriver-recovery-share-cards
 */
export function renderSensitiveShares(
  container: HTMLElement,
  shares: readonly string[],
  copy: (value: string) => Promise<void>,
  labels: readonly string[] = [],
  apart: readonly (readonly string[] | undefined)[] = [],
  current: () => boolean = () => true,
  { qr = true }: { readonly qr?: boolean } = {},
): HTMLElement {
  let lastActions: HTMLElement | undefined;
  const revealedCards: (() => boolean)[] = [];
  shares.forEach((share, index) => {
    const card = document.createElement("article");
    const title = document.createElement("strong");
    const label = labels[index] ?? `Share ${index + 1}`;
    title.textContent = label;
    card.append(title);
    const codes = apart[index];
    if (codes !== undefined) appendApartCodes(card, codes);
    const text = document.createElement("p");
    text.className = "concealed share-secret";
    text.textContent = share;
    const revealed = (): boolean =>
      card.isConnected && current() && !text.classList.contains("concealed");
    revealedCards.push(revealed);
    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.className = "secret-action compact secret-copy-action";
    copyButton.textContent = "Copy";
    copyButton.setAttribute("aria-label", `Copy ${label.toLowerCase()}`);
    copyButton.disabled = true;
    copyButton.addEventListener("click", () => {
      if (revealed()) void CopyFeedback.after(copyButton, copy(share));
    });
    const actions = document.createElement("div");
    actions.className = "share-secret-actions";
    actions.append(copyButton);
    // A MnemoCode backup's QR codes are its own block, made as Encode's QR choice says.
    if (qr) {
      const action = createQrAction(document, share, label.toLowerCase(), share, {
        heading: `${label} QR`,
        description: "Sensitive payload:",
        ecc: "M",
        current: revealed,
      });
      action.classList.add("share-qr-action");
      actions.append(action);
    }
    card.append(text, actions);
    container.append(card);
    lastActions = actions;
  });
  const reset = (): void => {
    container
      .closest<HTMLElement>(RecoverySecretToggle.SCOPE)
      ?.dispatchEvent(new CustomEvent("secret-content-reset"));
  };
  if (shares.length === 1 && lastActions !== undefined) {
    reset();
    return lastActions;
  }
  const copyAll = document.createElement("button");
  copyAll.type = "button";
  copyAll.className = "secret-action compact secret-copy-action";
  copyAll.textContent = "Copy all";
  copyAll.setAttribute("aria-label", labels.length > 0 ? "Copy all records" : "Copy all shares");
  copyAll.disabled = true;
  copyAll.addEventListener("click", () => {
    if (footer.isConnected && current() && revealedCards.every((revealed) => revealed()))
      void CopyFeedback.after(copyAll, copy(shares.join("\n")));
  });
  const footer = document.createElement("div");
  footer.className = "share-secret-actions";
  footer.append(copyAll);
  container.append(footer);
  reset();
  return footer;
}

/**
 * A recovered phrase, concealed until shown, with Copy (left out when `copy` is undefined, for a
 * phrase that must not reach the clipboard), Use in Generate & Derive and the Seed Diagnostic.
 * @help deriver-recovery-restored-phrase
 */
export function renderRecoveredMnemonic(
  container: HTMLElement,
  mnemonic: string,
  copy: ((value: string) => Promise<void>) | undefined,
  useInDeriver: (mnemonic: string) => void,
  mnemonicToSeed: (mnemonic: string, passphrase: string) => Uint8Array,
  diagnosticPassphrase = "",
  current: () => boolean = () => true,
): void {
  const diagnostic = createSeedDiagnosticElement();
  diagnostic.hidden = true;
  const updateDiagnostic = (revealed: boolean): void => {
    if (!revealed) {
      diagnostic.hidden = true;
      SeedDiagnosticView.clear(diagnostic);
      return;
    }
    updateMnemonicDiagnostic(
      diagnostic,
      mnemonic,
      diagnosticPassphrase,
      true,
      mnemonicToSeed,
      current,
    );
    diagnostic.hidden = false;
  };
  renderRecoveredSecret(
    container,
    mnemonic,
    { reveal: "Show phrase", hide: "Hide phrase", copy: "Copy phrase" },
    copy,
    undefined,
    () => useInDeriver(mnemonic),
    updateDiagnostic,
    current,
  );
  container.append(diagnostic);
}

export function renderRecoveredMnemonicBundle(
  container: HTMLElement,
  mnemonic: string,
  bip39Passphrase: string | undefined,
  copy: (value: string) => Promise<void>,
  useInDeriver: (mnemonic: string, passphrase?: string) => void,
  mnemonicToSeed: (mnemonic: string, passphrase: string) => Uint8Array,
): void {
  renderRecoveredMnemonic(
    container,
    mnemonic,
    copy,
    (value) => useInDeriver(value, bip39Passphrase),
    mnemonicToSeed,
    bip39Passphrase ?? "",
  );
  if (bip39Passphrase !== undefined) {
    renderRecoveredSecret(
      container,
      bip39Passphrase,
      {
        reveal: "Show passphrase",
        hide: "Hide passphrase",
        copy: "Copy passphrase",
      },
      copy,
      "This passphrase was stored inside the encrypted Seed Envelope content.",
    );
  }
}

export function renderRecoveredSeed(
  container: HTMLElement,
  seed: Uint8Array,
  copy: (value: string) => Promise<void>,
): void {
  renderRecoveredSecret(
    container,
    bytesToHex(seed),
    { reveal: "Show seed", hide: "Hide seed", copy: "Copy seed" },
    copy,
    "Raw BIP32 master seed in hexadecimal. This is not the original BIP39 phrase.",
  );
}

/** Words a reader wrote out from the user's entry, concealed like the entry, for checking before use. */
export function renderReadBackWords(
  container: HTMLElement,
  words: string,
  note: string,
  copy: (value: string) => Promise<void>,
): void {
  renderRecoveredSecret(
    container,
    words,
    { reveal: "Show words", hide: "Hide words", copy: "Copy words" },
    copy,
    note,
  );
}

export function renderRecoveredSecret(
  container: HTMLElement,
  value: string,
  labels: Readonly<{ reveal: string; hide: string; copy: string; copyText?: string }>,
  copy: ((value: string) => Promise<void>) | undefined,
  note?: string,
  useInDeriver?: () => void,
  onVisibilityChange?: (revealed: boolean) => void,
  current: () => boolean = () => true,
): void {
  const output = document.createElement("textarea");
  output.rows = 4;
  output.readOnly = true;
  // RenderedSecrets empties the field when the result is retired, not only detaches it.
  output.className = `${RECOVERED_SECRET} concealed`;
  output.value = value;
  const reveal = document.createElement("button");
  reveal.type = "button";
  reveal.className = "danger-outline compact";
  reveal.textContent = labels.reveal;
  reveal.setAttribute("aria-pressed", "false");
  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.className = "secret-action compact";
  copyButton.textContent = labels.copyText ?? "Copy";
  copyButton.setAttribute("aria-label", labels.copy);
  copyButton.disabled = true;
  const actions = document.createElement("div");
  actions.className = "actions recovered-secret-actions";
  actions.append(reveal);
  if (copy !== undefined) actions.append(copyButton);
  if (useInDeriver !== undefined) {
    const useButton = document.createElement("button");
    useButton.type = "button";
    useButton.className = "secondary compact";
    useButton.textContent = "Use in Generate & Derive";
    useButton.addEventListener("click", () => {
      if (current()) useInDeriver();
    });
    actions.append(useButton);
  }
  const setVisible = (visible: boolean): void => {
    output.classList.toggle("concealed", !visible);
    reveal.textContent = visible ? labels.hide : labels.reveal;
    reveal.setAttribute("aria-pressed", String(visible));
    copyButton.disabled = !visible;
    onVisibilityChange?.(visible);
  };
  reveal.addEventListener("click", () => {
    if (current()) setVisible(output.classList.contains("concealed"));
  });
  RecoverySecretLifecycle.register(reveal, () => setVisible(false));
  copyButton.addEventListener("click", () => {
    if (current() && !copyButton.disabled && copy !== undefined)
      void CopyFeedback.after(copyButton, copy(value));
  });
  container.append(output, actions);
  if (note !== undefined) {
    const warning = document.createElement("p");
    warning.className = "field-note";
    warning.textContent = note;
    container.append(warning);
  }
}

/** A MnemoCode record, as a field opens it from a file. */
export const RECORD_FILE_IMPORT = {
  label: "Open a record file",
  accept: ".mnc,.txt,text/plain",
} as const;
/** A complete or marked English phrase is private text, not an encoded-record header. */
export const PHRASE_FILE_IMPORT = {
  label: "Open a phrase text file",
  accept: ".txt,text/plain",
} as const;
/** Shares or records in several QR images, one a share, read into one field. */
export const QR_IMAGES_IMPORT = { label: "Import QR images", multiple: true } as const;
/** Repeated share files accumulate line-oriented records, as repeatable CLI share-file options do. */
export const SHARES_FILE_IMPORT = {
  label: "Add a shares file",
  accept: ".txt,text/plain",
  append: true,
} as const;

/**
 * Lets `field` be filled from a text file of the kind `file` names and, with `qr`, from QR images,
 * each refusal said on `say`. The file's button is put first: each button goes right after the
 * field, so that the QR button then comes first.
 * @help deriver-recovery-qr-import
 */
export function installFieldImports(
  field: HTMLTextAreaElement,
  say: (message: string) => void,
  options: {
    readonly file?: TextFileImportOptions;
    readonly qr?: {
      readonly label?: string;
      readonly multiple?: boolean;
      readonly onDecoded?: (decoded: DecodedQrImage) => string;
      readonly readHidden?: HiddenQrReader;
    };
  },
): void {
  const { file, qr } = options;
  if (file !== undefined)
    markFieldImport(field, () => installTextFileImport(document, field, { ...file, onError: say }));
  if (qr !== undefined)
    markFieldImport(field, () =>
      installQrImageImport(document, field, {
        onDecoded: (decoded) => qrText(decoded).trim(),
        ...qr,
        onError: say,
      }),
    );
  rowFieldImports(field);
}

/**
 * Puts the import buttons that follow `field`, each with the name of its chosen file, side by side
 * in one row, instead of one under the other in the field's grid.
 */
function rowFieldImports(field: HTMLTextAreaElement): void {
  const row = document.createElement("div");
  row.className = "field-imports";
  let node = field.nextElementSibling;
  while (node?.matches("label.file-choice, .file-choice-name") === true) {
    const next = node.nextElementSibling;
    row.append(node);
    node = next;
  }
  if (row.childElementCount > 0) field.after(row);
}

/**
 * Installs an import and marks the chooser that it puts right after `field`. A browser sends a
 * chosen file's `change` on to the field's section only after the import has said a refusal, such
 * as "Choose a PNG…". The import's own `input` on the field is the edit, so the section's
 * InputRevision leaves the chooser's events alone and the refusal stays shown (R64 L-1). Only an
 * element the import put there is marked, never a field that already followed.
 */
function markFieldImport(field: HTMLTextAreaElement, install: () => void): void {
  const before = field.nextElementSibling;
  install();
  const chooser = field.nextElementSibling;
  if (chooser !== before) chooser?.setAttribute("data-field-import", "");
}
