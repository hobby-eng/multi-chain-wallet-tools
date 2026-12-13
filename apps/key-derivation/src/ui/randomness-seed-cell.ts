// The Randomness & seed cell of the Deriver's release passport: where new phrases come from and how
// a phrase becomes a seed. Every value is read from the code that does it, so the cell cannot
// drift from it; a failed randomness health check shows in the Self-test cell instead.
import { BIP39_SEED_ITERATIONS, BIP39_WORD_BITS } from "@ckd/core/bip39-parameters.js";
import { NFKD_UNICODE_VERSION } from "@ckd/core/unicode-nfkd.js";

/** Each line of the cell: what it names, and its value. */
const FACTS: readonly (readonly [string, string])[] = Object.freeze([
  // packages/crypto-core/src/secure-random.ts draws every new phrase and password.
  ["Randomness source", "Web Crypto getRandomValues"],
  ["Seed derivation", `PBKDF2-HMAC-SHA512 · ${BIP39_SEED_ITERATIONS} rounds`],
  ["Normalization", `NFKD · Unicode ${NFKD_UNICODE_VERSION}`],
  ["Wordlist", `BIP39 English · ${2 ** BIP39_WORD_BITS} words`],
]);

/** Writes the facts into `list`, a <dl> whose keys and values line up in two columns. */
export function showRandomnessAndSeed(list: HTMLElement): void {
  list.replaceChildren(
    ...FACTS.flatMap(([key, value]) => {
      const term = list.ownerDocument.createElement("dt");
      term.textContent = key;
      const description = list.ownerDocument.createElement("dd");
      description.textContent = value;
      return [term, description];
    }),
  );
}
