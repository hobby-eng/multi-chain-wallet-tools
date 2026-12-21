// What the pages need to know of MnemoCode's modes and forms before they call it: their names in
// MnemoCode's order, which modes mask with dates and what a backup of each allows, how each form
// is written, and the words every result uses for the two phrases. MnemoCode's WebAssembly does
// the work and refuses what it does not take; it exports no such table, so this one follows
// MnemoCode's own (crates/mnemocode/src/modes.rs and forms.rs, docs/LIBRARY.md).
import manifest from "@ckd/mnemocode-wasm/modules.json";

/** The version of MnemoCode's WebAssembly in this page. */
export const MNEMOCODE_VERSION: string = manifest.version;

/** The modes by the names that records and MnemoCode use, in its order. */
export const MASKING_MODES = Object.freeze(["direct", "seedshift", "seedshift-legacy"] as const);
/**
 * A MnemoCode mode: `direct` encodes the phrase as it is, the two Seedshift modes mask it with
 * dates.
 */
export type MaskingMode = (typeof MASKING_MODES)[number];

/** The forms of codes, in MnemoCode's order. */
export const ENCODED_FORMATS = Object.freeze([
  "english",
  "indexes",
  "unicode",
  "colors-unicode",
  "colors",
] as const);
/** A form in which MnemoCode writes codes. */
export type EncodedFormat = (typeof ENCODED_FORMATS)[number];

/** The forms of Shamir shares, in MnemoCode's order, with their names. */
export const SHARE_FORMAT_NAMES = Object.freeze({
  ur: "Compact UR",
  words: "Bytewords",
  indexes: "BIP39 word numbers",
  unicode: "Unicode codes",
  colors: "RGB hexadecimal codes (ordered)",
  "colors-unicode": "Colors as Unicode codes",
} as const);
/** A form in which MnemoCode writes Shamir shares. */
export type ShareFormat = keyof typeof SHARE_FORMAT_NAMES;
export const SHARE_FORMATS = Object.freeze(Object.keys(SHARE_FORMAT_NAMES) as ShareFormat[]);

/** The form in which a restored backup is shown: the one its shares look like. */
export const RESTORED_FORM: Readonly<Record<ShareFormat, EncodedFormat>> = Object.freeze({
  ur: "english",
  words: "english",
  indexes: "indexes",
  unicode: "unicode",
  colors: "colors",
  "colors-unicode": "colors-unicode",
});

/** Whether `value` names one of MASKING_MODES. */
export function isMaskingMode(value: unknown): value is MaskingMode {
  return (MASKING_MODES as readonly unknown[]).includes(value);
}

/** Whether `value` names one of ENCODED_FORMATS. */
export function isEncodedFormat(value: unknown): value is EncodedFormat {
  return (ENCODED_FORMATS as readonly unknown[]).includes(value);
}

/** Whether `value` names one of SHARE_FORMATS. */
export function isShareFormat(value: unknown): value is ShareFormat {
  return typeof value === "string" && Object.hasOwn(SHARE_FORMAT_NAMES, value);
}

/** What the original seed phrase is, in every name of it below. */
const SEED_PHRASE_OF_THE_WALLET = "seed phrase, the wallet's";
const ENCODED_FINGERPRINT = "Encoded fingerprint";

/**
 * The words that every result uses for the two phrases, as MnemoCode says them: the original seed
 * phrase is the wallet's; Seedshift turns it into the masked phrase, a valid decoy that codes and
 * shares of a masked backup hold, and the dates turn it back.
 */
export const PHRASE_WORDS = Object.freeze({
  original: `the original ${SEED_PHRASE_OF_THE_WALLET}`,
  originalLabel: `Original ${SEED_PHRASE_OF_THE_WALLET}`,
  originalItself: "the original seed phrase itself",
  masked: "the masked phrase (decoy)",
  originalFingerprint: "Original fingerprint",
  encodedFingerprint: `${ENCODED_FINGERPRINT} (of the masked phrase)`,
  fingerprintRoles: "Original is the wallet itself; encoded is the masked phrase (decoy).",
  repairedMasked:
    "The repaired shares are the shares as written: they hold the masked phrase (decoy). The dates only checked them against the wallet; a restore with the same dates gives the original seed phrase.",
  repairedUnknown:
    "The repaired shares are the shares as written: they hold the phrase they were split from, the masked phrase (decoy) if Seedshift was used.",
});

