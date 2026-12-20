const DEFAULT_CONCURRENCY_MAXIMUM = 5;
const MAX_INTEGER_TEXT_UNITS = 64;
// Native number controls use decimal notation, including fractions and exponents: "2.0" and "2e0"
// write 2. The parts of such text, read digit by digit so that no rounding admits another number.
const DECIMAL_NUMBER_TEXT = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/iu;
/** The most digits a safe integer has (Number.MAX_SAFE_INTEGER, 9007199254740991). */
const SAFE_INTEGER_DIGITS = 16;

/** Invalid integer text; its value is never included in the failure. */
export class IntegerInputError extends Error {
  readonly code: "input.integer.invalid" | "input.integer.text-size";
  constructor(
    label: string,
    minimum: number,
    maximum?: number,
    code: IntegerInputError["code"] = "input.integer.invalid",
  ) {
    super(
      code === "input.integer.text-size"
        ? `${label} text must fit ${MAX_INTEGER_TEXT_UNITS} characters.`
        : maximum === undefined
          ? `${label} must be a whole number of at least ${minimum}.`
          : `${label} must be an integer from ${minimum} to ${maximum}.`,
    );
    this.name = "IntegerInputError";
    this.code = code;
  }
}

/** One bounded numeric conversion for native controls and other text front ends. */
export class IntegerInput {
  /** Maximum raw UTF-16 code units, checked before trimming or numeric conversion. */
  static get maximumTextUnits(): number {
    return MAX_INTEGER_TEXT_UNITS;
  }

  /**
   * The safe integer that decimal `text` writes exactly, such as 7 for "7", " 7 ", "7.00" or "0.7e1",
   * or NaN for any other text: an empty field, a fraction that is not zero however small
   * ("1.0000000000000000001"), a number beyond Number.MAX_SAFE_INTEGER, or another notation. The
   * one rule for reading a typed whole number (AUD-038-FUN002); a reader that refuses with its own
   * words checks the range of the result itself.
   */
  static wholeNumber(text: string): number {
    const parts = DECIMAL_NUMBER_TEXT.exec(text.trim());
    if (parts === null) return Number.NaN;
    const [, sign = "", whole = "", fraction = "", exponentText = "0"] = parts;
    if (whole === "" && fraction === "") return Number.NaN;
    const exponent = Number(exponentText);
    // The value is `digits` times ten to the power `shift`, read without rounding.
    const significant = `${whole}${fraction}`.replace(/^0+/u, "");
    const digits = significant.replace(/0+$/u, "");
    if (digits === "") return 0;
    const shift = exponent - fraction.length + (significant.length - digits.length);
    if (!Number.isSafeInteger(shift) || shift < 0 || digits.length + shift > SAFE_INTEGER_DIGITS)
      return Number.NaN;
    const magnitude = BigInt(digits) * 10n ** BigInt(shift);
    if (magnitude > BigInt(Number.MAX_SAFE_INTEGER)) return Number.NaN;
    return sign === "-" ? -Number(magnitude) : Number(magnitude);
  }

  /** Parse a nonempty safe integer; label is caller-controlled public field metadata, never input text. */
  static parse(value: unknown, label: string, minimum = 0, maximum?: number): number {
    if (typeof value === "string" && value.length > MAX_INTEGER_TEXT_UNITS)
      throw new IntegerInputError(label, minimum, maximum, "input.integer.text-size");
    if (
      !Number.isSafeInteger(minimum) ||
      !Number.isSafeInteger(maximum ?? Number.MAX_SAFE_INTEGER) ||
      minimum > (maximum ?? Number.MAX_SAFE_INTEGER) ||
      typeof value !== "string"
    )
      throw new IntegerInputError(label, minimum, maximum);
    const parsed = IntegerInput.wholeNumber(value);
    if (
      !Number.isSafeInteger(parsed) ||
      parsed < minimum ||
      parsed > (maximum ?? Number.MAX_SAFE_INTEGER)
    )
      throw new IntegerInputError(label, minimum, maximum);
    return parsed;
  }

  /** Admit a positive worker count under the caller's explicit concurrency bound. */
  static concurrency(
    value: unknown,
    label = "Concurrency",
    maximum = DEFAULT_CONCURRENCY_MAXIMUM,
  ): number {
    return IntegerInput.parse(value, label, 1, maximum);
  }
}

/** Compatibility entry; an optional upper bound shares the same admission used by native fields. */
export const parseInteger = IntegerInput.parse.bind(IntegerInput);
/** Compatibility entry for positive bounded concurrency. */
export const parseConcurrency = IntegerInput.concurrency.bind(IntegerInput);
