/* tslint:disable */
/* eslint-disable */

/**
 * What one file holds: printed cards, a backup, or a share.
 */
export class BackupFile {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The codes it holds as a person types them: a backup's codes or record, a legend line, a
     * share's text; for cards, the codes of this file alone in the order of their numbers, decoys
     * included. Undefined for cards whose file holds only part of a set's numbers.
     */
    codes(): string | undefined;
    /**
     * The kind of its codes: "words", "word numbers", "Unicode", "colors as text", "colors" or
     * "legend"; undefined for cards.
     */
    readonly codesKind: string | undefined;
    /**
     * The document ID (`xmpMM:DocumentID`) of the cards' set, the same in every file of one
     * backup or share; undefined for anything but cards.
     */
    readonly documentId: string | undefined;
    /**
     * The `--format` name of its codes: english, indexes, unicode, colors-unicode or colors for a
     * backup, a share's own form (ur, words, …), or legend; undefined where it is not told, as
     * for cards that hold only part of a set's numbers.
     */
    readonly form: string | undefined;
    /**
     * Whether it holds one share of a set.
     */
    readonly isShare: boolean;
    /**
     * What kind of file it is: "cards", "qr" or "pattern".
     */
    readonly kind: string;
    /**
     * The member number of a share, from 1; undefined for a backup and for cards.
     */
    readonly shareMember: number | undefined;
    /**
     * The identifier of the set of a share, four hexadecimal digits; undefined for a backup.
     */
    readonly shareSet: string | undefined;
    /**
     * How many shares of its set restore it; undefined for a backup and for cards.
     */
    readonly shareThreshold: number | undefined;
    /**
     * The words of the phrase of a backup's codes, record or legend; undefined for cards, whose
     * last codes are decoys, and for a share.
     */
    readonly words: number | undefined;
}

/**
 * The files a person picked, taken in one by one, then listed as the backups and sets of shares
 * they hold ([`BackupFiles::finish`]).
 */
export class BackupFiles {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Takes in the file of `bytes` named `name`, its path below the folder picked ("cards/a.pdf").
     * Its kind: "cards", "qr" or "pattern"; undefined where it holds nothing MnemoCode reads,
     * which [`FoundBackups::other`] counts. Refused above [`backup_file_max_bytes`] and where
     * `name` is no text, checked here: a string the glue converted after the bytes could throw
     * with them copied in and owned by nothing (AUD-012-SEC002).
     */
    add(bytes: Uint8Array, name: any): string | undefined;
    /**
     * Everything taken in, each backup or set once: the sets of shares first, then the backups.
     * The notes name the files by their place below `root`, the folder picked; none (null or
     * undefined): as given. A `root` that is no text is refused here, where the files taken in go
     * with this object, not lost by the glue before it (AUD-020-SEC003).
     */
    finish(root?: string | null): FoundBackups;
    /**
     * No file taken yet.
     */
    constructor();
}

/**
 * What a written backup was found to be.
 */
export class BackupFinding {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The verdict's line.
     */
    readonly message: string;
    /**
     * What was left out on the way, one line each.
     */
    readonly notes: string[];
    /**
     * The places of the finding, from 1.
     */
    readonly places: Uint32Array;
    /**
     * "restores", "differs", "unreadable" or "unchecked".
     */
    readonly verdict: string;
}

/**
 * One design of this file.
 */
export class CardDesign {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * What it draws.
     */
    readonly description: string;
    /**
     * Whether it draws separate cards as well as sheets.
     */
    readonly drawsSeparateCards: boolean;
    /**
     * Its id, as a page names it.
     */
    readonly id: string;
    /**
     * Its name.
     */
    readonly name: string;
}

/**
 * Drawn documents, each a PDF or images of its pages when a page asks for them.
 */
export class CardDocuments {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The page `page` of the document at `at`, as an image in `format`: png or jpg.
     */
    image(at: number, page: number, format: string): Uint8Array;
    /**
     * The name of the document at `at`.
     */
    name(at: number): string;
    /**
     * How many pages the document at `at` has.
     */
    pageCount(at: number): number;
    /**
     * The document at `at` as a PDF file.
     */
    pdf(at: number): Uint8Array;
    /**
     * How many documents there are.
     */
    readonly count: number;
}

/**
 * The page, the design and the details of the cards of one export, all public; what is left out is
 * invented with the browser's randomness when the cards are planned.
 */
export class CardExport {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The cards of the backup `codes`, written in the form `form` and masked in `mode`, planned
     * once for every file of the export, so that each shows the same cards.
     */
    backup(codes: any, form: any, mode: any): CardPlan;
    /**
     * A QR code image of `record` with hidden data alone, without cards: behind the contact this
     * export's cards print, the one its session keeps, or one invented where none is kept yet.
     */
    hiddenQrPng(record: any): Uint8Array;
    /**
     * The cards of the design `template`, on the page `page_size` turned to `orientation`, each
     * the default where it is left out, with a QR code on a sheet where `card_qr` says so. A size
     * or a turn of none is refused here.
     */
    constructor(template: string | null | undefined, page_size: string | null | undefined, orientation: string | null | undefined, card_qr: boolean);
    /**
     * Sample cards of a random phrase of `words` words (0: the default), of this design or of
     * `every` design.
     */
    preview(words: number, every: boolean): CardDocuments;
    /**
     * The `value` of the person's detail `field`: name, role, company, email, phone, website or
     * location.
     */
    setDetail(field: string, value: string): void;
    /**
     * Choose a contact in the sheet QR and the exact backup record in its filler bytes. The
     * ordinary QR choice of the constructor stays as it was, so turning this off brings it back.
     */
    setHiddenQr(enabled: boolean): void;
    /**
     * The text `part` of the design: studioName, slogan, subtitle, footer or referenceLabel; "-"
     * hides its line.
     */
    setText(part: string, value: string): void;
    /**
     * The title of the sheet, in place of the studio name.
     */
    setTitle(title: string): void;
    /**
     * The cards of `records`, shares as written, in `format` and the layout `layout`, the
     * default where it is left out.
     */
    shares(records: any[], format: any, layout: any): ShareCards;
    /**
     * Takes the details left out from `session`, so that this export repeats what it chose.
     */
    useSession(session: CardSession): void;
}

/**
 * The cards of a backup, planned once: its sheets and its separate cards show the same cards.
 */
export class CardPlan {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The QR code that the sheets print, as a PNG exactly as printed: a contact over the hidden
     * backup, or the backup's codes; undefined where the sheets print none.
     */
    qrPng(): Uint8Array | undefined;
    /**
     * The separate cards: a document for each.
     */
    separate(): CardDocuments;
    /**
     * The sheets: one document.
     */
    sheets(): CardDocuments;
}

/**
 * The details that a working session invented: one person, and one employer for each sector, kept
 * across exports until the page frees it.
 */
export class CardSession {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * A session with nothing chosen yet.
     */
    constructor();
}

/**
 * The phrases that decoded codes give.
 */
export class DecodedBackup {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Whether the phrase at `at` keeps the BIP39 checksum.
     */
    checksumValid(at: number): boolean;
    /**
     * The phrase at `at`.
     */
    phrase(at: number): string | undefined;
    /**
     * How many phrases: two at most, only for Original Seedshift codes without the last word.
     */
    readonly count: number;
    /**
     * The master fingerprint of the codes read as a phrase, where they are one.
     */
    readonly encodedFingerprint: string | undefined;
}

/**
 * A seed phrase encoded as a backup: its codes and its record, which hold the phrase masked or in
 * another form, and both fingerprints. The page frees it once the codes are shown or saved.
 */
export class EncodedBackup {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The codes, as the form writes them.
     */
    codes(): string;
    /**
     * `phrase` encoded in `form` (its name, as `--format` takes it) with `mode` and `dates`, the
     * dates typed as a line of them (undefined: none); the Original Seedshift's codes end with a
     * last word that keeps the checksum. Refused as the library refuses the phrase, the dates, the
     * form and the mode, and for a phrase or dates that are not text.
     */
    static encode(phrase: any, dates: any, form: any, mode: any): EncodedBackup;
    /**
     * The master fingerprint of the codes read as a phrase.
     */
    encodedFingerprint(): string | undefined;
    /**
     * The Original Seedshift's own last word, which Decode asks for to give the phrase back
     * exactly; undefined in any other mode.
     */
    originalLastWord(): string | undefined;
    /**
     * The MNC1 record, which names the mode and the form.
     */
    record(): string;
    /**
     * The codes followed by `repair` repair words (3 or 6), apart: for the modes direct and
     * seedshift and the forms english, indexes and unicode.
     */
    repairCodes(repair: number): string;
    /**
     * The MNC2 record of the codes and `repair` repair words, which names the mode, the form, the
     * words and the repair words.
     */
    repairRecord(repair: number): string;
    /**
     * The master fingerprint of the original phrase, with an empty BIP39 passphrase.
     */
    readonly originalFingerprint: string;
}

