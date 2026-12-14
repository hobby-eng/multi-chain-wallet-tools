// A password of random characters from the kinds of characters a person chooses, as ordinary
// password generators make one. MHFE's own generator has one fixed alphabet without look-alike
// characters, so the page makes this kind itself. Each character is drawn without bias from the
// browser's cryptographic generator (CORE-46), and a password that misses a chosen kind is drawn
// again whole: every password that holds each chosen kind is then equally likely, and its strength
// is the logarithm of how many such passwords there are.
import { ErrorCatalog } from "./error-catalog.js";
import { CheckedRandomByteSource, type RandomBytes } from "./random-byte-source.js";
import { SecretValue } from "./secret-value.js";
import { secureRandomBytes } from "./secure-random.js";
import {
  CHARACTER_CLASSES,
  LEAST_PASSWORD_BITS,
  LOOK_ALIKES,
  MOST_PASSWORD_CHARACTERS,
  type CharacterClass,
} from "./character-password-values.js";

/** Whether a recipe leaves out the characters of LOOK_ALIKES. */
export interface CharacterOptions {
  readonly avoidLookAlikes?: boolean;
}

/** Random bytes asked for at a time: room for the longest password with the bytes dropped. */
const BATCH_BYTES = 2 * MOST_PASSWORD_CHARACTERS;
/**
 * Batches drawn before the source is refused (CORE-50). An honest source keeps at least 67% of its
 * bytes and gives a password with every chosen kind at least once in two tries, so a password
 * needs one or two batches; a thousand fail only for a source that is broken or not random.
 */
const MOST_BATCHES = 1000;
/** Values of a random byte; a byte at or above the largest multiple of an alphabet's size drops. */
const BYTE_VALUES = 256;

const ERRORS = new ErrorCatalog("core.character-password", {
  classes: () => "Choose at least one kind of character.",
  length: {
    kind: "range",
    text: (least: number) =>
      `Choose a length from ${least} to ${MOST_PASSWORD_CHARACTERS} characters for these characters.`,
  },
  random: () => "The random generator gave no usable password. Try again.",
});

/**
 * The kinds chosen, once each, in the order of CHARACTER_CLASSES, with their characters, less the
 * look-alikes where they are avoided; refuses none.
 */
function chosenClasses(
  classes: Iterable<CharacterClass>,
  { avoidLookAlikes = false }: CharacterOptions,
): { readonly id: CharacterClass; readonly characters: string }[] {
  const wanted = new Set(classes);
  const chosen = CHARACTER_CLASSES.filter(({ id }) => wanted.has(id));
  if (chosen.length === 0) throw ERRORS.create("classes", []);
  return chosen.map(({ id, characters }) => ({
    id,
    characters: avoidLookAlikes
      ? characters
          .split("")
          .filter((character) => !LOOK_ALIKES.includes(character))
          .join("")
      : characters,
  }));
}

/**
 * log2 of how many passwords of `length` characters hold at least one character of each kind of
 * `sizes` characters: all passwords from their union, less, by inclusion and exclusion, those that
 * leave kinds out. -Infinity for a length shorter than the number of kinds, which holds none.
 */
function coveredBits(sizes: readonly number[], length: number): number {
  if (length < sizes.length) return -Infinity;
  const total = sizes.reduce((sum, size) => sum + size, 0);
  let share = 0;
  for (let left = 0; left < 1 << sizes.length; left += 1) {
    let missing = 0;
    let kinds = 0;
    sizes.forEach((size, index) => {
      if ((left & (1 << index)) === 0) return;
      missing += size;
      kinds += 1;
    });
    share += (kinds % 2 === 0 ? 1 : -1) * ((total - missing) / total) ** length;
  }
  return length * Math.log2(total) + Math.log2(share);
}

/**
 * The kinds of characters and the length of one password of random characters, checked when it is
 * made, and the passwords it draws.
 */
export class CharacterPasswordRecipe {
  /** The kinds, once each, in the order of CHARACTER_CLASSES. */
  readonly classes: readonly CharacterClass[];
  readonly length: number;
  /** The strength in bits: log2 of the passwords that hold every kind chosen. */
  readonly bits: number;
  /** Whether the characters of LOOK_ALIKES are left out. */
  readonly avoidsLookAlikes: boolean;
  readonly #alphabet: string;
  /** Where each kind ends in the alphabet, so that a drawn index names its kind. */
  readonly #ends: readonly number[];

  /**
   * Refuses no kind at all (core.character-password.classes), and a length that is no whole number
   * or that `lengths()` does not offer for these kinds and `options` (core.character-password.length).
   */
  constructor(classes: Iterable<CharacterClass>, length: number, options: CharacterOptions = {}) {
    const chosen = chosenClasses(classes, options);
    const offered = CharacterPasswordRecipe.lengths(
      chosen.map(({ id }) => id),
      options,
    );
    if (!offered.includes(length)) throw ERRORS.create("length", [Math.min(...offered)]);
    this.classes = Object.freeze(chosen.map(({ id }) => id));
    this.length = length;
    this.avoidsLookAlikes = options.avoidLookAlikes === true;
    this.#alphabet = chosen.map(({ characters }) => characters).join("");
    let end = 0;
    this.#ends = Object.freeze(chosen.map(({ characters }) => (end += characters.length)));
    this.bits = coveredBits(
      chosen.map(({ characters }) => characters.length),
      length,
    );
  }

  /**
   * The lengths offered for `classes` and `options`: every one from the shortest of at least
   * LEAST_PASSWORD_BITS to MOST_PASSWORD_CHARACTERS. Refuses no kind at all, as the constructor.
   */
  static lengths(
    classes: Iterable<CharacterClass>,
    options: CharacterOptions = {},
  ): readonly number[] {
    const sizes = chosenClasses(classes, options).map(({ characters }) => characters.length);
    const lengths: number[] = [];
    for (let length = 1; length <= MOST_PASSWORD_CHARACTERS; length += 1)
      if (coveredBits(sizes, length) >= LEAST_PASSWORD_BITS) lengths.push(length);
    return Object.freeze(lengths);
  }

  /**
   * A new password, owned by the caller, who wipes it. `randomBytes` is only for a test's
   * deterministic source; a page always uses the browser's cryptographic generator. Refuses a
   * source that yields no password within its bound (core.character-password.random).
   */
  make(randomBytes: RandomBytes = secureRandomBytes): SecretValue<string> {
    const source = new CheckedRandomByteSource(randomBytes);
    const size = this.#alphabet.length;
    const limit = BYTE_VALUES - (BYTE_VALUES % size);
    const every = (1 << this.#ends.length) - 1;
    const codes = new Uint8Array(this.length);
    let filled = 0;
    let seen = 0;
    try {
      for (let batch = 0; batch < MOST_BATCHES; batch += 1) {
        const bytes = source.bytes(BATCH_BYTES);
        try {
          for (const byte of bytes) {
            if (byte >= limit) continue;
            const index = byte % size;
            codes[filled] = this.#alphabet.charCodeAt(index);
            seen |= 1 << this.#ends.findIndex((end) => index < end);
            filled += 1;
            if (filled < this.length) continue;
            if (seen === every) return SecretValue.text(String.fromCharCode(...codes));
            // A kind is missing: the whole password is drawn again.
            filled = 0;
            seen = 0;
          }
        } finally {
          bytes.fill(0);
        }
      }
      throw ERRORS.create("random", []);
    } finally {
      codes.fill(0);
    }
  }
}
