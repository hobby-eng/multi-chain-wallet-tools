// What the MnemoCode panel shows: records, palettes, recovered phrases and candidate lists. Plain
// functions, since each only turns a result into elements.
import {
  MNEMOCODE_VERSION,
  type MnemoCodeFormat,
  type MnemoCodeMode,
  type MnemoCodeSwatch,
} from "@ckd/recovery-backup/mnemocode.js";
import {
  LAST_WORD_TEXTS,
  Masking,
  PHRASE_WORDS,
  foundAmongOthers,
  phrasesWithoutLastWord,
} from "@ckd/recovery-backup/mnemocode-facts.js";
import {
  paragraph,
  renderRecoveredSecret,
  renderSensitiveShares,
} from "./recovery-workspace-shared.js";
import { defined } from "@ckd/core/defined.js";
import { RenderedSecrets } from "./secrets.js";
import {
  MNEMOCODE_FINGERPRINT_NOTICE,
  MNEMOCODE_FINGERPRINT_EXPLANATION,
} from "./recovery-mnemocode-help.js";

export function appendMetadata(
  container: HTMLElement,
  mode: MnemoCodeMode,
  format: MnemoCodeFormat,
): void {
  const metadata = document.createElement("p");
  metadata.className = "field-note";
  metadata.textContent = `MnemoCode ${MNEMOCODE_VERSION} · mode ${mode} · ${formatLabel(format)}. Dates are not stored in the record.`;
  container.append(metadata);
}

export function formatLabel(format: MnemoCodeFormat): string {
  switch (format) {
    case "english":
      return "English BIP39 words";
    case "indexes":
      return "BIP39 word numbers (1–2048)";
    case "unicode":
      return "mapped Unicode code points";
    case "colors":
      return "#RRGGBB colors";
    case "colors-unicode":
      return "color Unicode code points";
  }
}

export function mncFileName(mode: MnemoCodeMode, format: MnemoCodeFormat): string {
  return `mnemocode-${MNEMOCODE_VERSION}-${mode}-${format}.mnc`;
}

/** The colours of a backup written in colours, each labelled with its code in the chosen form. */
export function appendPalette(container: HTMLElement, swatches: readonly MnemoCodeSwatch[]): void {
  const palette = document.createElement("div");
  palette.className = "mnemocode-palette concealed share-secret";
  palette.setAttribute("aria-label", "The colours of the codes");
  const shown: [HTMLElement, string][] = [];
  for (const { color, label } of swatches) {
    const swatch = document.createElement("div");
    swatch.className = "mnemocode-swatch";
    const reference = document.createElement("code");
    // The labels and the colours are the codes: on the page only while shown (AUD-035-SEC001).
    new RenderedSecrets(reference, label, false);
    swatch.append(reference);
    palette.append(swatch);
    shown.push([swatch, color]);
  }
  RenderedSecrets.presentWith(palette, (revealed) => {
    for (const [swatch, color] of shown)
      if (revealed) swatch.style.setProperty("--mnemocode-color", color);
      else swatch.style.removeProperty("--mnemocode-color");
  });
  container.append(palette);
}

interface ConcealedText {
  readonly value: string;
  readonly rows: number;
  /** What the text is, for the button labels: "Show <subject>" and "Hide <subject>". */
  readonly subject: string;
  readonly copyLabel: string;
  readonly extraClass?: string;
  readonly copy: (value: string) => Promise<void>;
  readonly current?: () => boolean;
}

/** A read-only text that stays concealed until it is revealed; it can be copied only while revealed. */
function concealedText({
  value,
  rows,
  subject,
  copyLabel,
  extraClass,
  copy,
  current,
}: ConcealedText): HTMLElement[] {
  // Keep MnemoCode's presentation while the shared owner handles reveal, Copy and concealment.
  const container = document.createElement("div");
  renderRecoveredSecret(
    container,
    value,
    { subject, copy: `${copyLabel} ${subject}`, copyText: copyLabel },
    copy,
    undefined,
    undefined,
    undefined,
    current,
  );
  const output = container.querySelector<HTMLTextAreaElement>("textarea");
  if (output === null) throw new Error("The concealed text has no field.");
  output.rows = rows;
  if (extraClass !== undefined) output.classList.add(extraClass);
  return [...container.children] as HTMLElement[];
}

