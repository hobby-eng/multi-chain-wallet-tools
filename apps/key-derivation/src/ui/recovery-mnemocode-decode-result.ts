// What Decode shows of a phrase it gave back: the record's facts, what repair words put right, the
// phrase with its fingerprint, the phrases of the Original Seedshift without its last word, or a
// phrase whose checksum fails with the shorter phrases its first codes give. Every action of a
// result belongs to the inputs it was made for (`current`).
import { fingerprintWithoutPassphrase } from "@ckd/recovery-backup/fingerprint.js";
import type { MnemoCodeDecodeResult } from "@ckd/recovery-backup/mnemocode.js";
import { mnemocode } from "@ckd/recovery-backup/mnemocode-engine.js";
import { Masking } from "@ckd/recovery-backup/mnemocode-facts.js";
import {
  appendMetadata,
  appendRecoveredFingerprint,
  renderInvalidMnemonic,
  renderLastWordCandidates,
  renderShorterPhrases,
} from "./recovery-mnemocode-results.js";
import { appendRepairReport } from "./recovery-mnemocode-repair-words.js";
import {
  paragraph,
  renderRecoveredMnemonic,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";

export class DecodeResultView {
  readonly #context: RecoveryFeatureContext;
  readonly #result: HTMLElement;

  constructor(context: RecoveryFeatureContext, result: HTMLElement) {
    this.#context = context;
    this.#result = result;
  }

  /** All result variants, including lists and invalid readings, lose their Copy action together. */
  copy(current: () => boolean): (value: string) => Promise<void> {
    return async (value) => {
      if (current()) await this.#context.writeClipboard(value);
    };
  }

  /** Shows `result`; `passphrase` is the BIP39 passphrase a search found the phrase with. */
  show(result: MnemoCodeDecodeResult, current: () => boolean, passphrase?: string): void {
    appendMetadata(this.#result, result.mode, result.format);
    appendRepairReport(this.#result, result.repair);
    const copy = this.copy(current);
    if (result.candidates !== undefined) {
      this.#showCandidates(result.candidates, current);
      return;
    }
    if (result.mnemonic === undefined) return;
    if (!result.checksumValid) {
      renderInvalidMnemonic(this.#result, result.mnemonic, copy, current);
      renderShorterPhrases(
        this.#result,
        (result.shorter ?? []).map(({ words, mnemonic }) => ({
          words,
          fingerprint: fingerprintWithoutPassphrase(mnemonic, this.#context.mnemonicToSeed),
        })),
      );
      return;
    }
    // A masked phrase with a valid checksum confirms no date: either Seedshift gives one for most.
    if (Masking.of(result.mode).masked) {
      const warning = document.createElement("div");
      warning.className = "warning-callout";
      warning.textContent =
        "Not verified: wrong dates can give a valid phrase, so they are not detected. Compare the " +
        "fingerprint below with your wallet, or a known address after Use in Generate & Derive; the " +
        "fingerprint is for the phrase without a BIP39 passphrase.";
      this.#result.append(warning);
    }
    appendRecoveredFingerprint(
      this.#result,
      fingerprintWithoutPassphrase(result.mnemonic, this.#context.mnemonicToSeed),
    );
    renderRecoveredMnemonic(
      this.#result,
      result.mnemonic,
      copy,
      passphrase === undefined
        ? this.#context.useMnemonicInDeriver
        : (mnemonic) => this.#context.useMnemonicInDeriver(mnemonic, passphrase),
      this.#context.mnemonicToSeed,
      passphrase ?? "",
      current,
    );
  }

  /** Each phrase's fingerprint, by MnemoCode: two seeds at most. */
  #showCandidates(candidates: readonly string[], current: () => boolean): void {
    let fingerprints: string[];
    try {
      const binding = mnemocode();
      fingerprints = candidates.map((candidate) => binding.masterFingerprint(candidate, undefined));
    } catch (cause) {
      if (!current()) return;
      this.#result.append(
        paragraph(
          cause instanceof Error ? cause.message : "The fingerprints failed.",
          "warning-callout",
        ),
      );
      return;
    }
    if (!current()) return;
    renderLastWordCandidates(this.#result, candidates, fingerprints, this.copy(current), current);
  }
}