/**
 * The backups and sets of shares that the files picked hold, as Decode lists a folder: each with
 * what it is, a note of what it holds and where, and why it cannot be read where it is not
 * complete.
 */
export class FoundBackups {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * How many cards a backup's cards are, decoys included, which tells that the page asks for the
     * phrase's words; undefined for anything else.
     */
    cards(at: number): number | undefined;
    /**
     * The kind of its codes, as [`BackupFile::codes_kind`] names it.
     */
    codesKind(at: number): string | undefined;
    /**
     * The names of its files, as they were given.
     */
    files(at: number): string[];
    /**
     * The `--format` name of its codes, as [`BackupFile::form`] gives it; undefined where its
     * files hold several.
     */
    form(at: number): string | undefined;
    /**
     * The group of each member found, from 1, in the order of [`FoundBackups::members`].
     */
    groups(at: number): Uint32Array;
    /**
     * Whether it is a set of shares.
     */
    isShares(at: number): boolean;
    /**
     * The kinds of file it was read from: "cards", "qr" or "pattern", each once.
     */
    kinds(at: number): string[];
    /**
     * What the item at `at` is, such as "Cards of a backup"; none past the last.
     */
    label(at: number): string | undefined;
    /**
     * The members of its set that were found, from 1; a copy of one counts once.
     */
    members(at: number): Uint32Array;
    /**
     * How many shares of its group restore it, for a set of one group; undefined for a backup and
     * for a set of several groups, whose note says how many groups.
     */
    needed(at: number): number | undefined;
    /**
     * What it holds and where, such as "18 cards, colors, card-designs.pdf".
     */
    note(at: number): string | undefined;
    /**
     * The identifier of its set of shares; undefined for a backup.
     */
    set(at: number): string | undefined;
    /**
     * Its shares in the standard form, ur:sskr/…, one for each member found; empty for a backup.
     */
    shares(at: number): string[];
    /**
     * Its text as a person types it: a backup's codes, record or legend line, or its shares a line
     * each, which Decode and the restore read; none past the last.
     */
    text(at: number): string | undefined;
    /**
     * Why it cannot be read, such as "1 share, 2 needed"; undefined where it is complete.
     */
    trouble(at: number): string | undefined;
    /**
     * What is wrong with files of it that are not needed, such as a damaged share beyond the
     * threshold; undefined where nothing is.
     */
    warning(at: number): string | undefined;
    /**
     * How many there are.
     */
    readonly count: number;
    /**
     * Whether the cards of the files held more codes than are read, so that a backup past them
     * may be missing: a page then chooses none of these as the only one (AUD-024-FUN001).
     */
    readonly incomplete: boolean;
    /**
     * How many files held nothing MnemoCode reads.
     */
    readonly other: number;
}

/**
 * The way through a page to the seed phrase, told by the page, for the sheet for heirs. Its steps
 * are written with {dates}, which the sheet fills in, or leaves out where no dates are asked.
 */
export class HeirPage {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The sheet for an encoded backup of `words` words in `form`, masked in `mode` with `dates`
     * dates, whose codes `repair` repair words follow, where it has them: 3 or 6 (AUD-012-API005).
     */
    encodedSheet(form: string, words: number, mode: string, dates: number, repair?: number | null): Uint8Array;
    /**
     * A route: the line under the title, the one address that the sheet prints, the steps that
     * open the page, those that lead to the phrase, what to do with an unclear digit of a date,
     * and the size of the sheet, the default where it is left out.
     */
    constructor(subtitle: string, address: string, start: string[], steps: string[], date_digit_help?: string | null, size?: string | null);
    /**
     * The sheet for `count` cross-stitch patterns, a Shamir share in the legend of each, of which
     * `threshold` restore the phrase, masked in `mode` with `dates` dates.
     */
    patternSharesSheet(threshold: number, count: number, mode: string, dates: number): Uint8Array;
    /**
     * The sheet for a cross-stitch pattern whose legend holds a phrase of `words` words, masked in
     * `mode` with `dates` dates.
     */
    patternSheet(words: number, mode: string, dates: number): Uint8Array;
    /**
     * The sheet for `count` shares in `format` of which `threshold` restore the phrase, each with
     * `codes` codes on its cards (NaN: not said).
     */
    sharesSheet(format: string, threshold: number, count: number, codes: number, mode: string, dates: number): Uint8Array;
}

/**
 * Codes marked with ?, with what a page says of them before it searches.
 */
export class MarkedCodes {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Reads the marked `codes` in `form` and `mode`.
     */
    static read(codes: any, form: any, mode: any): MarkedCodes;
    /**
     * The way at `at` of those offered, in order; the search itself refuses a way that does not
     * fit.
     */
    way(at: number): MarkedWay | undefined;
    /**
     * What to say where the candidates are too many to list; none where a list holds them.
     */
    readonly many: string | undefined;
    /**
     * Whether the dates of these codes are needed: they were masked.
     */
    readonly needsDates: boolean;
    /**
     * How the question of the ways is put.
     */
    readonly question: string;
    /**
     * What cannot be read, and how many candidates that leaves.
     */
    readonly unreadable: string;
    /**
     * How many ways are offered.
     */
    readonly ways: number;
}

/**
 * A way to tell the right codes.
 */
export class MarkedWay {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Its name in a list of choices.
     */
    readonly label: string;
    /**
     * What it needs or does, shown beside its label.
     */
    readonly note: string;
    /**
     * Which it is: "encoded", for `markedByFingerprint`, or "wallet" or "list", for
     * `markedSearch`.
     */
    readonly way: string;
}

/**
 * A candidate list read from its MNCL bytes, one candidate on request.
 */
export class OpenedCandidateList {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The BIP39 passphrase that the candidate at `at` is checked with; refused past the last.
     */
    passphrase(at: number): string;
    /**
     * The phrase of the candidate at `at`, a whole number from 0; refused past the last.
     */
    phrase(at: number): string;
    /**
     * The list in `bytes`; refused as the library refuses a damaged or foreign list.
     */
    static read(bytes: Uint8Array): OpenedCandidateList;
    /**
     * How many candidates it holds.
     */
    readonly count: number;
    /**
     * Which passphrases it holds: "none", "list" (one for all) or "records" (their own).
     */
    readonly passphrases: string;
}

/**
 * The modules of a QR symbol, without its quiet zone, which a page draws itself.
 */
export class QrMatrix {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Whether the module at `row` and `column`, each a whole number from 0, is dark: never one
     * outside the matrix.
     */
    isDark(row: number, column: number): boolean;
    /**
     * The matrix of `payload` at level M, read back before it is given out.
     */
    static of(payload: any): QrMatrix;
    /**
     * The modules on a side.
     */
    readonly size: number;
}

/**
 * The phrase of an old backup, to be confirmed before it is encoded again.
 */
export class ReEncoding {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The person recognises the phrase.
     */
    confirmByPerson(): void;
    /**
     * Compares the phrase with the wallet of `recovery`; whether it matched, which confirms it.
     */
    confirmByWallet(recovery: Recovery): boolean;
    /**
     * What is said of the confirmation, by the way it came: "address", "key" or "fingerprint";
     * any other value, or none, is refused.
     */
    confirmationLine(by: any): string;
    /**
     * The phrase, once it is confirmed; refused before.
     */
    confirmedPhrase(): string;
    /**
     * The phrase that `codes`, written in `form` and masked in `mode`, give with `dates`; where
     * Original Seedshift codes give two, the one that `last_word`, the word Encode named, gives.
     */
    constructor(codes: any, form: any, mode: any, dates: any, last_word: any);
    /**
     * The phrase, for the person to recognise.
     */
    phrase(): string;
}

/**
 * A backup as given, before its dates.
 */