/** A warning box above a recovered result; its text says why the result needs care. */
function warningCallout(text = ""): HTMLDivElement {
  const warning = document.createElement("div");
  warning.className = "warning-callout";
  warning.textContent = text;
  return warning;
}

export function renderInvalidMnemonic(
  container: HTMLElement,
  mnemonic: string,
  copy: (value: string) => Promise<void>,
  current: () => boolean = () => true,
): void {
  const warning = warningCallout(
    "The recovered phrase has an invalid BIP39 checksum. Check the dates and the codes before using it.",
  );
  container.append(
    warning,
    ...concealedText({
      value: mnemonic,
      rows: 4,
      subject: "phrase",
      copyLabel: "Copy",
      copy,
      current,
    }),
  );
}

/**
 * Where the checksum failed, the shorter phrases that the first codes give with a valid checksum,
 * each by its fingerprint and never by its words, as MnemoCode's decode lists them: codes typed
 * from printed cards end with decoys, which the word count leaves out.
 */
export function renderShorterPhrases(
  container: HTMLElement,
  shorter: readonly { readonly words: number; readonly fingerprint: string }[],
): void {
  if (shorter.length === 0) return;
  const listed = shorter
    .map(({ words, fingerprint }) => `${words} words, fingerprint ${fingerprint}`)
    .join("; ");
  container.append(
    warningCallout(
      `The first codes give a phrase with a valid checksum: ${listed}. Printed cards end with ` +
        `codes that belong to nothing; choose how many words the seed phrase has (${defined(shorter[0]).words}).`,
    ),
    paragraph(MNEMOCODE_FINGERPRINT_EXPLANATION, "field-note"),
  );
}

/**
 * The phrases that Original Seedshift codes give without the last word Encode named, each with its
 * fingerprint, as MnemoCode's decode lists them: the phrases concealed, the fingerprints open,
 * since they do not reveal a phrase, with a field that finds the phrase of the wallet's fingerprint.
 */
export function renderLastWordCandidates(
  container: HTMLElement,
  candidates: readonly string[],
  fingerprints: readonly string[],
  copy: (value: string) => Promise<void>,
  current: () => boolean = () => true,
): void {
  const warning = warningCallout(phrasesWithoutLastWord(candidates.length));
  const list = document.createElement("p");
  list.className = "field-note mnemocode-candidate-fingerprints";
  list.textContent = `Fingerprints (empty BIP39 passphrase): ${fingerprints
    .map((fingerprint, index) => `${index + 1} ${fingerprint}`)
    .join(" · ")}. ${MNEMOCODE_FINGERPRINT_NOTICE}`;
  const label = document.createElement("label");
  label.textContent = "Your wallet's fingerprint, to find its candidate";
  const lookup = document.createElement("input");
  lookup.type = "text";
  lookup.autocomplete = "off";
  lookup.placeholder = "73c5da0a";
  label.append(lookup);
  const found = document.createElement("p");
  found.className = "field-note";
  found.setAttribute("role", "status");
  lookup.addEventListener("input", () => {
    const wanted = lookup.value.trim().toLowerCase();
    const matches = fingerprints.flatMap((fingerprint, index) =>
      fingerprint === wanted ? [index + 1] : [],
    );
    found.textContent =
      wanted === ""
        ? ""
        : matches.length === 0
          ? "No candidate has this fingerprint."
          : `Candidate ${matches.join(", ")} has this fingerprint.`;
  });
  container.append(
    warning,
    ...concealedText({
      value: candidates
        .map((candidate, index) => `${index + 1}\t${candidate}\t${fingerprints[index]}`)
        .join("\n"),
      rows: Math.min(12, Math.max(5, candidates.length)),
      subject: "candidates",
      copyLabel: "Copy all",
      copy,
      current,
    }),
    list,
    label,
    found,
  );
}

/**
 * Codes marked with ? that the search found, as MnemoCode's decode reports them: which codes were
 * filled in, the codes whole (concealed, since codes without Seedshift are the phrase), the dates
 * found, what the wallet check said of the match (such as a fingerprint's warning, AUD-037-SEC004),
 * and the advice to correct the written copy; where other sets of codes and dates give the same
 * phrase, the warning that those found are one of them (foundAmongOthers) instead.
 */