interface ModeFacts {
  readonly name: string;
  readonly masked: boolean;
  readonly keepsChecksum: boolean;
  readonly namesLastWord: boolean;
  /** MnemoCode writes repair words in the modes direct and seedshift only (`repair.mode`). */
  readonly takesRepairWords: boolean;
}

const MODES: Readonly<Record<MaskingMode, ModeFacts>> = Object.freeze({
  direct: {
    name: "no Seedshift",
    masked: false,
    keepsChecksum: false,
    namesLastWord: false,
    takesRepairWords: true,
  },
  seedshift: {
    name: "MnemoCode Seedshift",
    masked: true,
    keepsChecksum: true,
    namesLastWord: false,
    takesRepairWords: true,
  },
  // MnemoCode 0.2.0 writes its codes with a last word that passes the checksum and names the word
  // the shift gave, to remember (MnemoCode's docs/LIBRARY.md); codes of the original program, whose
  // last word fails the checksum, still decode exactly.
  "seedshift-legacy": {
    name: "the Original Seedshift",
    masked: true,
    keepsChecksum: false,
    namesLastWord: true,
    takesRepairWords: false,
  },
});

/** One mode's facts; `of` gives the one value of each. */
export class Masking {
  readonly #mode: MaskingMode;
  readonly #facts: ModeFacts;

  private constructor(mode: MaskingMode) {
    this.#mode = mode;
    this.#facts = MODES[mode];
  }

  static readonly #values = new Map(MASKING_MODES.map((mode) => [mode, new Masking(mode)]));

  static of(mode: MaskingMode): Masking {
    const masking = Masking.#values.get(mode);
    if (masking === undefined) throw new Error("Unsupported Seedshift mode.");
    return masking;
  }

  get mode(): MaskingMode {
    return this.#mode;
  }

  /** Its name in a sentence: "MnemoCode Seedshift". */
  get name(): string {
    return this.#facts.name;
  }

  /** Whether it masks with dates, which are then needed to undo it. */
  get masked(): boolean {
    return this.#facts.masked;
  }

  /**
   * Whether any dates turn its codes into a valid BIP39 phrase, never into a checksum failure: the
   * Original Seedshift's may fail the checksum, as its codes of the original program do.
   */
  get keepsChecksum(): boolean {
    return this.#facts.keepsChecksum;
  }

  /**
   * Whether Encode names a last word to remember, which Decode and Restore ask for: without it,
   * codes that keep the checksum give one or two phrases.
   */
  get namesLastWord(): boolean {
    return this.#facts.namesLastWord;
  }

  /** Whether its codes may be followed by repair words: the Original Seedshift's may not. */
  get takesRepairWords(): boolean {
    return this.#facts.takesRepairWords;
  }

  /** Whether a search of forgotten date digits needs the wallet, as MnemoCode's wallet_needed says. */
  get dateSearchNeedsWallet(): boolean {
    return this.#facts.masked;
  }

  /** What its codes or shares hold, as a result says it. */
  get holds(): string {
    return this.masked ? PHRASE_WORDS.masked : PHRASE_WORDS.originalItself;
  }

  /** The label of the fingerprint of its codes. */
  get encodedFingerprintLabel(): string {
    return this.masked ? PHRASE_WORDS.encodedFingerprint : ENCODED_FINGERPRINT;
  }

  /** What a wrong date may give, by the mode's checksum rule. */
  get wrongDateWarning(): string | undefined {
    if (!this.masked) return undefined;
    const result = this.keepsChecksum
      ? "Wrong dates can still give a valid seed phrase."
      : "Wrong dates may fail the checksum or give a valid seed phrase.";
    return `${result} A valid checksum does not confirm the owner's wallet.`;
  }
}

/**
 * What the page says of the Original Seedshift's last word, in the words of MnemoCode's encode and
 * decode: Encode names the word the shift gave, and Decode and Restore ask for it.
 */
export const LAST_WORD_TEXTS = Object.freeze({
  label: "Word to remember",
  remember:
    "Remember this word: Decode and Restore ask for it to give back your seed phrase exactly. Without it, they may give two seed phrases.",
  question: "The last word Encode asked you to remember",
  questionNote:
    "Encode named it when it made this backup with the Original Seedshift; with it, the seed phrase comes back exactly. If you do not have it, leave this empty: you may get two seed phrases, and the wallet tells which one is yours.",
});