export class ReadBackup {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The codes in `form`, read as `mode` holds them, with their master fingerprint where they
     * are a valid phrase, and decoded under `dates`. With Original Seedshift codes that give two
     * phrases, `last_word`, the English word Encode named, picks the one; undefined lists both.
     */
    decode(form: any, mode: any, dates: any, last_word: any): DecodedBackup;
    /**
     * What the record says against `given`.
     */
    formConflict(given: any): string | undefined;
    /**
     * The forms that fit the codes, by name.
     */
    forms(given: any): string[];
    /**
     * The codes marked with ? in `form`, as `mode` holds them: about how many candidates they
     * leave.
     */
    markedCandidates(form: any, mode: any): number;
    /**
     * The forms that fit codes marked with ?.
     */
    markedForms(given: any): string[];
    /**
     * What the record says against `given`.
     */
    modeConflict(given: any): string | undefined;
    /**
     * The mode the record or `given` names.
     */
    mode(given: any): string | undefined;
    /**
     * Reads `backup`, codes or a record; `share_reader` names where the page reads Shamir shares,
     * and `words` (NaN: all) says how many words the phrase has, of codes that end with decoys.
     */
    static read(backup: any, seedshift_only: boolean, share_reader: any, words: number): ReadBackup;
    /**
     * Reads `backup`, codes without a record that end with `repair` repair words (3 or 6) after
     * `words` words, in `mode` and `form` as the person names them, put right by the repair words;
     * a ? stands for a code that cannot be read. Refused as the repair words refuse them.
     */
    static repaired(backup: any, mode: any, form: any, words: number, repair: number): ReadBackup;
    /**
     * Whether the backup holds a record header.
     */
    readonly hasRecord: boolean;
    /**
     * Whether some codes are marked with ?.
     */
    readonly marked: boolean;
    /**
     * The places the repair words filled, counted from 1; undefined without repair words.
     */
    readonly repairFilled: Uint32Array | undefined;
    /**
     * The codes read beyond the words, less twice the places replaced: what was left to check the
     * result with; undefined without repair words.
     */
    readonly repairMargin: number | undefined;
    /**
     * The codes read and all the codes, words and repair words; undefined without repair words.
     */
    readonly repairRead: Uint32Array | undefined;
    /**
     * The places the repair words replaced, counted from 1; undefined without repair words.
     */
    readonly repairReplaced: Uint32Array | undefined;
}

/**
 * The wallet that the searches compare with, if any; [`Recovery::without_wallet`], or
 * `WalletEvidence.recovery` with its BIP39 passphrase.
 */
export class Recovery {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The search of the forgotten digits of `dates` of the backup `codes`, read in `form` and
     * `mode`; `max_shown` and `keep` (NaN: the defaults) say what it keeps.
     */
    dateSearch(codes: any, form: any, mode: any, dates: any, max_shown: number, keep: number): RecoverySearch;
    /**
     * The search of the marked `codes` by their encoded `fingerprint`.
     */
    markedByFingerprint(codes: any, form: any, mode: any, fingerprint: any): RecoverySearch;
    /**
     * The search of the marked `codes`: by the wallet with `dates`, which may hold ?, or with `list`
     * every candidate under complete `dates`, with its fingerprint.
     */
    markedSearch(codes: any, form: any, mode: any, dates: any, list: boolean): RecoverySearch;
    /**
     * As [`Recovery::restore_shares`], writing damaged shares again as sskr-export does, the phrase
     * never given: each share in `format`, or in its own where it is undefined; "shares" holds
     * them, or "variants" every set that fits where nothing tells which is the person's.
     */
    repairShares(shares: any[], mode: any, dates: any, decode_entry: any, format: any): RecoverySearch;
    /**
     * The restore of `shares` as typed, each in any form, in `mode` with `dates`, which may hold
     * ?, by the limits set. `decode_entry` names where the page reads an encoded phrase. With
     * Original Seedshift shares, `last_word`, the English word Encode named, picks the one phrase
     * of complete dates; undefined gives both. The page calls `begin`, then steps it.
     */
    restoreShares(shares: any[], mode: any, dates: any, decode_entry: any, last_word: any): RecoverySearch;
    /**
     * What a restore of shares goes by: `keep` date matches for a list, the share combinations and
     * the date combinations it tries without a question (NaN: the defaults), and whether the
     * person said yes to the long search that its question announced.
     */
    setRestoreLimits(keep: number, most_tries: number, most_dates: number, confirmed: boolean): void;
    /**
     * The searches compared with no wallet.
     */
    static withoutWallet(): Recovery;
    /**
     * The search of the words `phrase` marks; with `missing`, of a word missing at any place.
     */
    wordSearch(phrase: any, missing: boolean, max_shown: number, keep: number): RecoverySearch;
}

/**
 * A search that the page steps: it times each part of the public pace sample, asks what
 * `question` says where it must, and calls `step` until it gives false.
 */
export class RecoverySearch {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Reads the shares of a restore and settles its search, from the `seconds` each part of the
     * sample took; nothing for another search.
     */
    begin(seconds: Float64Array): void;
    /**
     * What it found.
     */
    finish(): SearchResult;
    /**
     * Runs part `part` of the sample, for the page to time.
     */
    paceSample(part: number): void;
    /**
     * What is said before a date or marked-code search, from the `seconds` each part took and the
     * person's `limit` (NaN: twelve hours); none for another search.
     */
    plan(seconds: Float64Array, limit: number): SearchQuestion | undefined;
    /**
     * Tries at most `work` candidates.
     */
    step(work: number): SearchProgress;
    /**
     * How many parts its public pace sample has.
     */
    readonly paceParts: number;
}

/**
 * The files of the recovery set: the word lists and the guide for reading a backup by hand.
 */
export class RecoverySet {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The bytes of the file at `at`; none past the last.
     */
    bytes(at: number): Uint8Array | undefined;
    /**
     * The name of the file at `at`; none past the last.
     */
    name(at: number): string | undefined;
    /**
     * The set.
     */
    constructor();
    /**
     * How many files it holds.
     */
    readonly count: number;
}

/**
 * The phrase that shares restore, with what checked it and what a repair filled in.
 */
export class RestoredShares {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The phrase the shares hold: for a Seedshift backup, the masked phrase.
     */
    phrase(): string;
    /**
     * What a repair filled in, share by share, then the notes on guesses and on correcting the
     * written copy.
     */
    repairLines(): string[];
    /**
     * Restores the one phrase `shares` hold, each in any form, with elements marked with ? where
     * unreadable; every share is checked against it. A repair that needs a long search, or that
     * more than one phrase passes, is refused here; the assessment of marked shares runs at once,
     * until the recovery binding steps it as a host steps a search.
     */
    static restore(shares: any[]): RestoredShares;
    /**
     * The shares, as read or repaired, each written in its own form, in the order given.
     */
    shares(): string[];
    /**
     * The warning for shares that took no part, or for a phrase no digest checked.
     */
    uncheckedNote(): string | undefined;
    /**
     * Whether every share took part, every element is settled, and a digest checked the phrase.
     */
    readonly checked: boolean;
    /**
     * Groups of the set that restore the phrase.
     */
    readonly groupThreshold: number;
    /**
     * Words of the phrase.
     */
    readonly wordCount: number;
}

/**
 * How far a search has come.
 */
export class SearchProgress {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Tries made so far.
     */
    readonly checked: number;
    /**
     * What passed its own check so far.
     */
    readonly found: number;
    /**
     * What the wallet matched so far.
     */
    readonly matched: number;
    /**
     * Whether it has more to try.
     */
    readonly running: boolean;
    /**
     * Tries in all, where the search knows them.
     */
    readonly total: number | undefined;
}

/**
 * The size of a search and what is said of it before it starts.
 */
export class SearchQuestion {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Whether it is asked for first.
     */
    readonly ask: boolean;
    /**
     * What it tries, for a notice.
     */
    readonly notice: string;
    /**
     * What to ask.
     */
    readonly question: string;
    /**
     * Whether its time is said.
     */
    readonly tell: boolean;
}

/**
 * What a search found, one row for each phrase or candidate.
 */
export class SearchResult {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The candidates kept as a list's bytes for `protectList`, each with the BIP39 `passphrase`, if
     * any; none where it kept none. Refused for a passphrase longer than a list takes.
     */
    candidateList(passphrase: any): Uint8Array | undefined;
    /**
     * The codes of the row at `at`.
     */
    codes(at: number): string | undefined;
    /**
     * The dates of the row at `at`.
     */
    dates(at: number): string | undefined;
    /**
     * The fingerprint of the row at `at`.
     */
    fingerprint(at: number): string | undefined;
    /**
     * The form that the share of the row at `at` is written in.
     */
    format(at: number): string | undefined;
    /**
     * Where the wallet matched the row at `at`.
     */
    matchedAt(at: number): string | undefined;
    /**
     * The number of the candidate of the row at `at`, from 1, or the place of its share.
     */
    number(at: number): number | undefined;
    /**
     * The phrase of the row at `at`.
     */
    phrase(at: number): string | undefined;
    /**
     * The share of the row at `at` as an SSKR UR record.
     */
    record(at: number): string | undefined;
    /**
     * What a repair filled in of the row at `at`, a line for each share.
     */
    repairs(at: number): string[] | undefined;
    /**
     * Which set of "variants" the share of the row at `at` belongs to, from 0.
     */
    set(at: number): number | undefined;
    /**
     * The share of the row at `at`, written again in its form.
     */
    share(at: number): string | undefined;
    /**
     * The stable code of a trouble that has one, such as
     * core.share-restore.last-word-fits-no-phrase; undefined for the rest.
     */
    readonly code: string | undefined;
    /**
     * How many candidates a search counted.
     */
    readonly count: number;
    /**
     * What kind of result: "dates", "words", "found", "list", "none", "several", "trouble",
     * "question", "few", "phrases", "shares", "variants" or "stopped".
     */
    readonly kind: string;
    /**
     * The lines of a report, said before the phrases.
     */
    readonly lines: string[];
    /**
     * Whether the search found more candidates than a list keeps, so that no list holds them all.
     */
    readonly listFull: boolean;
    /**
     * How many the wallet matched.
     */
    readonly matched: number;
    /**
     * What the result says: its trouble, its question or why nothing fits.
     */
    readonly message: string | undefined;
    /**
     * The notes said with the phrases.
     */
    readonly notes: string[];
    /**
     * How many other sets of codes and dates give the phrase found, which no wallet tells apart.
     */
    readonly others: number | undefined;
    /**
     * How many rows it holds.
     */
    readonly rows: number;
    /**
     * Whether the page stopped the search, so that the result is partial.
     */
    readonly stopped: boolean;
    /**
     * What the wallet check said of its matches.
     */
    readonly warning: string | undefined;
}

