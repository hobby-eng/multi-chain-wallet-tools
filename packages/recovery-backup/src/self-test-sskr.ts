// The SSKR panel's startup known answers, through MnemoCode's WebAssembly as the panel calls it
// (sskr.ts): the published grouped vector restores its secret, and shares of a public phrase in
// either form restore it.
import { hexToBytes } from "@noble/hashes/utils.js";
import type { CryptoSelfTestReport } from "@ckd/self-test-types";
import { entropyToEnglishMnemonic } from "@ckd/core/bip39.js";
import { loadMnemoCode } from "./mnemocode-module.js";
import { restoreSskrShares, splitSskrShares } from "./sskr.js";
import { expectText, now } from "./self-test-helpers.js";

/**
 * The official grouped SSKR test vector of Blockchain Commons' BCR-2020-011: its five shares in
 * two groups restore the secret below. A published answer catches a fault that a round trip
 * through the same code would hide.
 */
const PUBLISHED_SHARES = [
  "ur:sskr/gogrrsbyadaefmnlbnctaaecvoqdfnjpbzecstfgaxtifpsskbfw",
  "ur:sskr/gogrrsbyadaohtrygabavahphnlrlpmkghwyiojkjtkpmdkncfjp",
  "ur:sskr/gogrrsbybgaefywsfefhiymofseyihfremkivwsogrespmclwepd",
  "ur:sskr/gogrrsbybgaootkoehgoztzcreloknrfvawyinssrksnmedtfmks",
  "ur:sskr/gogrrsbybgaaiaeenbuyksetonswsstduoprvwrphkbytlfzlyca",
];
/** The secret of BCR-2020-011's grouped vector. */
const PUBLISHED_SECRET = "7daa851251002874e1a1995f0897e6b1";
/** BIP39's public test phrase of 16 bytes 00..0f. */
const PUBLIC_ENTROPY = "000102030405060708090a0b0c0d0e0f";

export async function runSskrSelfTest(): Promise<CryptoSelfTestReport> {
  const started = now();
  await loadMnemoCode();
  const forms = [
    ["ur", "SSKR Compact UR encode/decode"],
    ["words", "SSKR Bytewords encode/decode"],
  ] as const;
  const checks = ["SSKR BCR-2020-011 grouped vector", ...forms.map(([, label]) => label)];
  expectText(
    "SSKR BCR-2020-011 grouped vector",
    restoreSskrShares(PUBLISHED_SHARES).phrase,
    entropyToEnglishMnemonic(hexToBytes(PUBLISHED_SECRET)),
  );
  const phrase = entropyToEnglishMnemonic(hexToBytes(PUBLIC_ENTROPY));
  for (const [form, label] of forms) {
    const [first, , third] = splitSskrShares(phrase, 1, [{ threshold: 2, count: 3 }], form);
    if (first === undefined || third === undefined) throw new Error(`${label} failed.`);
    expectText(label, restoreSskrShares([first, third]).phrase, phrase);
  }
  return { passed: true, checks, durationMs: Math.round(now() - started) };
}
