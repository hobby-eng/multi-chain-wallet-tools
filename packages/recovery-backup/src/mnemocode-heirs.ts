// MnemoCode's sheet for heirs (its README, "Instructions for heirs") as the Deriver saves it: the
// words and the A5 or A6 layout are MnemoCode's (HeirPage of its WebAssembly); the Deriver supplies
// its route, the way through its own page to the seed phrase. The sheet holds no secret.
import { mnemocode } from "./mnemocode-engine.js";
import type { EncodedFormat, MaskingMode, ShareFormat } from "./mnemocode-facts.js";
import type { RepairWords } from "./mnemocode-repair.js";

/**
 * The way through a page, as an heir finds it. Each step that is followed by the dates writes
 * {dates} there: MnemoCode puts ", then" and the dates in its place, or nothing where none are
 * asked.
 */
export interface HeirRoute {
  /** The line under the title: which program made the sheet. */
  readonly subtitle: string;
  /** The one address that the sheet prints, once, in the `start` steps. */
  readonly address: string;
  /** The steps that get the program and start it offline. */
  readonly start: readonly string[];
  /**
   * The steps that open the restore of an encoded backup of `words` words made in `mode`, its codes
   * followed by `repair` repair words where it has them.
   */
  decode(mode: MaskingMode, words: number, repair: RepairWords): readonly string[];
  /** The steps that open the restore from shares and type `threshold` of them. */
  restore(mode: MaskingMode, threshold: number): readonly string[];
  /** The steps that read a cross-stitch pattern's legend in Decode. */
  pattern(mode: MaskingMode): readonly string[];
  /** The steps that read `threshold` share patterns' legends in the restore from shares. */
  patternShares(mode: MaskingMode, threshold: number): readonly string[];
  /** What to do when a digit of a date cannot be read. */
  readonly dateDigitHelp: string | undefined;
}

/** What the sheet says of the backup: its kind and form, its mode and how many dates. */
export interface HeirSheetFacts {
  readonly backup:
    | {
        readonly kind: "encoded";
        readonly format: EncodedFormat;
        readonly words: number;
        /** The repair words after the codes, which the sheet names; none where it has none. */
        readonly repair?: RepairWords;
      }
    | {
        readonly kind: "shares";
        readonly format: ShareFormat;
        readonly threshold: number;
        readonly count: number;
        /** The codes of one share on its cards, before the decoys, where its form has cards. */
        readonly codes?: number;
      }
    | { readonly kind: "pattern"; readonly words: number }
    | { readonly kind: "pattern-shares"; readonly threshold: number; readonly count: number };
  readonly mode: MaskingMode;
  readonly dates: number;
}

/** The two sizes that MnemoCode lays the sheet out in. */
export type HeirSheetSize = "a5" | "a6";

const HEIR_SHEET_FILE = "mnemocode-heirs.pdf";

/**
 * Makes MnemoCode's heir sheet: the steps by which an heir gets the phrase back from a backup, on
 * two pages of a PDF.
 */
export class MnemoCodeHeirSheets {
  readonly #route: HeirRoute;

  constructor(route: HeirRoute) {
    this.#route = route;
  }

  /** The route's steps to the phrase of the backup of `facts`. */
  #steps({ backup, mode }: HeirSheetFacts): readonly string[] {
    switch (backup.kind) {
      case "encoded":
        return this.#route.decode(mode, backup.words, backup.repair);
      case "shares":
        return this.#route.restore(mode, backup.threshold);
      case "pattern":
        return this.#route.pattern(mode);
      default:
        return this.#route.patternShares(mode, backup.threshold);
    }
  }

  /** The sheet for `facts`, two pages of `size`, as a PDF file. */
  render(
    facts: HeirSheetFacts,
    size: HeirSheetSize,
  ): { readonly fileName: string; readonly bytes: Uint8Array } {
    const { backup, mode, dates } = facts;
    using page = new (mnemocode().HeirPage)(
      this.#route.subtitle,
      this.#route.address,
      [...this.#route.start],
      [...this.#steps(facts)],
      this.#route.dateDigitHelp,
      size,
    );
    const bytes =
      backup.kind === "encoded"
        ? page.encodedSheet(backup.format, backup.words, mode, dates, backup.repair)
        : backup.kind === "shares"
          ? page.sharesSheet(
              backup.format,
              backup.threshold,
              backup.count,
              backup.codes ?? Number.NaN,
              mode,
              dates,
            )
          : backup.kind === "pattern"
            ? page.patternSheet(backup.words, mode, dates)
            : page.patternSharesSheet(backup.threshold, backup.count, mode, dates);
    return { fileName: HEIR_SHEET_FILE, bytes };
  }
}