/**
 * The Discovery Scanner's one-time key for a session; only its recipient leaves the WebAssembly,
 * and `wipe()` or `free()` wipes the key.
 */
export class SessionIdentity {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * A new key from the browser's randomness, once the gate is open.
     */
    static create(): SessionIdentity;
    /**
     * The candidate list in the age `file`, opened with this key; refused for a file of another
     * lock or shape, one this key does not open, a damaged one, and once the key is wiped.
     */
    decrypt(file: Uint8Array): Uint8Array;
    /**
     * Wipes the key now, as `free()` does, and leaves an object that refuses every use.
     */
    wipe(): void;
    /**
     * Its recipient, age1…, which the writer of a list encrypts to; refused once wiped.
     */
    readonly recipient: string;
}

/**
 * The cards of a set of shares, planned once.
 */
export class ShareCards {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The documents of the share at `at`, from 0.
     */
    documents(at: number): CardDocuments;
    /**
     * The QR code that the sheets of the share at `at` print, as its text; none on separate
     * cards.
     */
    qrPayload(at: number): string | undefined;
    /**
     * The QR code that the sheets of the share at `at` print, as a PNG exactly as printed: a
     * contact over the hidden share, or the share itself; undefined on separate cards.
     */
    qrPng(at: number): Uint8Array | undefined;
    /**
     * How many shares the set holds.
     */
    readonly count: number;
}

/**
 * The shares of one split, each written in one form, in member order.
 */
export class SplitShares {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The note the shares are kept with, saved as `packaging` ("file", "folder", "files",
     * "folders" or "pages").
     */
    keepingNote(packaging: any): string;
    /**
     * With the Original Seedshift, the English word the page shows the person to remember: the
     * restore asks for it to give the phrase back exactly. Undefined in any other mode.
     */
    originalLastWord(): string | undefined;
    /**
     * The shares, each written in the form chosen, in member order, a split into groups group by
     * group.
     */
    shares(): string[];
    /**
     * `phrase` itself split into groups, `group_threshold` of them needed: `groups` holds a
     * threshold and a count for each group in turn, within SSKR's limits (up to 16 groups of up
     * to 16 shares; a threshold of 1 only for a group of one share). Written in `format`, each
     * group's shares in member order, the groups in order; restored and checked as `split`'s.
     * `groups` is read in place, its length first: past 32 numbers it is refused before any is
     * copied, and before the phrase is read.
     */
    static splitGroups(phrase: any, group_threshold: number, groups: Uint32Array, format: any): SplitShares;
    /**
     * `phrase` masked in `mode` with `dates` (a typed line of them; undefined: none) and split
     * into `count` shares, `threshold` of them needed, written in `format` (a share form's name);
     * every new split is restored, each share checked, before it is given out.
     */
    static split(phrase: any, dates: any, mode: any, threshold: number, count: number, format: any): SplitShares;
}

/**
 * A legend line read back.
 */
export class StitchLegend {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The word numbers of the phrase the legend holds, which the recovery part decodes with the
     * mode and the dates the page asks for: the legend does not say whether or how it was masked.
     */
    record(): string;
    /**
     * The row, from 1, that did not fit and was read as the only change of it that gives a phrase,
     * for the page to ask the person to check it; undefined where the line read as it is, or where
     * changes of several rows give the phrase (see `corrected`).
     */
    readonly correctedRow: number | undefined;
    /**
     * Whether a row did not fit and was read as changed; true with no correctedRow where changes of
     * several rows give the same phrase, and the page asks for all the rows to be checked.
     */
    readonly corrected: boolean;
}

/**
 * A pattern whose legend holds a phrase, and how near it looks to its picture.
 */
export class StitchPattern {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The legend as a person types it back: each row's symbol number, a colon and its stitches.
     */
    legend(): string;
    /**
     * `phrase`, masked with `dates` (a typed line) by Seedshift, hidden in the legend of a pattern
     * of `picture` (PNG, JPEG or WebP), `stitchesAcross` wide (0: 200). `mode` may be left out, or
     * is "seedshift", "direct" (the phrase itself, no dates, readable by anyone) or
     * "seedshift-legacy", the Original Seedshift, with the last word Encode writes.
     * Refused as the library refuses its inputs, and where the picture has too few colors to hold
     * the phrase.
     */
    constructor(phrase: any, dates: any, picture: Uint8Array, stitches_across: number, mode?: string | null);
    /**
     * With the Original Seedshift, the English word the page shows the person to remember: Decode
     * asks for it to give the phrase back exactly. Undefined in any other mode.
     */
    originalLastWord(): string | undefined;
    /**
     * The pattern as a PDF dressed as a bought one: a cover, the floss key and the chart in colour,
     * for `fabric`, as `stitch --fabric` names it ("14" or "linen-28"), 14-count Aida where a page
     * leaves it out. The key page keeps the legend line, which [`read_stitch_pdf`] reads back.
     */
    pdf(fabric?: string | null): Uint8Array;
    /**
     * The stitches down.
     */
    readonly height: number;
    /**
     * The stitches moved to set the counts.
     */
    readonly moved: number;
    /**
     * The rows of the legend.
     */
    readonly rows: number;
    /**
     * How far the pattern is from the picture, seen from a little distance: the mean CIELAB
     * difference of the two, each blurred.
     */
    readonly seenDifference: number;
    /**
     * The stitches across.
     */
    readonly width: number;
}

/**
 * One share read back from the legend line of its pattern, with whether a row was read as
 * misread.
 */
export class StitchShareLegend {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The share in the standard form, ur:sskr/…, which the restore from shares reads.
     */
    share(): string;
    /**
     * The row, from 1, read as misread, where only it explains the change.
     */
    readonly correctedRow: number | undefined;
    /**
     * Whether a row was read as misread.
     */
    readonly corrected: boolean;
    /**
     * Its member number, from 1.
     */
    readonly member: number;
    /**
     * The identifier of its set, four hexadecimal digits.
     */
    readonly set: string;
    /**
     * How many shares of its set restore the phrase.
     */
    readonly threshold: number;
}

/**
 * The patterns of the Shamir shares of a phrase, one share to a pattern, all of the same picture so
 * that they look alike, as `stitch --threshold --shares` makes them.
 */
export class StitchShares {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The legend of the pattern of share `at` (from 0) as a person types it back; none past the
     * last.
     */
    legend(at: number): string | undefined;
    /**
     * `phrase`, masked with `dates` as [`StitchPattern::new`] masks it in `mode`, split into
     * `shares` Shamir shares of which `threshold` restore it, each hidden in a pattern of
     * `picture`, `stitchesAcross` wide (0: 200). Refused as the split and the library refuse their
     * inputs, and where the picture has too few colors to hold a share.
     */
    constructor(phrase: any, dates: any, picture: Uint8Array, stitches_across: number, mode: string | null | undefined, threshold: number, shares: number);
    /**
     * With the Original Seedshift, the English word the page shows the person to remember: the
     * restore asks for it to give the phrase back exactly. Undefined in any other mode.
     */
    originalLastWord(): string | undefined;
    /**
     * The PDF of the pattern of share `at` for `fabric`, as [`StitchPattern::pdf`] makes it; none
     * past the last.
     */
    pdf(at: number, fabric?: string | null): Uint8Array | undefined;
    /**
     * The rows of the legend of the pattern of share `at` (from 0), as [`StitchPattern::rows`];
     * none past the last.
     */
    rows(at: number): number | undefined;
    /**
     * How far the pattern of share `at` looks from the picture, as
     * [`StitchPattern::seen_difference`]; none past the last.
     */
    seenDifference(at: number): number | undefined;
    /**
     * How many patterns there are, one for each share.
     */
    readonly count: number;
    /**
     * The stitches down, the same in every pattern.
     */
    readonly height: number;
    /**
     * The stitches across, the same in every pattern.
     */
    readonly width: number;
}