/** What a result of Original Seedshift codes says where they give `count` phrases without the word. */
export function phrasesWithoutLastWord(count: number): string {
  return `Without the last word Encode named, these codes give ${count} seed phrases: one is ${PHRASE_WORDS.original}. The wallet tells which; or type the last word and restore again.`;
}

/**
 * What the page says where enough shares restore no seed phrase and no wallet was given, by
 * MnemoCode's refusal code: the fields to check, as its command line offers to change them (the
 * last word where one was typed, the dates of a masked phrase, a share, whether Seedshift was used).
 * Undefined for any other code.
 */
export function sharesGiveNoPhrase(
  code: string | undefined,
  mode: MaskingMode,
): string | undefined {
  const dates = Masking.of(mode).masked ? "the Seedshift dates, " : "";
  const rest = `${dates}the shares (change one, or add more) and whether Seedshift was used`;
  switch (code) {
    case "core.share-restore.last-word-fits-no-phrase":
      return `That last word fits no seed phrase of these shares and dates: check it against the word Encode named, then ${rest}.`;
    case "core.share-restore.no-valid-phrase":
      return `These shares${dates === "" ? "" : " and dates"} give no seed phrase with a valid checksum: check ${rest}.`;
    default:
      return undefined;
  }
}

/** What the page says where MnemoCode refuses the last word typed, by MnemoCode's refusal code. */
export const LAST_WORD_REFUSALS: Readonly<Record<string, string>> = Object.freeze({
  "core.re-encoding.last-word-not-taken": `These codes and dates give one seed phrase, which needs no last word: leave “${LAST_WORD_TEXTS.question}” empty.`,
  "core.re-encoding.no-such-last-word":
    "That word does not fit this backup: type the one English word Encode named, or leave the field empty to get both seed phrases.",
  "core.encoded-backup.last-word-does-not-fit":
    "That is not the last word Encode named for these codes: check it, or leave the field empty to get both seed phrases.",
  "core.encoded-backup.codes-give-several-phrases": `These Original Seedshift codes give two seed phrases: type “${LAST_WORD_TEXTS.question}”, or leave it empty to see both with their fingerprints.`,
});

/**
 * What the page says where MnemoCode refuses repair words in its own names of modes and forms, by
 * MnemoCode's refusal code; its other repair refusals (the count of codes, too few readable, beyond
 * their reach, another mode) read as they are.
 */
export const REPAIR_REFUSALS: Readonly<Record<string, string>> = Object.freeze({
  "repair.form":
    "Repair words go with English words, word numbers and Unicode codes: colors take none.",
  "repair.mode":
    "Repair words go with Direct and MnemoCode Seedshift: the Original Seedshift takes none.",
  "record.repair-mode":
    "A record with repair words is made only with Direct or MnemoCode Seedshift: this one names the Original Seedshift.",
});

/**
 * What the page says where marked shares of a set that one share restores are to be repaired
 * together: such a set keeps no SSKR digest to check a joint repair by, so MnemoCode refuses it
 * (`sskr.share-set.no-digest` where shares are combined, `sskr.share-input.no-digest` where typed
 * shares are restored) and repairs each share alone, by its own checksum. One text for both codes.
 */
const NO_DIGEST =
  "Each share of this set restores the phrase alone, so the set keeps no digest to check marked shares repaired together: read the marked elements again from the written share, or repair the share alone, by its own checksum, with MnemoCode's share repair (Forgotten › “A code of a Shamir share”).";

/** The page's words for the refusals of shares, by MnemoCode's refusal code. */
export const SHARE_REFUSALS: Readonly<Record<string, string>> = Object.freeze({
  "sskr.share-set.no-digest": NO_DIGEST,
  "sskr.share-input.no-digest": NO_DIGEST,
});

/**
 * The page's words for the MnemoCode refusals that name its own terms or need the page's advice:
 * last words, repair words, shares without a digest. One source for every tab (CORE-23).
 */
export const PAGE_REFUSALS: Readonly<Record<string, string>> = Object.freeze({
  ...LAST_WORD_REFUSALS,
  ...REPAIR_REFUSALS,
  ...SHARE_REFUSALS,
});

/** The page's words for MnemoCode's refusal `code`; undefined where its own words stand. */
export function pageRefusal(code: string | undefined): string | undefined {
  return code !== undefined && Object.hasOwn(PAGE_REFUSALS, code) ? PAGE_REFUSALS[code] : undefined;
}

/** How a form prints on cards: colours, or none. */
export type CardKind = "colors";