export function renderFoundCodes(
  container: HTMLElement,
  found: {
    readonly places: string;
    readonly codes: string;
    readonly foundDates?: string;
    readonly others?: number;
    readonly warning?: string;
  },
  correct: string,
  copy: (value: string) => Promise<void>,
  current: () => boolean = () => true,
): void {
  container.append(
    paragraph(`${found.places} found:`, "field-note"),
    ...concealedText({
      value: found.codes,
      rows: 3,
      subject: "codes",
      copyLabel: "Copy",
      copy,
      current,
    }),
    ...(found.foundDates === undefined
      ? []
      : [paragraph(`Dates found: ${found.foundDates}`, "field-note")]),
    ...(found.warning === undefined ? [] : [paragraph(found.warning, "field-note")]),
    found.others === undefined
      ? paragraph(correct, "field-note")
      : paragraph(foundAmongOthers(found.others), "warning-callout"),
  );
}

/** Every candidate of codes marked with ?, one per line as MnemoCode prints them, concealed. */
export function renderMissingCodesList(
  container: HTMLElement,
  rows: readonly {
    readonly codes: string;
    readonly phrase: string;
    readonly fingerprint: string;
  }[],
  explanation: string,
  copy: (value: string) => Promise<void>,
  current: () => boolean = () => true,
): void {
  container.append(
    paragraph(`${rows.length} candidate${rows.length === 1 ? "" : "s"}.`, "field-note"),
    ...(rows.length === 0 ? [] : [paragraph(MNEMOCODE_FINGERPRINT_EXPLANATION, "field-note")]),
    ...concealedText({
      value: rows
        .map(
          ({ codes, phrase, fingerprint }, index) =>
            `${index + 1}\t${codes}\t${phrase}\t${fingerprint}`,
        )
        .join("\n"),
      rows: Math.min(12, Math.max(4, rows.length)),
      subject: "candidates",
      copyLabel: "Copy all",
      copy,
      current,
    }),
    paragraph(explanation, "field-note"),
  );
}

/**
 * The Original Seedshift's last word that the person remembers, as MnemoCode's encode names it:
 * concealed with the record it belongs to, and the reason in a warning. Nothing for another mode.
 */
export function appendRememberedWord(
  container: HTMLElement,
  word: string | undefined,
  copy: (value: string) => Promise<void>,
  current: () => boolean,
): void {
  if (word === undefined) return;
  renderSensitiveShares(container, [word], copy, [LAST_WORD_TEXTS.label], [], current, {
    qr: false,
  });
  container.append(warningCallout(LAST_WORD_TEXTS.remember));
}

/**
 * The fingerprints of a new record, in MnemoCode's words (PHRASE_WORDS): the short line of the
 * phrase's and the encoded words' fingerprints, and what they are, for its "?". The encoded one
 * lets Decode catch a miscopied code before anything else is computed; with Seedshift it is that of
 * the masked phrase (decoy), which no wallet check matches.
 */
export function encodeFingerprints(
  mode: MnemoCodeMode,
  original: string,
  encoded: string | undefined,
): { readonly line: string; readonly note: string } {
  const masking = Masking.of(mode);
  const line = `Original ${original}${encoded === undefined ? "" : ` · Encoded ${encoded}`}`;
  const note =
    encoded === undefined
      ? `${PHRASE_WORDS.originalFingerprint} ${original}. The encoded words fail the BIP39 checksum, so they have no ` +
        "fingerprint. It is a BIP32 master key fingerprint for an empty BIP39 passphrase. " +
        MNEMOCODE_FINGERPRINT_NOTICE
      : `${PHRASE_WORDS.originalFingerprint} ${original} · ${masking.encodedFingerprintLabel} ${encoded}.` +
        (masking.masked ? ` ${PHRASE_WORDS.fingerprintRoles}` : "") +
        ` Both are BIP32 master key fingerprints for an empty BIP39 passphrase. ${MNEMOCODE_FINGERPRINT_NOTICE} ` +
        "Note the encoded one with the record: Decode shows the fingerprint of the codes you type, so a " +
        "miscopied code is caught at once.";
  return { line, note };
}

/** The fingerprint of a recovered phrase, shown without the phrase so that it can be compared at once. */
export function appendRecoveredFingerprint(container: HTMLElement, fingerprint: string): void {
  container.append(
    paragraph(
      `Phrase: ${PHRASE_WORDS.original}. ${PHRASE_WORDS.originalFingerprint} ${fingerprint} (BIP32 ` +
        `master key fingerprint for an empty BIP39 passphrase). ${MNEMOCODE_FINGERPRINT_NOTICE} Compare it with your wallet's.`,
      "field-note",
    ),
  );
}