/**
 * How large a pattern of a picture may be on a fabric, as the menu offers it: the sheets from A6 to
 * A2 that hold the picture, each with the stitches it takes there, and the widths the picture
 * allows. The picture is no secret.
 */
export class StitchSizes {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The stitches across the picture takes in the sheet at `at`; none past the last.
     */
    across(at: number): number | undefined;
    /**
     * The centimetres across that the stitches of the sheet at `at` take on the fabric; none past
     * the last.
     */
    centimetresAcross(at: number): number | undefined;
    /**
     * The centimetres down that the stitches of the sheet at `at` take on the fabric; none past
     * the last.
     */
    centimetresDown(at: number): number | undefined;
    /**
     * The stitches down the picture takes in the sheet at `at`; none past the last.
     */
    down(at: number): number | undefined;
    /**
     * The long side of the sheet at `at`, in millimetres; none past the last.
     */
    longSide(at: number): number | undefined;
    /**
     * The name of the sheet at `at`, smallest first, as "A4"; none past the last.
     */
    name(at: number): string | undefined;
    /**
     * The sizes of `picture`, a PNG, JPEG or WebP file, on `fabric` ("14" or "linen-28"; 14-count
     * Aida where a page leaves it out). Refused as the library refuses the picture and the fabric.
     */
    constructor(picture: Uint8Array, fabric?: string | null);
    /**
     * The short side of the sheet at `at`, in millimetres; none past the last.
     */
    shortSide(at: number): number | undefined;
    /**
     * The stitches across of a width of `centimetres` that a person typed; none where it is no
     * number above 0 or its stitches are not within the widths the picture allows.
     */
    typedWidth(centimetres: number): number | undefined;
    /**
     * How many sheets hold the picture.
     */
    readonly count: number;
    /**
     * The stitches across from which a photograph looks real, for the page to say why it selects
     * [`StitchSizes::first`].
     */
    readonly detailedFrom: number;
    /**
     * The fewest stitches across the picture may have.
     */
    readonly fewestAcross: number;
    /**
     * The least width, to a millimetre, that [`StitchSizes::typed_width`] takes; none where no
     * width in millimetres gives the stitches allowed, as for a few on fine linen: the page then
     * asks for stitches only.
     */
    readonly fewestCentimetres: number | undefined;
    /**
     * The place of the sheet a page selects first: the smallest that gives [`DETAILED_ACROSS`]
     * stitches across, else the largest; none where no sheet holds the picture.
     */
    readonly first: number | undefined;
    /**
     * The most stitches across the picture may have.
     */
    readonly mostAcross: number;
    /**
     * The most width, to a millimetre, that [`StitchSizes::typed_width`] takes; none where
     * [`StitchSizes::fewest_centimetres`] is none.
     */
    readonly mostCentimetres: number | undefined;
}

/**
 * What shows below a line being typed, and what Tab adds to it.
 */
export class TypedHint {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The letters that Tab adds.
     */
    readonly letters: string;
    /**
     * How many words begin with them, or that none does, as a person reads it.
     */
    readonly said: string | undefined;
    /**
     * Whether one word is left, so that the word ends and a space follows.
     */
    readonly wordEnds: boolean;
    /**
     * The words that begin with the letters typed, in list order.
     */
    readonly words: string[];
}

/**
 * What a comparison found.
 */
export class WalletCheck {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * What the matching key gives, as the evidence writes it; undefined where nothing matched.
     */
    readonly derived: string | undefined;
    /**
     * Whether the wallet matched.
     */
    readonly matched: boolean;
    /**
     * The path of the key, m for the master key.
     */
    readonly path: string | undefined;
    /**
     * What the match is worth, for a fingerprint.
     */
    readonly warning: string | undefined;
}

/**
 * The evidence of a wallet, checked when it was made.
 */
export class WalletEvidence {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * An account's extended public key at `account`, under the address profile its SLIP-132 form
     * names, or every profile for an xpub or a tpub.
     */
    static accountKey(text: string, network_name: string, account: number): WalletEvidence;
    /**
     * A Bitcoin address at `place`, under the address profile its type names.
     */
    static bitcoinAddress(text: string, place: WalletPlace): WalletEvidence;
    /**
     * The evidence compared with the keys of `phrase` and its BIP39 `passphrase` (undefined:
     * empty). Both are read inside the call, so that a freed evidence is refused before either
     * is copied.
     */
    check(phrase: any, passphrase: any): WalletCheck;
    /**
     * An address at its place: of the coin named `coin`, or with `coin` empty, of every coin of
     * this build whose form it has, each on its own paths.
     */
    static coinAddress(coin: string, text: string, account: number, branch: number, index: number, count: number): WalletEvidence;
    /**
     * A master fingerprint, eight hexadecimal digits.
     */
    static masterFingerprint(text: string): WalletEvidence;
    /**
     * A master extended public key of `network`, which every coin shares.
     */
    static masterKey(text: string, network_name: string): WalletEvidence;
    /**
     * A compressed public key at `place`, under every address profile.
     */
    static publicKey(text: string, place: WalletPlace): WalletEvidence;
    /**
     * The searches of recovery compared with this wallet and its BIP39 `passphrase` (undefined:
     * empty).
     */
    recovery(passphrase: any): Recovery;
    /**
     * The key of a WIF, a private key, under every address profile: only its public key is
     * kept. The place crosses as a name and numbers, never as a `WalletPlace`: no class crosses
     * beside a secret.
     */
    static wif(key: any, network_name: any, account: number, branch: number, index: number, count: number): WalletEvidence;
    /**
     * The ids of the coins an address was read as, in the order of [`walletCoins`]; empty for
     * other evidence.
     */
    readonly coins: string[];
}

/**
 * Where a Bitcoin key is looked for: the network, the place of the first key and how many addresses
 * from it are compared, checked when it is made. A WIF, which is secret, takes these as numbers and
 * a name instead: no class crosses beside a secret.
 */
