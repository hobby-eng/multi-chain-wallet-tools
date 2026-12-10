// Private keys split over the lines of a batch, as a document wraps them or a person writes them in
// groups, each line of which a one-line check would pass: lines of hex that hold a key's number of
// digits or join into a private key in DER, a key file's CBOR or an extended Ed25519 key, base58
// parts that join into a key that a checksum or a key check confirms, and the start of a secret
// key with a known prefix. public-input-guard.ts runs them on a batch's non-empty lines after its
// one-line checks. What they do not join, the documents list (SECURITY.md).
import {
  base58Part,
  compactText,
  confirmsBase58Key,
  hexLineDigits,
  isBase58KeyLength,
  isCborKeyHex,
  isExtendedEd25519Hex,
  isPublicExtendedKey,
  LONGEST_BASE58_KEY,
  looksLikeDerPrivateKey,
  SECRET_PREFIX_CHARACTERS,
  SHORTEST_EXTENDED_KEY,
  startsWithSecretKeyPrefix,
} from "./key-forms.js";
import { SEC1_KEY_HEX } from "@ckd/core/key-text.js";

/**
 * The hex lengths of the complete values the tools take one per line, whatever they hold: a HASH160
 * or an EVM address (40), and an Orchard incoming or full viewing key (128 and 192).
 */
const ANY_HEX_VALUE_LENGTHS: ReadonlySet<number> = new Set([40, 128, 192]);
/**
 * A public key in DER as Hedera's lookups take one: a SEQUENCE of the line's own length, the
 * Ed25519 key's (88 hex, from 302a) or the ECDSA key's (94 hex, from 302d).
 */
const DER_PUBLIC_KEY_HEX = /^30(?:2a[0-9a-f]{84}|2d[0-9a-f]{90})$/iu;
/** A private key's 32 bytes in hex: hex lines that hold a whole number of such keys can hold one. */
const SPLIT_KEY_HEX_LENGTH = 64;
/** The longest private key in DER that the hex lines are joined into (SEC1 with its public key). */
const LONGEST_DER_PRIVATE_KEY_HEX = 512;
/**
 * The most base58 parts one join takes: a key of any of the forms wrapped at five characters a line
 * or more (an extended key's 111 in 23 lines), with one other line among its parts. The bound keeps
 * a long list of short names from costing the screen many decodes.
 */
const MOST_BASE58_PARTS = 24;

/**
 * Whether a line of only hex is a complete value the tools take one per line: one of
 * ANY_HEX_VALUE_LENGTHS, a SEC1 public key (66 hex from 02 or 03, 130 from 04) or a public key in
 * DER (DER_PUBLIC_KEY_HEX). A line of only hex of another form is a part of something longer.
 */
function isCompleteHexValue(hex: string): boolean {
  return (
    ANY_HEX_VALUE_LENGTHS.has(hex.length) || SEC1_KEY_HEX.test(hex) || DER_PUBLIC_KEY_HEX.test(hex)
  );
}

/**
 * Whether `hex`, lines of hex joined, is a private key of a form that need not hold a whole number
 * of 32-byte keys, or whose parts can each be a complete value: a private key in DER, a key's CBOR
 * as a key file holds it (5820… is 34 bytes), or a BIP32-Ed25519 extended private key with its
 * public key, whose two halves have an Orchard incoming viewing key's length.
 */
function joinsPrivateKey(hex: string): boolean {
  return looksLikeDerPrivateKey(hex) || isCborKeyHex(hex) || isExtendedEd25519Hex(hex);
}

/** Lines of hex, consecutive or with single other lines between them (containsSplitHexKey). */
class HexLineRun {
  #lines = 0;
  #hexLength = 0;
  #lastPart = 0;
  /** For each remainder of the hex length modulo SPLIT_KEY_HEX_LENGTH, the first line count with it. */
  readonly #firstAt = new Map<number, number>([[0, 0]]);
  readonly #parts: string[] = [];

  /**
   * Adds the line `hex`; whether the lines after the first line count with the same remainder, up to
   * this one, are two or more and hold a part of something longer. They hold a multiple of
   * SPLIT_KEY_HEX_LENGTH, and every shorter such stretch that ends here lies inside them. Or whether
   * two or more lines that end here join into a private key of a joined form (joinsPrivateKey), in
   * their order or in reverse order (a key whose lines were pasted from its last).
   */
  endsSplitKey(hex: string): boolean {
    this.#lines += 1;
    this.#hexLength += hex.length;
    this.#parts.push(hex);
    if (!isCompleteHexValue(hex)) this.#lastPart = this.#lines;
    const remainder = this.#hexLength % SPLIT_KEY_HEX_LENGTH;
    const start = this.#firstAt.get(remainder);
    if (start === undefined) this.#firstAt.set(remainder, this.#lines);
    else if (this.#lines - start >= 2 && this.#lastPart > start) return true;
    return this.#endsJoinedPrivateKey();
  }

  #endsJoinedPrivateKey(): boolean {
    let joined = this.#parts.at(-1) ?? "";
    let reversed = joined;
    for (let at = this.#parts.length - 2; at >= 0; at -= 1) {
      const part = this.#parts[at] ?? "";
      joined = `${part}${joined}`;
      reversed = `${reversed}${part}`;
      if (joined.length > LONGEST_DER_PRIVATE_KEY_HEX) return false;
      if (joinsPrivateKey(joined) || joinsPrivateKey(reversed)) return true;
    }
    return false;
  }
}

