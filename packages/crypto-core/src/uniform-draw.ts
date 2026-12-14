// Whole numbers and list entries drawn without bias from a source of random bytes. A number below
// `count` reads the fewest whole bytes that can hold count - 1, big-endian; a value at or above
// the largest multiple of `count` those bytes reach is drawn again (rejection sampling), so that
// every number below `count` stands for the same number of byte patterns. The bytes come from the
// browser's cryptographic generator (CORE-46); a test passes its own source through the same
// parameter. CharacterPasswordRecipe.make (character-password.ts) keeps its own loop of the same
// rule: it comes with MHFE while this module comes with MnemoCode, it takes a secret password's
// bytes in batches that it wipes, and it draws a whole password again when one misses a kind.
import { ErrorCatalog } from "./error-catalog.js";
import { CheckedRandomByteSource, type RandomBytes } from "./random-byte-source.js";
import { secureRandomBytes } from "./secure-random.js";

/** Values of one random byte. */
const BYTE_VALUES = 256;
/** The most choices of one draw: what four bytes hold, which a double still counts exactly. */
const MOST_CHOICES = BYTE_VALUES ** 4;
/**
 * Draws of one number before the source is refused (CORE-50). Fewer than half of the values drop,
 * so an honest source fails 64 draws in a row with a chance below 2^-64; only a broken source,
 * such as one that repeats a dropped value, reaches the bound.
 */
const MOST_DRAWS = 64;

const ERRORS = new ErrorCatalog("core.uniform-draw", {
  choices: {
    kind: "range",
    text: () => "A random choice needs a whole number of choices from 1 to 2^32.",
  },
  random: () => "The random generator gave no usable number. Try again.",
});

/** The fewest whole bytes whose values reach `count`: none for a single choice. */
function byteWidth(count: number): number {
  let width = 0;
  while (BYTE_VALUES ** width < count) width += 1;
  return width;
}

/** Draws whole numbers below a bound, and entries of a list, each choice equally likely. */
export class UniformDraw {
  readonly #source: CheckedRandomByteSource;

  /**
   * `randomBytes` is only for a test's deterministic source; a page always uses the browser's
   * cryptographic generator.
   */
  constructor(randomBytes: RandomBytes = secureRandomBytes) {
    this.#source = new CheckedRandomByteSource(randomBytes);
  }

  /**
   * A whole number from 0 to `count` - 1. Refuses a count that is no whole number from 1 to 2^32
   * (core.uniform-draw.choices), and a source that gives no usable value in 64 draws
   * (core.uniform-draw.random).
   */
  below(count: number): number {
    if (!Number.isSafeInteger(count) || count < 1 || count > MOST_CHOICES)
      throw ERRORS.create("choices", []);
    const width = byteWidth(count);
    const span = BYTE_VALUES ** width;
    const limit = span - (span % count);
    for (let draw = 0; draw < MOST_DRAWS; draw += 1) {
      const bytes = this.#source.bytes(width);
      const value = bytes.reduce((total, byte) => total * BYTE_VALUES + byte, 0);
      // The source's contract leaves the wipe to its caller.
      bytes.fill(0);
      if (value < limit) return value % count;
    }
    throw ERRORS.create("random", []);
  }

  /** One entry of `values`; refuses an empty list as below() refuses no choice. */
  pick<T>(values: readonly T[]): T {
    // below() returns an index of the list, whose entries are all T.
    return values[this.below(values.length)] as T;
  }
}
