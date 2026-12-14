// The kinds of characters and the lengths of a password of random characters
// (character-password.ts), apart from its code, since the page build reads them too and imports
// no other module.

/**
 * The kinds of characters, in the order a page lists them: `name` is how a page names the kind.
 * The symbols are the 32 punctuation characters of printable ASCII, U+0021 to U+007E without
 * letters and digits; the space is left out, since one at an end is easily lost from a copy.
 */
export const CHARACTER_CLASSES = [
  { id: "lower", name: "a–z", characters: "abcdefghijklmnopqrstuvwxyz" },
  { id: "upper", name: "A–Z", characters: "ABCDEFGHIJKLMNOPQRSTUVWXYZ" },
  { id: "digits", name: "0–9", characters: "0123456789" },
  { id: "symbols", name: "symbols", characters: "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~" },
] as const;

/** One kind of characters, by its id in CHARACTER_CLASSES. */
export type CharacterClass = (typeof CHARACTER_CLASSES)[number]["id"];

/**
 * The characters left out to avoid look-alikes, which are easily confused when a password is read
 * back from paper. The letters and digits are those mhfe's own random characters leave out (mhfe
 * src/new_password.rs, CHARACTERS: 0 and O, 1, l and I), so that a–z, A–Z and 0–9 without them
 * are exactly its 57 characters; a change there goes here too. Of the symbols, | reads as l, 1 or
 * I, ` as ' and " as two of them.
 */
export const LOOK_ALIKES = '0O1lI|`"';

/**
 * The least strength of a password made here, in bits: that of five dice words, the default of
 * `mhfe password` (about 64.6 bits), rounded down. A shorter length is not offered.
 */
export const LEAST_PASSWORD_BITS = 64;
/** The longest password made here, as MHFE's own random characters go up to 64. */
export const MOST_PASSWORD_CHARACTERS = 64;
/** The length chosen at first: sixteen, as MHFE's own random characters. */
export const DEFAULT_PASSWORD_CHARACTERS = 16;