export class WalletPlace {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The place on `network`, from `account`, `branch` and `index`, compared with `count`
     * addresses (NaN: the scan's default).
     */
    constructor(network_name: string, account: number, branch: number, index: number, count: number);
    /**
     * Its network, by name.
     */
    readonly network: string;
}

/**
 * A row of the word table.
 */
export class WordRow {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The English word.
     */
    readonly english: string;
    /**
     * The word number, from 1.
     */
    readonly index: number;
    /**
     * The Unicode code.
     */
    readonly unicodeHex: string;
}

/**
 * The most bytes a file of a backup may have.
 */
export function backupFileMaxBytes(): number;

/**
 * How deep below a folder given its folders are read, as the command line does. A folder has no
 * limit of bytes of its own: each file has [`backup_file_max_bytes`].
 */
export function backupFolderMaxDepth(): number;

/**
 * The most files of a folder that Decode reads. The command line refuses a folder of more before
 * reading any, as a backup past them would not be seen; a page that reads only these is to say
 * that the rest were not, and offers no backup as the only one (AUD-023-FUN001, AUD-026-UI001).
 */
export function backupFolderMaxFiles(): number;

/**
 * The lock of the candidate file that begins with `head`, its first 64 KiB or more: "X25519" for
 * a Scanner's key, "scrypt" for a passphrase; refused where it is no list. A page asks it before
 * it asks for a key or a passphrase.
 */
export function candidateFileLock(head: Uint8Array): string;

/**
 * The design at `at`, from 0; none past the last.
 */
export function cardDesign(at: number): CardDesign | undefined;

/**
 * How many designs this file holds.
 */
export function cardDesignCount(): number;

/**
 * The check of the backup written down as `backup` and `written_dates` against the result of
 * `phrase` in `form` and `mode` under `dates`; `repair`, 3 or 6 where the result showed repair
 * words after its codes, else undefined, has the codes read through them.
 */
export function checkBackup(phrase: any, form: any, mode: any, dates: any, backup: any, written_dates: any, repair?: number | null): BackupFinding;

/**
 * Refuses a candidate file of `size` bytes larger than any list's, before it is read.
 */
export function checkCandidateFileSize(size: number): void;

/**
 * The check of the shares written down as `backup` against the split of `phrase` in `mode`, with
 * `threshold` shares needed; `decode_entry` names where the page reads an encoded phrase.
 */
export function checkShareBackup(phrase: any, mode: any, threshold: number, dates: any, decode_entry: any, backup: any, written_dates: any): BackupFinding;

/**
 * Refuses a share QR code whose `payload` holds another share than the cards print: the share of
 * `colors` or, where the cards print them, of `labels` (undefined: the colors alone).
 */
export function checkShareQr(colors: any, payload: any, labels: any): void;

/**
 * The candidate list in the age `file`, opened with `passphrase`.
 */
export function decryptWithPassphrase(file: Uint8Array, passphrase: any): Uint8Array;

/**
 * A PNG with visible text for ordinary scanners and an exact hidden UTF-8 record.
 */
export function hiddenQrPng(visible: any, record: any): Uint8Array;

/**
 * Whether `text`, given for the words of a phrase, is codes.
 */
export function isCodes(backup: any): boolean;

/**
 * The form that typed `codes` most likely is, by its name; refused for codes that are not text.
 */
export function likelyForm(codes: any): string;

/**
 * The master fingerprint of `phrase` with the BIP39 `passphrase` (undefined: empty), eight
 * hexadecimal digits.
 */
export function masterFingerprint(phrase: any, passphrase: any): string;

/**
 * The codes of one share on its cards in `format`, before the decoys, for the sheet for heirs;
 * none in a form without cards.
 */
export function ownShareCards(record: any, format: any): number | undefined;

/**
 * The file of `list` protected as `kind` says: "key" encrypts it to the Scanner's recipient in
 * `secret`, "passphrase" under the passphrase in `secret` (at least 12 characters), and "none",
 * only on the person's explicit request, leaves it in the open (`secret` undefined).
 */
export function protectList(list: Uint8Array, kind: any, secret: any): Uint8Array;

/**
 * The PNG image of `payload`, 720 pixels with the quiet zone of four modules, read back first.
 */
export function qrPng(payload: any): Uint8Array;

/**
 * What the file of `bytes` holds. Refused above [`backup_file_max_bytes`] (code ending
 * `files.too-large`) and for a file that holds nothing MnemoCode reads (`files.nothing`), which a
 * page may pass over without a word.
 */
export function readBackupFile(bytes: Uint8Array): BackupFile;

/**
 * A hidden record from a PNG, refused when its format or check is invalid.
 */
export function readHiddenQrPng(bytes: Uint8Array): string;

/**
 * The text of the QR code in the PNG file `bytes`, admitted and read as the library reads it.
 */
export function readQrPng(bytes: Uint8Array): string;

/**
 * The legend line `line` read back; undefined where the text is no legend line, such as codes or a
 * record. Refused for a line that is no legend, or that reads as no phrase or as more than one.
 */
export function readStitchLegend(line: any): StitchLegend | undefined;

/**
 * The legend line that the PDF `pdf` of a pattern keeps, read back as [`read_stitch_legend`]
 * reads a typed one; undefined where the PDF keeps none, as when another program saved it again,
 * and the page asks for the legend typed from the key instead. Refused above
 * [`stitch_pdf_max_bytes`].
 */
export function readStitchPdf(pdf: Uint8Array): StitchLegend | undefined;

/**
 * The legend line `line` of a share's pattern read back, typed as a person reads it from the
 * key; undefined where the text is no legend line of a share. Refused for a line that does not
 * read.
 */
export function readStitchShareLegend(line: any): StitchShareLegend | undefined;

/**
 * The candidates part's known answers: the startup cases, or with `full` every case, scrypt's
 * among them.
 */
export function selfCheckCandidates(full: boolean): void;

/**
 * The cards' known answers: the startup cases, or with `full` every case and a sheet of each
 * family.
 */
export function selfCheckCards(full: boolean): void;

/**
 * The embroidery part's known answers: the startup cases, or with `full` every case.
 */
export function selfCheckEmbroidery(full: boolean): void;

/**
 * The phrase part's known answers: the startup cases, or with `full` every case.
 */
export function selfCheckPhrase(full: boolean): void;

/**
 * The QR part's known answers: the startup cases, or with `full` every case.
 */
export function selfCheckQr(full: boolean): void;

/**
 * The recovery part's known answers: the startup cases, or with `full` every case.
 */
export function selfCheckRecovery(full: boolean): void;

/**
 * The shares part's known answers: the startup cases, or with `full` every case.
 */
export function selfCheckSskr(full: boolean): void;

/**
 * The wallet part's known answers: the startup cases, or with `full` every case.
 */
export function selfCheckWallet(full: boolean): void;

/**
 * The form `share` is written in, by its name.
 */
export function shareForm(share: any): string;

/**
 * What the text `text` given for the codes is: "share", "either", or undefined for neither.
 */
export function shareKind(backup: any): string | undefined;

/**
 * The most bytes [`read_stitch_pdf`] reads. The page checks a file's size against it before it
 * reads the file: the bytes are copied into WebAssembly memory before the function runs.
 */
export function stitchPdfMaxBytes(): number;

/**
 * The ids of the coins this build holds.
 */
export function walletCoins(): string[];

/**
 * The hint below `line`, the text before the cursor, of a seed phrase; with `codes`, of codes in
 * any form, which have words only where the line so far is English words.
 */
export function wordHint(line: any, codes: boolean): TypedHint;

/**
 * The row of `value`, read as `kind` says: word, index or unicode.
 */
export function wordLookup(kind: any, value: any): WordRow;

/**
 * The numbered list in `format`, as `table --format` names it.
 */
export function wordTable(format: string): string;

/**
 * `share`, in any form, written in `format`.
 */
export function writeShare(share: any, format: any): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_backupfile_free: (a: number, b: number) => void;
    readonly __wbg_backupfiles_free: (a: number, b: number) => void;
    readonly __wbg_backupfinding_free: (a: number, b: number) => void;
    readonly __wbg_carddesign_free: (a: number, b: number) => void;
    readonly __wbg_carddocuments_free: (a: number, b: number) => void;
    readonly __wbg_cardexport_free: (a: number, b: number) => void;
    readonly __wbg_cardplan_free: (a: number, b: number) => void;
    readonly __wbg_cardsession_free: (a: number, b: number) => void;
    readonly __wbg_decodedbackup_free: (a: number, b: number) => void;
    readonly __wbg_encodedbackup_free: (a: number, b: number) => void;
    readonly __wbg_foundbackups_free: (a: number, b: number) => void;
    readonly __wbg_heirpage_free: (a: number, b: number) => void;
    readonly __wbg_markedcodes_free: (a: number, b: number) => void;
    readonly __wbg_markedway_free: (a: number, b: number) => void;
    readonly __wbg_openedcandidatelist_free: (a: number, b: number) => void;
    readonly __wbg_qrmatrix_free: (a: number, b: number) => void;
    readonly __wbg_readbackup_free: (a: number, b: number) => void;
    readonly __wbg_recovery_free: (a: number, b: number) => void;
    readonly __wbg_recoverysearch_free: (a: number, b: number) => void;
    readonly __wbg_recoveryset_free: (a: number, b: number) => void;
    readonly __wbg_reencoding_free: (a: number, b: number) => void;
    readonly __wbg_restoredshares_free: (a: number, b: number) => void;
    readonly __wbg_searchprogress_free: (a: number, b: number) => void;
    readonly __wbg_searchquestion_free: (a: number, b: number) => void;
    readonly __wbg_searchresult_free: (a: number, b: number) => void;
    readonly __wbg_sessionidentity_free: (a: number, b: number) => void;
    readonly __wbg_sharecards_free: (a: number, b: number) => void;
    readonly __wbg_splitshares_free: (a: number, b: number) => void;
    readonly __wbg_stitchlegend_free: (a: number, b: number) => void;
    readonly __wbg_stitchpattern_free: (a: number, b: number) => void;
    readonly __wbg_stitchsharelegend_free: (a: number, b: number) => void;
    readonly __wbg_stitchshares_free: (a: number, b: number) => void;
    readonly __wbg_stitchsizes_free: (a: number, b: number) => void;
    readonly __wbg_typedhint_free: (a: number, b: number) => void;
    readonly __wbg_walletcheck_free: (a: number, b: number) => void;
    readonly __wbg_walletevidence_free: (a: number, b: number) => void;
    readonly __wbg_walletplace_free: (a: number, b: number) => void;
    readonly __wbg_wordrow_free: (a: number, b: number) => void;
    readonly backupFileMaxBytes: () => number;
    readonly backupFolderMaxDepth: () => number;
    readonly backupFolderMaxFiles: () => number;
    readonly backupfile_codes: (a: number, b: number) => void;
    readonly backupfile_codesKind: (a: number, b: number) => void;
    readonly backupfile_documentId: (a: number, b: number) => void;
    readonly backupfile_form: (a: number, b: number) => void;
    readonly backupfile_isShare: (a: number) => number;
    readonly backupfile_kind: (a: number, b: number) => void;
    readonly backupfile_shareMember: (a: number) => number;
    readonly backupfile_shareSet: (a: number, b: number) => void;
    readonly backupfile_shareThreshold: (a: number) => number;
    readonly backupfile_words: (a: number) => number;
    readonly backupfiles_add: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly backupfiles_finish: (a: number, b: number, c: number) => void;
    readonly backupfiles_new: () => number;
    readonly backupfinding_message: (a: number, b: number) => void;
    readonly backupfinding_notes: (a: number, b: number) => void;
    readonly backupfinding_places: (a: number, b: number) => void;
    readonly backupfinding_verdict: (a: number, b: number) => void;
    readonly candidateFileLock: (a: number, b: number, c: number) => void;
    readonly cardDesign: (a: number) => number;
    readonly cardDesignCount: () => number;
    readonly carddesign_description: (a: number, b: number) => void;
    readonly carddesign_drawsSeparateCards: (a: number) => number;
    readonly carddesign_id: (a: number, b: number) => void;
    readonly carddesign_name: (a: number, b: number) => void;
    readonly carddocuments_count: (a: number) => number;
    readonly carddocuments_image: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly carddocuments_name: (a: number, b: number, c: number) => void;
    readonly carddocuments_pageCount: (a: number, b: number, c: number) => void;
    readonly carddocuments_pdf: (a: number, b: number, c: number) => void;
    readonly cardexport_backup: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly cardexport_hiddenQrPng: (a: number, b: number, c: number) => void;
    readonly cardexport_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly cardexport_preview: (a: number, b: number, c: number, d: number) => void;
    readonly cardexport_setDetail: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly cardexport_setHiddenQr: (a: number, b: number) => void;
    readonly cardexport_setText: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly cardexport_setTitle: (a: number, b: number, c: number) => void;
    readonly cardexport_shares: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly cardexport_useSession: (a: number, b: number) => void;
    readonly cardplan_qrPng: (a: number, b: number) => void;
    readonly cardplan_separate: (a: number, b: number) => void;
    readonly cardplan_sheets: (a: number, b: number) => void;
    readonly cardsession_new: () => number;
    readonly checkBackup: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly checkCandidateFileSize: (a: number, b: number) => void;
    readonly checkShareBackup: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly checkShareQr: (a: number, b: number, c: number, d: number) => void;
    readonly decodedbackup_checksumValid: (a: number, b: number) => number;
    readonly decodedbackup_count: (a: number) => number;
    readonly decodedbackup_encodedFingerprint: (a: number, b: number) => void;
    readonly decodedbackup_phrase: (a: number, b: number, c: number) => void;
    readonly decryptWithPassphrase: (a: number, b: number, c: number, d: number) => void;
    readonly encodedbackup_codes: (a: number, b: number) => void;
    readonly encodedbackup_encode: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly encodedbackup_encodedFingerprint: (a: number, b: number) => void;
    readonly encodedbackup_originalFingerprint: (a: number, b: number) => void;
    readonly encodedbackup_originalLastWord: (a: number, b: number) => void;
    readonly encodedbackup_record: (a: number, b: number) => void;
    readonly encodedbackup_repairCodes: (a: number, b: number, c: number) => void;
    readonly encodedbackup_repairRecord: (a: number, b: number, c: number) => void;
    readonly foundbackups_cards: (a: number, b: number) => number;
    readonly foundbackups_codesKind: (a: number, b: number, c: number) => void;
    readonly foundbackups_count: (a: number) => number;
    readonly foundbackups_files: (a: number, b: number, c: number) => void;
    readonly foundbackups_form: (a: number, b: number, c: number) => void;
    readonly foundbackups_groups: (a: number, b: number, c: number) => void;
    readonly foundbackups_incomplete: (a: number) => number;
    readonly foundbackups_isShares: (a: number, b: number) => number;
    readonly foundbackups_kinds: (a: number, b: number, c: number) => void;
    readonly foundbackups_label: (a: number, b: number, c: number) => void;
    readonly foundbackups_members: (a: number, b: number, c: number) => void;
    readonly foundbackups_needed: (a: number, b: number) => number;
    readonly foundbackups_note: (a: number, b: number, c: number) => void;
    readonly foundbackups_other: (a: number) => number;
    readonly foundbackups_set: (a: number, b: number, c: number) => void;
    readonly foundbackups_shares: (a: number, b: number, c: number) => void;
    readonly foundbackups_text: (a: number, b: number, c: number) => void;
    readonly foundbackups_trouble: (a: number, b: number, c: number) => void;
    readonly foundbackups_warning: (a: number, b: number, c: number) => void;
    readonly heirpage_encodedSheet: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly heirpage_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly heirpage_patternSharesSheet: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly heirpage_patternSheet: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly heirpage_sharesSheet: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly hiddenQrPng: (a: number, b: number, c: number) => void;
    readonly isCodes: (a: number, b: number) => void;
    readonly likelyForm: (a: number, b: number) => void;
    readonly markedcodes_many: (a: number, b: number) => void;
    readonly markedcodes_needsDates: (a: number) => number;
    readonly markedcodes_question: (a: number, b: number) => void;
    readonly markedcodes_read: (a: number, b: number, c: number, d: number) => void;
    readonly markedcodes_unreadable: (a: number, b: number) => void;
    readonly markedcodes_way: (a: number, b: number, c: number) => void;
    readonly markedcodes_ways: (a: number, b: number) => void;
    readonly markedway_label: (a: number, b: number) => void;
    readonly markedway_note: (a: number, b: number) => void;
    readonly markedway_way: (a: number, b: number) => void;
    readonly masterFingerprint: (a: number, b: number, c: number) => void;
    readonly openedcandidatelist_count: (a: number) => number;
    readonly openedcandidatelist_passphrase: (a: number, b: number, c: number) => void;
    readonly openedcandidatelist_passphrases: (a: number, b: number) => void;
    readonly openedcandidatelist_phrase: (a: number, b: number, c: number) => void;
    readonly openedcandidatelist_read: (a: number, b: number, c: number) => void;
    readonly ownShareCards: (a: number, b: number, c: number) => void;
    readonly protectList: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly qrPng: (a: number, b: number) => void;
    readonly qrmatrix_isDark: (a: number, b: number, c: number) => number;
    readonly qrmatrix_of: (a: number, b: number) => void;
    readonly qrmatrix_size: (a: number) => number;
    readonly readBackupFile: (a: number, b: number, c: number) => void;
    readonly readHiddenQrPng: (a: number, b: number, c: number) => void;
    readonly readQrPng: (a: number, b: number, c: number) => void;
    readonly readStitchLegend: (a: number, b: number) => void;
    readonly readStitchPdf: (a: number, b: number, c: number) => void;
    readonly readStitchShareLegend: (a: number, b: number) => void;
    readonly readbackup_decode: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly readbackup_formConflict: (a: number, b: number, c: number) => void;
    readonly readbackup_forms: (a: number, b: number, c: number) => void;
    readonly readbackup_hasRecord: (a: number) => number;
    readonly readbackup_marked: (a: number) => number;
    readonly readbackup_markedCandidates: (a: number, b: number, c: number, d: number) => void;
    readonly readbackup_markedForms: (a: number, b: number, c: number) => void;
    readonly readbackup_mode: (a: number, b: number, c: number) => void;
    readonly readbackup_modeConflict: (a: number, b: number, c: number) => void;
    readonly readbackup_read: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly readbackup_repairFilled: (a: number, b: number) => void;
    readonly readbackup_repairMargin: (a: number, b: number) => void;
    readonly readbackup_repairRead: (a: number, b: number) => void;
    readonly readbackup_repairReplaced: (a: number, b: number) => void;
    readonly readbackup_repaired: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly recovery_dateSearch: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly recovery_markedByFingerprint: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly recovery_markedSearch: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly recovery_repairShares: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly recovery_restoreShares: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly recovery_setRestoreLimits: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly recovery_withoutWallet: () => number;
    readonly recovery_wordSearch: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly recoverysearch_begin: (a: number, b: number, c: number, d: number) => void;
    readonly recoverysearch_finish: (a: number, b: number) => void;
    readonly recoverysearch_paceParts: (a: number) => number;
    readonly recoverysearch_paceSample: (a: number, b: number, c: number) => void;
    readonly recoverysearch_plan: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly recoverysearch_step: (a: number, b: number, c: number) => void;
    readonly recoveryset_bytes: (a: number, b: number, c: number) => void;
    readonly recoveryset_count: (a: number) => number;
    readonly recoveryset_name: (a: number, b: number, c: number) => void;
    readonly recoveryset_new: () => number;
    readonly reencoding_confirmByPerson: (a: number) => void;
    readonly reencoding_confirmByWallet: (a: number, b: number, c: number) => void;
    readonly reencoding_confirmationLine: (a: number, b: number, c: number) => void;
    readonly reencoding_confirmedPhrase: (a: number, b: number) => void;
    readonly reencoding_new: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly reencoding_phrase: (a: number, b: number) => void;
    readonly restoredshares_checked: (a: number) => number;
    readonly restoredshares_groupThreshold: (a: number) => number;
    readonly restoredshares_phrase: (a: number, b: number) => void;
    readonly restoredshares_repairLines: (a: number, b: number) => void;
    readonly restoredshares_restore: (a: number, b: number, c: number) => void;
    readonly restoredshares_shares: (a: number, b: number) => void;
    readonly restoredshares_uncheckedNote: (a: number, b: number) => void;
    readonly restoredshares_wordCount: (a: number) => number;
    readonly searchprogress_checked: (a: number) => number;
    readonly searchprogress_found: (a: number) => number;
    readonly searchprogress_matched: (a: number) => number;
    readonly searchprogress_running: (a: number) => number;
    readonly searchprogress_total: (a: number, b: number) => void;
    readonly searchquestion_ask: (a: number) => number;
    readonly searchquestion_notice: (a: number, b: number) => void;
    readonly searchquestion_question: (a: number, b: number) => void;
    readonly searchquestion_tell: (a: number) => number;
    readonly searchresult_candidateList: (a: number, b: number, c: number) => void;
    readonly searchresult_code: (a: number, b: number) => void;
    readonly searchresult_codes: (a: number, b: number, c: number) => void;
    readonly searchresult_count: (a: number) => number;
    readonly searchresult_dates: (a: number, b: number, c: number) => void;
    readonly searchresult_fingerprint: (a: number, b: number, c: number) => void;
    readonly searchresult_format: (a: number, b: number, c: number) => void;
    readonly searchresult_kind: (a: number, b: number) => void;
    readonly searchresult_lines: (a: number, b: number) => void;
    readonly searchresult_listFull: (a: number) => number;
    readonly searchresult_matched: (a: number) => number;
    readonly searchresult_matchedAt: (a: number, b: number, c: number) => void;
    readonly searchresult_message: (a: number, b: number) => void;
    readonly searchresult_notes: (a: number, b: number) => void;
    readonly searchresult_number: (a: number, b: number, c: number) => void;
    readonly searchresult_others: (a: number, b: number) => void;
    readonly searchresult_phrase: (a: number, b: number, c: number) => void;
    readonly searchresult_record: (a: number, b: number, c: number) => void;
    readonly searchresult_repairs: (a: number, b: number, c: number) => void;
    readonly searchresult_rows: (a: number) => number;
    readonly searchresult_set: (a: number, b: number) => number;
    readonly searchresult_share: (a: number, b: number, c: number) => void;
    readonly searchresult_stopped: (a: number) => number;
    readonly searchresult_warning: (a: number, b: number) => void;
    readonly selfCheckCandidates: (a: number, b: number) => void;
    readonly selfCheckCards: (a: number, b: number) => void;
    readonly selfCheckEmbroidery: (a: number, b: number) => void;
    readonly selfCheckPhrase: (a: number, b: number) => void;
    readonly selfCheckQr: (a: number, b: number) => void;
    readonly selfCheckRecovery: (a: number, b: number) => void;
    readonly selfCheckSskr: (a: number, b: number) => void;
    readonly selfCheckWallet: (a: number, b: number) => void;
    readonly sessionidentity_create: (a: number) => void;
    readonly sessionidentity_decrypt: (a: number, b: number, c: number, d: number) => void;
    readonly sessionidentity_recipient: (a: number, b: number) => void;
    readonly sessionidentity_wipe: (a: number) => void;
    readonly shareForm: (a: number, b: number) => void;
    readonly shareKind: (a: number, b: number) => void;
    readonly sharecards_count: (a: number) => number;
    readonly sharecards_documents: (a: number, b: number, c: number) => void;
    readonly sharecards_qrPayload: (a: number, b: number, c: number) => void;
    readonly sharecards_qrPng: (a: number, b: number, c: number) => void;
    readonly splitshares_keepingNote: (a: number, b: number, c: number) => void;
    readonly splitshares_originalLastWord: (a: number, b: number) => void;
    readonly splitshares_shares: (a: number, b: number) => void;
    readonly splitshares_split: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly splitshares_splitGroups: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly stitchPdfMaxBytes: () => number;
    readonly stitchlegend_corrected: (a: number) => number;
    readonly stitchlegend_correctedRow: (a: number) => number;
    readonly stitchlegend_record: (a: number, b: number) => void;
    readonly stitchpattern_height: (a: number) => number;
    readonly stitchpattern_legend: (a: number, b: number) => void;
    readonly stitchpattern_moved: (a: number) => number;
    readonly stitchpattern_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly stitchpattern_originalLastWord: (a: number, b: number) => void;
    readonly stitchpattern_pdf: (a: number, b: number, c: number, d: number) => void;
    readonly stitchpattern_rows: (a: number) => number;
    readonly stitchpattern_seenDifference: (a: number) => number;
    readonly stitchpattern_width: (a: number) => number;
    readonly stitchsharelegend_corrected: (a: number) => number;
    readonly stitchsharelegend_correctedRow: (a: number) => number;
    readonly stitchsharelegend_member: (a: number) => number;
    readonly stitchsharelegend_set: (a: number, b: number) => void;
    readonly stitchsharelegend_share: (a: number, b: number) => void;
    readonly stitchsharelegend_threshold: (a: number) => number;
    readonly stitchshares_count: (a: number) => number;
    readonly stitchshares_height: (a: number) => number;
    readonly stitchshares_legend: (a: number, b: number, c: number) => void;
    readonly stitchshares_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly stitchshares_originalLastWord: (a: number, b: number) => void;
    readonly stitchshares_pdf: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly stitchshares_rows: (a: number, b: number) => number;
    readonly stitchshares_seenDifference: (a: number, b: number, c: number) => void;
    readonly stitchshares_width: (a: number) => number;
    readonly stitchsizes_across: (a: number, b: number) => number;
    readonly stitchsizes_centimetresAcross: (a: number, b: number, c: number) => void;
    readonly stitchsizes_centimetresDown: (a: number, b: number, c: number) => void;
    readonly stitchsizes_count: (a: number) => number;
    readonly stitchsizes_detailedFrom: (a: number) => number;
    readonly stitchsizes_down: (a: number, b: number) => number;
    readonly stitchsizes_fewestAcross: (a: number) => number;
    readonly stitchsizes_fewestCentimetres: (a: number, b: number) => void;
    readonly stitchsizes_first: (a: number) => number;
    readonly stitchsizes_longSide: (a: number, b: number, c: number) => void;
    readonly stitchsizes_mostAcross: (a: number) => number;
    readonly stitchsizes_mostCentimetres: (a: number, b: number) => void;
    readonly stitchsizes_name: (a: number, b: number, c: number) => void;
    readonly stitchsizes_new: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly stitchsizes_shortSide: (a: number, b: number, c: number) => void;
    readonly stitchsizes_typedWidth: (a: number, b: number) => number;
    readonly typedhint_letters: (a: number, b: number) => void;
    readonly typedhint_said: (a: number, b: number) => void;
    readonly typedhint_wordEnds: (a: number) => number;
    readonly typedhint_words: (a: number, b: number) => void;
    readonly walletCoins: (a: number) => void;
    readonly walletcheck_derived: (a: number, b: number) => void;
    readonly walletcheck_matched: (a: number) => number;
    readonly walletcheck_path: (a: number, b: number) => void;
    readonly walletcheck_warning: (a: number, b: number) => void;
    readonly walletevidence_accountKey: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly walletevidence_bitcoinAddress: (a: number, b: number, c: number, d: number) => void;
    readonly walletevidence_check: (a: number, b: number, c: number, d: number) => void;
    readonly walletevidence_coinAddress: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly walletevidence_coins: (a: number, b: number) => void;
    readonly walletevidence_masterFingerprint: (a: number, b: number, c: number) => void;
    readonly walletevidence_masterKey: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly walletevidence_publicKey: (a: number, b: number, c: number, d: number) => void;
    readonly walletevidence_recovery: (a: number, b: number, c: number) => void;
    readonly walletevidence_wif: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly walletplace_network: (a: number, b: number) => void;
    readonly walletplace_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly wordHint: (a: number, b: number, c: number) => void;
    readonly wordLookup: (a: number, b: number, c: number) => void;
    readonly wordTable: (a: number, b: number, c: number) => void;
    readonly wordrow_english: (a: number, b: number) => void;
    readonly wordrow_index: (a: number) => number;
    readonly wordrow_unicodeHex: (a: number, b: number) => void;
    readonly writeShare: (a: number, b: number, c: number) => void;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_export3: (a: number) => void;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export4: (a: number, b: number, c: number) => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;