interface FormFacts {
  /** Hexadecimal digits of each code where the form writes its codes joined. */
  readonly joinedWidth?: number;
  readonly cardKind?: CardKind;
  readonly colors: boolean;
  /** English words and word numbers are the phrase itself unless masked. */
  readonly alwaysMasked: boolean;
  /** Repair words go with one code a word: not with colors (`repair.form`). */
  readonly takesRepairWords: boolean;
}

const FORMS: Readonly<Record<EncodedFormat, FormFacts>> = Object.freeze({
  english: { colors: false, alwaysMasked: true, takesRepairWords: true },
  indexes: { colors: false, alwaysMasked: true, takesRepairWords: true },
  unicode: {
    joinedWidth: 4,
    cardKind: "colors",
    colors: false,
    alwaysMasked: false,
    takesRepairWords: true,
  },
  "colors-unicode": {
    joinedWidth: 4,
    cardKind: "colors",
    colors: true,
    alwaysMasked: false,
    takesRepairWords: false,
  },
  colors: { cardKind: "colors", colors: true, alwaysMasked: false, takesRepairWords: false },
});

/** One form's facts. */
export class EncodedForm {
  readonly #facts: FormFacts;

  private constructor(format: EncodedFormat) {
    this.#facts = FORMS[format];
  }

  static readonly #values = new Map(
    ENCODED_FORMATS.map((format) => [format, new EncodedForm(format)]),
  );

  static of(format: EncodedFormat): EncodedForm {
    const form = EncodedForm.#values.get(format);
    if (form === undefined) throw new Error("Choose a supported MnemoCode representation.");
    return form;
  }

  /**
   * The codes of `text` one by one, where the form writes them joined, so that a screen shows
   * where each code ends; undefined for a form whose codes are apart already.
   */
  apartCodes(text: string): string[] | undefined {
    const width = this.#facts.joinedWidth;
    if (width === undefined) return undefined;
    const joined = text.replace(/\s+/gu, "");
    return Array.from({ length: Math.ceil(joined.length / width) }, (_, at) =>
      joined.slice(at * width, (at + 1) * width),
    );
  }

  get cardKind(): CardKind | undefined {
    return this.#facts.cardKind;
  }

  /** Whether its codes are colours. */
  get writtenInColors(): boolean {
    return this.#facts.colors;
  }

  /** Whether MnemoCode writes a phrase in it only masked. */
  get alwaysMasked(): boolean {
    return this.#facts.alwaysMasked;
  }

  /** Whether its codes may be followed by repair words: one code a word, not colors. */
  get takesRepairWords(): boolean {
    return this.#facts.takesRepairWords;
  }
}

/** Why a form that is always masked has no choice of not masking it, as MnemoCode says it. */
export const ALWAYS_MASKED_NOTE =
  "Always masked: unmasked, this form shows the seed phrase itself.";
/** What a copy of the other forms is worth without Seedshift. */
export const UNMASKED_NOTE = "weak: only disguised, anyone with MnemoCode reads it";

/** Whether MnemoCode writes `form` only masked. */
export function alwaysMasked(form: EncodedFormat): boolean {
  return EncodedForm.of(form).alwaysMasked;
}

/** Where other sets of codes and dates give the phrase found, that those found are one of them. */
export function foundAmongOthers(others: number): string {
  const sets = others + 1;
  return `${sets} ${sets === 1 ? "set" : "sets"} of codes and dates give this phrase; those found are one of them, so keep the dates you used.`;
}

/** What a result says after codes or shares were filled in, as MnemoCode says it. */
export const CORRECT_WRITTEN_COPY =
  "Correct the written copy; then check the wallet that comes back.";

/** The words of the search of codes marked with ?, as MnemoCode's decode says them. */
export const MISSING_CODES_TEXTS = Object.freeze({
  question: "How can MnemoCode tell the right codes?",
  many: "A fingerprint or an address tells the right codes among them.",
  noneByFingerprint: "No codes fit this fingerprint: check it, and the codes.",
  noneByWallet: "No codes give this wallet: check the dates, the wallet and the codes.",
  correct: CORRECT_WRITTEN_COPY,
  list: "Each line: the codes, the seed phrase they give, and its fingerprint with an empty BIP39 passphrase. Compare the fingerprint with your wallet.",
});

/**
 * What marks a part of a share, a code or a date that cannot be read, as MnemoCode reads its
 * marks: ?, and in dates * and | too. Marked text is settled only by a search.
 */
export const MNEMOCODE_MARKS = /[?*|]/u;
