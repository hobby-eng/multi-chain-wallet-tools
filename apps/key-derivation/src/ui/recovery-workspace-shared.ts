import { CopyFeedback } from "@ckd/ui/copy-feedback.js";
import { requireQueryElement } from "@ckd/ui/dom.js";
import { SecretToggle, type SecretToggleWording } from "@ckd/ui/secret-toggle.js";
import { RecoverySecretToggle } from "./recovery-secret-toggle.js";
import { isOneLinePassphrase } from "./deriver-passphrase.js";
import { textLines } from "@ckd/core/text-lines.js";
import { IntegerInput } from "@ckd/core/validation.js";
import type { CoinRegistry, PhraseSeedReaders } from "@ckd/coins/registry-base.js";
import type { WalletMatcherTargetDetector } from "@ckd/recovery/matcher-types.js";
import type { RecoveryJobGate } from "./recovery-job-gate.js";
import type { RecoverySourceReference, RecoverySourceTarget } from "./recovery-source-link.js";
import { bytesToHex } from "@noble/hashes/utils.js";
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
import { APART_CODES, RECOVERED_SECRET, RenderedSecrets } from "./secrets.js";
import { ordinaryShareQrs, type ShareQrSource } from "./recovery-share-qr.js";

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

/** The element of the page at `selector`; a missing one is a broken template. */
export function required<T extends Element>(selector: string): T {
  return requireQueryElement<T>(document, selector, "Recovery workspace");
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

/** The whole number typed in `input`, by the one rule of every typed number (IntegerInput). */
export function integer(
  input: HTMLInputElement,
  label: string,
  minimum: number,
  maximum: number,
): number {
  return IntegerInput.parse(input.value, label, minimum, maximum);
}

export function lines(value: string, preserveEmpty = false): string[] {
  const result = textLines(value);
  return preserveEmpty ? result : result.map((line) => line.trim()).filter(Boolean);
}

/**
 * A Show/Hide button for concealed text. A button beside the label of its field says only "Show" or
 * "Hide" (`short`), because the label already names the field; screen readers then hear the full
 * action, such as "Show container".
 * @help deriver-recovery-secret-toggles
 */
export function installSecretToggle(
  buttonSelector: string,
  targetSelector: string,
  wording: SecretToggleWording,
): void {
  new RecoverySecretToggle(required<HTMLButtonElement>(buttonSelector), targetSelector, wording);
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
 * by spaces, so that a person sees where each code ends and which one to mark with ? (as MnemoCode
 * shows them); then the caption that leads to the joined text, which the caller shows next.
 * Concealed like that text; returns the codes' element for the caller's Show button.
 */
export function appendApartCodes(container: HTMLElement, codes: readonly string[]): HTMLElement {
  const view = RenderedSecrets.paragraph(codes.join(" "), APART_CODES);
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
 * Shows each share or record as a concealed card with its QR code, Copy and Save PNG. Returns the row of buttons that
 * follows the cards, so that a caller can add its own button there instead of on a line of its own:
 * with several cards it is a row holding "Copy all"; with one card, whose Copy already copies
 * everything, it is that card's own row. A card with codes in `apart` shows them apart above its
 * joined text (appendApartCodes); its Show button then needs shownTextsIn. The QR code shows
 * beside the text and is concealed with it; `qr` names where it comes from, the share's own QR
 * by default or its decoy QR, and false leaves it out where the result shows its QR codes apart.
 * @help deriver-recovery-share-cards
 */
export function renderSensitiveShares(
  container: HTMLElement,
  shares: readonly string[],
  copy: (value: string) => Promise<void>,
  labels: readonly string[] = [],
  apart: readonly (readonly string[] | undefined)[] = [],
  current: () => boolean = () => true,
  { qr = true }: { readonly qr?: boolean | ShareQrSource } = {},
): HTMLElement {
  const source = qr === true ? ordinaryShareQrs(shares) : qr === false ? undefined : qr;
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
    const text = RenderedSecrets.paragraph(share, "share-secret");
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
      if (revealed()) void CopyFeedback.attempt(copyButton, copy(share));
    });
    const actions = document.createElement("div");
    actions.className = "share-secret-actions";
    actions.append(copyButton);
    // The QR code holds what the text holds: shown and saved only while the text is.
    const image = source?.image(index, label);
    const tooLong =
      source !== undefined && image === undefined
        ? paragraph("Too long for one QR code: keep the text.", "field-note")
        : undefined;
    if (source !== undefined && image !== undefined) {
      const save = document.createElement("button");
      save.type = "button";
      save.className = "secret-action compact secret-copy-action";
      save.textContent = "Save PNG";
      save.setAttribute("aria-label", `Save the QR code of ${label.toLowerCase()} as PNG`);
      save.disabled = true;
      // Leaving the page wipes the image (QrActionLifecycle), which also ends a save still drawing.
      const saving = (): boolean => revealed() && image.element.isConnected;
      save.addEventListener("click", () => {
        if (!saving()) return;
        save.textContent = "Save PNG";
        save.removeAttribute("title");
        source.save(index, label, saving).catch(() => {
          if (!card.isConnected) return;
          save.textContent = "Save failed";
          save.title = "The browser could not make the PNG.";
        });
      });
      actions.append(save);
    }
    card.append(
      text,
      ...(image === undefined ? [] : [image.element]),
      ...(tooLong === undefined ? [] : [tooLong]),
      actions,
    );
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
      void CopyFeedback.attempt(copyAll, copy(shares.join("\n")));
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
 * phrase that must not reach the clipboard), Use in Generate & Derive (left out when `useInDeriver`
 * is undefined) and the Seed Diagnostic.
 * @help deriver-recovery-restored-phrase
 */
export function renderRecoveredMnemonic(
  container: HTMLElement,
  mnemonic: string,
  copy: ((value: string) => Promise<void>) | undefined,
  useInDeriver: ((mnemonic: string) => void) | undefined,
  mnemonicToSeed: (mnemonic: string, passphrase: string) => Uint8Array,
  diagnosticPassphrase = "",
  current: () => boolean = () => true,
): void {
  const diagnostic = createSeedDiagnosticElement();
  diagnostic.hidden = true;
  const updateDiagnostic = (revealed: boolean, phrase: string | undefined): void => {
    if (!revealed || phrase === undefined) {
      diagnostic.hidden = true;
      SeedDiagnosticView.clear(diagnostic);
      return;
    }
    updateMnemonicDiagnostic(
      diagnostic,
      phrase,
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
    { subject: "phrase", copy: "Copy phrase" },
    copy,
    undefined,
    useInDeriver,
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
  // An envelope made elsewhere may hold a passphrase with a line break, which Generate & Derive's
  // one-line field cannot take unchanged: the phrase is then not offered there (AUD-039-API001).
  const offered = bip39Passphrase === undefined || isOneLinePassphrase(bip39Passphrase);
  renderRecoveredMnemonic(
    container,
    mnemonic,
    copy,
    offered ? (value) => useInDeriver(value, bip39Passphrase) : undefined,
    mnemonicToSeed,
    bip39Passphrase ?? "",
  );
  if (bip39Passphrase !== undefined) {
    renderRecoveredSecret(
      container,
      bip39Passphrase,
      { subject: "passphrase", copy: "Copy passphrase" },
      copy,
      "This passphrase was stored inside the encrypted Seed Envelope content." +
        (offered
          ? ""
          : " It contains a line break, and Generate & Derive takes a passphrase on one line, so " +
            "the phrase is not offered there."),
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
    { subject: "seed", copy: "Copy seed" },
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
  renderRecoveredSecret(container, words, { subject: "words", copy: "Copy words" }, copy, note);
}

/**
 * A recovered secret's field, concealed until Show, with its actions. Each action reads the text
 * from the field's owner when it runs, and only while the result is current, still in the page and
 * not retired: a Copy, Use or Show button that someone kept after Clear acts on nothing
 * (AUD-037-SEC004). `useInDeriver` and `onVisibilityChange` get the text the same way.
 */
export function renderRecoveredSecret(
  container: HTMLElement,
  value: string,
  labels: SecretToggleWording & Readonly<{ copy: string; copyText?: string }>,
  copy: ((value: string) => Promise<void>) | undefined,
  note?: string,
  useInDeriver?: (value: string) => void,
  onVisibilityChange?: (revealed: boolean, value: string | undefined) => void,
  current: () => boolean = () => true,
): void {
  const output = document.createElement("textarea");
  output.rows = 4;
  output.readOnly = true;
  // RenderedSecrets empties the field when the result is retired, not only detaches it.
  output.className = `${RECOVERED_SECRET} concealed`;
  const owner = new RenderedSecrets(output, value, false);
  /** The text, while the result is current, in the page and held; undefined otherwise. */
  const live = (): string | undefined => (current() && output.isConnected ? owner.held : undefined);
  const reveal = document.createElement("button");
  reveal.type = "button";
  reveal.className = "secret-toggle";
  SecretToggle.present(reveal, false, labels);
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
      const text = live();
      if (text !== undefined) useInDeriver(text);
    });
    actions.append(useButton);
  }
  const setVisible = (visible: boolean): void => {
    RenderedSecrets.present(output, visible);
    SecretToggle.present(reveal, visible, labels);
    copyButton.disabled = !visible;
    onVisibilityChange?.(visible, visible ? live() : undefined);
  };
  reveal.addEventListener("click", () => {
    if (live() !== undefined) setVisible(output.classList.contains("concealed"));
  });
  RecoverySecretLifecycle.register(reveal, () => setVisible(false));
  copyButton.addEventListener("click", () => {
    const text = live();
    if (text !== undefined && !copyButton.disabled && copy !== undefined)
      void CopyFeedback.attempt(copyButton, copy(text));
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
