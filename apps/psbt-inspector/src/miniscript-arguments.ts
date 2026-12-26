import { hexToBytes, secp256k1 } from "@ckd/core/crypto.js";
import { defined } from "@ckd/core/defined.js";
import { findMatchingClose } from "./balanced-syntax.js";
import { DESCRIPTOR_FRAGMENTS, HASHLOCK_KINDS, type HashlockKind } from "./descriptor-fragments.js";

// The fragment arguments that Bitcoin Core's Miniscript parser (miniscript.h, BIP379) refuses but
// the pinned compiler still turns into a script. A required hashlock whose digest has another
// length than its hash can never be satisfied, so an address built from it would strand the funds
// (AUD-039-FUN001). Every route that compiles a policy, and so shows or exports one, checks these
// arguments first; the compiler checks the ranges of timelocks and thresholds itself.

/** The length of the digest each hashlock fragment compares with, in bytes. */
const HASHLOCK_DIGEST_BYTES: Readonly<Record<HashlockKind, number>> = {
  sha256: 32,
  hash256: 32,
  ripemd160: 20,
  hash160: 20,
};

/** The key encoding a Miniscript context takes for its literal keys. */
export type MiniscriptKeyForm = "x-only" | "compressed" | "compressed-or-uncompressed";

const KEY_PATTERNS: Readonly<Record<MiniscriptKeyForm, RegExp>> = {
  "x-only": /^[0-9a-fA-F]{64}$/u,
  compressed: /^(?:02|03)[0-9a-fA-F]{64}$/u,
  "compressed-or-uncompressed": /^(?:(?:02|03)[0-9a-fA-F]{64}|04[0-9a-fA-F]{128})$/u,
};

/** Hexadecimal of 32 bytes or more: a key, or a digest, whose bytes the case does not change. */
const LONG_HEX = /(?<![0-9a-zA-Z_])[0-9a-fA-F]{64,}(?![0-9a-zA-Z_])/gu;

/**
 * `miniscript` with its literal keys in lower case. The analyzer compares keys as text, so a key
 * written once in lower and once in upper case passed as two keys, and the policy got an address
 * whose descriptor Bitcoin Core refuses (AUD-046-FUN001).
 */
export function withCanonicalKeys(miniscript: string): string {
  return miniscript.replaceAll(LONG_HEX, (hex) => hex.toLowerCase());
}

/**
 * The argument text of every fragment of `names` in `miniscript`, nested ones included, matched by
 * balanced parentheses. A name that ends a longer one (`multi` in `sortedmulti`) is not a match.
 */
function fragmentArguments(
  miniscript: string,
  names: readonly string[],
): { name: string; body: string }[] {
  const pattern = new RegExp(`(?<![a-z0-9_])(${names.join("|")})\\(`, "gu");
  return Array.from(miniscript.matchAll(pattern), (match) => {
    const name = defined(match[1]);
    const open = match.index + name.length;
    const close = findMatchingClose(miniscript, open, "(", ")", "Miniscript");
    return { name, body: miniscript.slice(open + 1, close) };
  });
}

/**
 * Refuses a hashlock digest that is not exactly the length its hash gives, in bytes written as
 * hexadecimal of either case: 32 for sha256 and hash256, 20 for ripemd160 and hash160.
 */
export function assertHashlockDigest(kind: HashlockKind, digest: string): void {
  const bytes = HASHLOCK_DIGEST_BYTES[kind];
  if (!new RegExp(`^(?:[0-9a-fA-F]{2}){${bytes}}$`, "u").test(digest))
    throw new Error(
      `Invalid hashlock: ${kind}() requires exactly ${bytes} digest bytes encoded as hexadecimal.`,
    );
}

/**
 * Refuses every fragment argument of `miniscript` that Bitcoin Core refuses and the compiler does
 * not: a hashlock digest of another length (assertHashlockDigest), and a timelock or threshold
 * written other than in decimal digits (`+5`, `1e3`, `0x10`, `1.0`).
 */
export function assertMiniscriptArguments(miniscript: string): void {
  for (const kind of HASHLOCK_KINDS)
    for (const { body } of fragmentArguments(miniscript, [kind])) assertHashlockDigest(kind, body);
  const numbered = [
    ...DESCRIPTOR_FRAGMENTS.names("timelocks"),
    ...DESCRIPTOR_FRAGMENTS.names("numericFirst"),
  ];
  for (const { name, body } of fragmentArguments(miniscript, numbered)) {
    const [number = ""] = body.split(",");
    if (!/^[0-9]+$/u.test(number))
      throw new Error(
        `Invalid ${name}() argument: write its number in decimal digits only, as Bitcoin Core reads it.`,
      );
  }
}

/** Refuses a literal key of `miniscript` that is not a secp256k1 point in the context's encoding. */
export function assertMiniscriptKeys(miniscript: string, form: MiniscriptKeyForm): void {
  const multisig = DESCRIPTOR_FRAGMENTS.names("multisig");
  const keyed = [...DESCRIPTOR_FRAGMENTS.names("scriptKeys"), ...multisig];
  for (const { name, body } of fragmentArguments(miniscript, keyed)) {
    const values = body.split(",");
    for (const key of multisig.includes(name) ? values.slice(1) : values) {
      if (!KEY_PATTERNS[form].test(key))
        throw new Error("Invalid public key for the selected Miniscript context.");
      try {
        secp256k1.Point.fromBytes(hexToBytes(form === "x-only" ? `02${key}` : key));
      } catch {
        throw new Error("Invalid public key: not a secp256k1 point.");
      }
    }
  }
}