/**
 * A key wrapped over lines of hex, as a document wraps it: two or more lines of hex (white space,
 * hyphens and 0x aside, blank lines skipped), consecutive or with single other lines between them,
 * one of them no complete value, that together hold a whole number of 32-byte keys, or that join
 * into a private key in DER, in their order or in reverse order. Each line alone would pass as a
 * DPNS name, a hash or an address. A list of complete values passes, and so does a list whose
 * shorter values do not add up to a key's length, such as a mistyped address among addresses.
 */
export function containsSplitHexKey(lines: readonly string[]): boolean {
  let run = new HexLineRun();
  let between = 0;
  for (const line of lines) {
    const hex = hexLineDigits(line);
    if (hex === undefined) {
      between += 1;
      if (between === 2) run = new HexLineRun();
    } else {
      between = 0;
      if (run.endsSplitKey(hex)) return true;
    }
  }
  return false;
}

/**
 * The base58 parts of `lines` (base58Part) in groups: two parts of a group stand on consecutive
 * lines, or have one line of other characters between them.
 */
function base58Groups(lines: readonly string[]): string[][] {
  const groups: string[][] = [];
  let group: string[] = [];
  let between = 0;
  for (const line of lines) {
    const part = base58Part(line);
    if (part === undefined) {
      between += 1;
      continue;
    }
    if (between > 1 && group.length > 0) {
      groups.push(group);
      group = [];
    }
    group.push(part);
    between = 0;
  }
  if (group.length > 0) groups.push(group);
  return groups;
}

/**
 * Whether `stretch`, consecutive parts of one group that hold `length` characters, joins into a
 * private key whole or with one inner part left out (a line between a key's halves). Only a join of
 * a key's length is decoded.
 */
function stretchHoldsBase58Key(stretch: readonly string[], length: number): boolean {
  if (isBase58KeyLength(length) && confirmsBase58Key(stretch.join(""))) return true;
  for (let inner = 1; inner < stretch.length - 1; inner += 1) {
    const left = length - (stretch[inner]?.length ?? 0);
    if (
      isBase58KeyLength(left) &&
      confirmsBase58Key([...stretch.slice(0, inner), ...stretch.slice(inner + 1)].join(""))
    )
      return true;
  }
  return false;
}

/**
 * Whether `parts`, one group, hold a base58 private key split over their lines
 * (stretchHoldsBase58Key). A stretch grows from each part until even leaving out its longest part
 * after the first leaves more than a key's characters, or it holds MOST_BASE58_PARTS.
 */
function groupHoldsBase58Key(parts: readonly string[]): boolean {
  for (let start = 0; start < parts.length; start += 1) {
    let length = 0;
    let longestLater = 0;
    const last = Math.min(parts.length, start + MOST_BASE58_PARTS) - 1;
    for (let end = start; end <= last; end += 1) {
      const partLength = parts[end]?.length ?? 0;
      length += partLength;
      if (stretchHoldsBase58Key(parts.slice(start, end + 1), length)) return true;
      if (end > start) longestLater = Math.max(longestLater, partLength);
      if (length - longestLater > LONGEST_BASE58_KEY) break;
    }
  }
  return false;
}

/**
 * A base58 private key split over lines: a WIF, a BIP38 key, an extended private key or an Ed25519
 * keypair whose parts stand on consecutive lines in their order (white space and hyphens aside),
 * with single other lines between them, or with one base58 line among them left out
 * (groupHoldsBase58Key). A list of addresses passes: their joins confirm no key.
 */
export function containsSplitBase58Key(lines: readonly string[]): boolean {
  return base58Groups(lines).some(groupHoldsBase58Key);
}

/**
 * The lines of `lines` that are parts of a public extended key wrapped over consecutive lines, an
 * xpub as the Scanner's watch-only input takes one: the one-line checks of a key's shape (a WIF's,
 * a BIP38 key's or a keypair's length) do not call them private.
 */
export function publicExtendedKeyLines(lines: readonly string[]): ReadonlySet<number> {
  const found = new Set<number>();
  lines.forEach((_text, start) => {
    let joined = "";
    for (let end = start; end < lines.length; end += 1) {
      const part = base58Part(lines[end] ?? "");
      if (part === undefined) return;
      joined += part;
      if (joined.length > LONGEST_BASE58_KEY) return;
      if (end > start && joined.length >= SHORTEST_EXTENDED_KEY && isPublicExtendedKey(joined))
        for (let at = start; at <= end; at += 1) found.add(at);
    }
  });
  return found;
}

/**
 * Whether a line of `lines` starts a secret key with a known prefix (startsWithSecretKeyPrefix),
 * alone or with the lines after it when the prefix itself is wrapped, as the first part of a key
 * split over lines.
 */
export function startsSecretKey(lines: readonly string[]): boolean {
  return lines.some((_line, at) => {
    let joined = "";
    for (let next = at; next < lines.length && joined.length < SECRET_PREFIX_CHARACTERS; next += 1)
      joined += compactText(lines[next] ?? "");
    return startsWithSecretKeyPrefix(joined);
  });
}
