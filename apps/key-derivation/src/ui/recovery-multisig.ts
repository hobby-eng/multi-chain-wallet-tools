// Recover & Back Up: the addresses of a shared m-of-n wallet from its cosigners, each a recovery
// phrase with its passphrase or an account extended public key. The page turns phrases into seeds
// and the derivation worker builds the wallet (packages/coin-protocols/src/coins/multisig-wallet.ts),
// in batches of the most it builds at once (MultisigWalletBatches); the result is shown with the
// Deriver's result cards. The build's address types come from the page's options, so this module
// names no coin.
import { ResultMode } from "@ckd/ui/result-mode.js";
import { SecretToggle } from "@ckd/ui/secret-toggle.js";
import { CopyFeedback } from "@ckd/ui/copy-feedback.js";
import { BrowserTurn } from "@ckd/ui/browser-turn.js";
import type { MultisigCosignerInput, MultisigWalletOptions } from "@ckd/coins/multisig-wallet.js";
import { MAX_BIP32_INDEX } from "@ckd/core/bip32-limits.js";
import { clearDerivationResult } from "@ckd/core/secrets.js";
import { textLines } from "@ckd/core/text-lines.js";
import type { DerivationResult } from "@ckd/core/types.js";
import { installNumberedInput } from "@ckd/ui/dom.js";
import { rowFields } from "@ckd/recovery/address-search.js";
import { DerivationCancelledError } from "../workers/derive-client.js";
import { MultisigWalletBatches } from "./multisig-wallet-batches.js";
import type { RecoveryFeature } from "./recovery-feature.js";
import { InputRevision } from "./recovery-input-revision.js";
import { RecoveryPanelRun } from "./recovery-panel-run.js";
import { JobClock, TickingLine } from "./recovery-progress.js";
import { RecoverySecretLifecycle } from "./recovery-secret-lifecycle.js";
import {
  installSecretToggle,
  integer,
  required,
  type RecoveryFeatureContext,
} from "./recovery-workspace-shared.js";
import { renderResults, updateSecretVisibility } from "./results.js";
import { RenderedSecrets } from "./secrets.js";

/** An account extended public key, optionally with its [fingerprint/path] origin. */
const EXTENDED_KEY = /^(?:\[[0-9a-fA-F]{8}(?:\/[0-9]+['hH]?)*\])?[xt]pub[1-9A-HJ-NP-Za-km-z]+$/u;
const MAX_COSIGNERS = 20;
/** The most addresses one build gives: the page's own bound, met in batches of the core's most. */
const MAX_ADDRESSES = 1000;
const RESULT_WINDOW = 20;
const BUILDING = "Building the multisig wallet";

/**
 * The Cancel button of a running build, after Build multisig wallet and hidden while none runs.
 * The page makes it, so that the panel's markup stays as it is.
 */
function cancelButton(build: HTMLButtonElement): HTMLButtonElement {
  const cancel = build.ownerDocument.createElement("button");
  cancel.id = "cancel-multisig";
  cancel.type = "button";
  cancel.className = "secondary";
  cancel.textContent = "Cancel";
  cancel.hidden = true;
  cancel.dataset.doc = "deriver-multisig-run";
  build.after(cancel);
  return cancel;
}

class MultisigWallet {
  readonly #context: RecoveryFeatureContext;
  readonly #status = required<HTMLElement>("#multisig-status");
  readonly #button = required<HTMLButtonElement>("#run-multisig");
  readonly #cancel = cancelButton(this.#button);
  /** The status line of a running build, its elapsed time redrawn every second. */
  readonly #progress = new TickingLine();
  readonly #output = required<HTMLElement>("#multisig-output");
  readonly #summary = required<HTMLElement>("#multisig-summary");
  readonly #list = required<HTMLElement>("#multisig-results");
  readonly #notices = required<HTMLElement>("#multisig-notices");
  /** The page's one Basic/Advanced mode, which the switch above the built wallet sets too. */
  readonly #mode = ResultMode.of(document);
  readonly #reveal = required<HTMLButtonElement>("#toggle-multisig-private");
  readonly #scheme = required<HTMLSelectElement>("#multisig-scheme");
  readonly #path = required<HTMLSelectElement>("#multisig-path");
  readonly #inputs: InputRevision;
  readonly #run: RecoveryPanelRun;
  #result: DerivationResult | undefined;
  #windowStart = 0;
  #revealed = false;

  constructor(context: RecoveryFeatureContext) {
    this.#context = context;
    installSecretToggle("#toggle-multisig-secrets", "#multisig-cosigners, #multisig-passphrases", {
      subject: "seed phrases",
    });
    installNumberedInput(
      required<HTMLTextAreaElement>("#multisig-cosigners"),
      required<HTMLElement>("#multisig-cosigner-lines"),
    );
    installNumberedInput(
      required<HTMLTextAreaElement>("#multisig-passphrases"),
      required<HTMLElement>("#multisig-passphrase-lines"),
    );
    this.#scheme.addEventListener("change", () => this.#offerPaths());
    this.#offerPaths();
    // The display mode and the rows' selection boxes change how the built wallet is shown, not
    // what it was built from: their `change` is no edit of the panel's inputs (R64 M-1).
    this.#output.dataset.resultInteraction = "";
    this.#inputs = new InputRevision(required("#multisig-panel"), () => this.#revoke());
    this.#inputs.bindPageLifetime();
    this.#run = new RecoveryPanelRun(context, this.#inputs, this.#button, this.#output);
    this.#button.addEventListener("click", () => void this.#build());
    // Cancel ends the build as an edit does; the build stops before its next batch.
    this.#cancel.addEventListener("click", () => {
      this.#inputs.revise();
      this.#status.textContent = "Build cancelled.";
    });
    this.#mode.onChange(() => this.#render());
    this.#output.addEventListener("click", (event) => this.#copy(event));
    this.#reveal.addEventListener("click", () => this.#setRevealed(!this.#revealed));
    // Hidden again when the window loses focus, the tab is hidden, on the tab's Clear or Clear all
    // and on leaving the page, through the owner of every other reveal in the workspace (R65 L-1).
    RecoverySecretLifecycle.register(this.#reveal, () => this.#setRevealed(false));
  }

  /** Whether the selected type needs every cosigner (MuSig2): no threshold or order to choose. */
  #allOfN(): boolean {
    return this.#scheme.selectedOptions[0]?.dataset.allOfN !== undefined;
  }

  /** Only the cosigner paths of the selected address type are offered. */
  #offerPaths(): void {
    const allOfN = this.#allOfN();
    required<HTMLInputElement>("#multisig-required").disabled = allOfN;
    required<HTMLSelectElement>("#multisig-order").disabled = allOfN;
    let first: HTMLOptionElement | undefined;
    for (const option of this.#path.options) {
      option.hidden = !(option.dataset.scheme ?? "").split(" ").includes(this.#scheme.value);
      option.disabled = option.hidden;
      if (!option.hidden) first ??= option;
    }
    if (this.#path.selectedOptions[0]?.hidden !== false && first !== undefined)
      this.#path.value = first.value;
  }

  /** Shows or hides the built wallet's private keys, with Copy of a private field to match. */
  #setRevealed(revealed: boolean): void {
    this.#revealed = revealed;
    this.#showReveal();
    updateSecretVisibility(this.#list, revealed);
    updateSecretVisibility(this.#summary, revealed);
  }

  #showReveal(): void {
    SecretToggle.present(this.#reveal, this.#revealed, { subject: "private keys" });
  }

  /** Cosigner lines as phrases or keys, the seeds of the phrases, and the worker's options. */
  #request(): { seeds: Uint8Array[]; options: MultisigWalletOptions } {
    const lines = textLines(required<HTMLTextAreaElement>("#multisig-cosigners").value);
    const passphrases = textLines(required<HTMLTextAreaElement>("#multisig-passphrases").value);
    const entries = lines.map((line) => line.trim());
    while (entries.length > 0 && entries.at(-1) === "") entries.pop();
    if (entries.length < 2) throw new Error("Enter at least two cosigners, one per line.");
    if (entries.length > MAX_COSIGNERS)
      throw new Error(`Enter at most ${MAX_COSIGNERS} cosigners.`);
    if (passphrases.slice(entries.length).some((value) => value.length > 0))
      throw new Error("A passphrase line has no cosigner line.");
    const seeds: Uint8Array[] = [];
    try {
      const cosigners: MultisigCosignerInput[] = entries.map((entry, place) => {
        if (entry === "") throw new Error(`Cosigner line ${place + 1} is empty.`);
        if (EXTENDED_KEY.test(entry)) {
          if ((passphrases[place] ?? "") !== "")
            throw new Error(
              `Cosigner ${place + 1} is an extended public key: leave its passphrase empty.`,
            );
          return { key: entry };
        }
        try {
          seeds.push(this.#context.mnemonicToSeed(entry, passphrases[place] ?? ""));
        } catch {
          throw new Error(
            `Cosigner ${place + 1} is neither a valid BIP39 recovery phrase nor an account xpub.`,
          );
        }
        return { seed: seeds.length - 1 };
      });
      const network = required<HTMLSelectElement>("#multisig-network").value;
      if (network !== "mainnet" && network !== "testnet") throw new Error("Choose a network.");
      const order = required<HTMLSelectElement>("#multisig-order").value;
      if (order !== "sorted" && order !== "entered") throw new Error("Choose a key order.");
      const branch = Number(required<HTMLSelectElement>("#multisig-branch").value);
      if (branch !== 0 && branch !== 1) throw new Error("Choose receive or change addresses.");
      const start = integer(
        required<HTMLInputElement>("#multisig-start"),
        "Start index",
        0,
        MAX_BIP32_INDEX,
      );
      const count = integer(
        required<HTMLInputElement>("#multisig-count"),
        "Number of addresses",
        1,
        MAX_ADDRESSES,
      );
      if (start + count - 1 > MAX_BIP32_INDEX)
        throw new Error("The index range ends after 2^31 - 1.");
      return {
        seeds,
        options: {
          schemeId: this.#scheme.value,
          network,
          required: this.#allOfN()
            ? cosigners.length
            : integer(
                required<HTMLInputElement>("#multisig-required"),
                "Signatures required",
                1,
                cosigners.length,
              ),
          order,
          pathId: this.#path.value,
          account: integer(
            required<HTMLInputElement>("#multisig-account"),
            "Account",
            0,
            MAX_BIP32_INDEX,
          ),
          branch,
          start,
          count,
          cosigners,
        },
      };
    } catch (cause) {
      for (const seed of seeds) seed.fill(0);
      throw cause;
    }
  }

  #revoke(): void {
    this.#run.revoke(new DerivationCancelledError("Multisig wallet cancelled."));
    if (this.#result !== undefined) clearDerivationResult(this.#result);
    this.#result = undefined;
    this.#notices.replaceChildren();
    this.#output.hidden = true;
    this.#cancel.hidden = true;
    this.#revealed = false;
    this.#showReveal();
    this.#status.textContent = "";
    // The cards' owners empty their private fields first, so that a field still referenced after
    // it left the page holds no key either (AUD-037-SEC003).
    try {
      RenderedSecrets.clear(this.#summary);
    } finally {
      RenderedSecrets.clear(this.#list);
    }
  }

  async #build(): Promise<void> {
    const run = this.#run.begin();
    if (run === undefined) return;
    const { current } = run;
    this.#status.textContent = `${BUILDING}…`;
    let seeds: Uint8Array[] = [];
    try {
      const request = this.#request();
      seeds = request.seeds;
      this.#cancel.hidden = false;
      const clock = new JobClock();
      const total = request.options.count;
      let built = 0;
      // "Building the multisig wallet · 50 of 1000 addresses · 2 s elapsed · about 38 s left"
      const line = (): string =>
        clock.line(
          BUILDING,
          `${built} of ${total} address${total === 1 ? "" : "es"}`,
          built,
          total,
        );
      this.#progress.show(this.#status, line);
      const result = await MultisigWalletBatches.build(run.worker(), seeds, request.options, {
        current,
        progress: (count) => {
          built = count;
          if (current()) this.#progress.show(this.#status, line);
        },
        yieldTurn: () => BrowserTurn.yield(),
      });
      if (result === undefined) return;
      if (!current()) {
        clearDerivationResult(result);
        return;
      }
      this.#result = result;
      this.#windowStart = 0;
      this.#output.hidden = false;
      this.#render();
      this.#status.textContent = `${result.title}: ${result.rows.length} address${result.rows.length === 1 ? "" : "es"}.`;
    } catch (cause) {
      if (current())
        this.#status.textContent =
          cause instanceof Error ? cause.message : "The multisig wallet could not be built.";
    } finally {
      for (const seed of seeds) seed.fill(0);
      this.#run.end(run);
      // A revoked build's Cancel was hidden by #revoke; a newer build may show it now.
      if (current()) this.#cancel.hidden = true;
    }
  }

  /** A result card's copy button copies its field; a private one only while revealed. */
  #copy(event: Event): void {
    if (!(event.target instanceof Element) || this.#result === undefined) return;
    const button = event.target.closest<HTMLButtonElement>("[data-copy-field]");
    if (button === null || button.disabled) return;
    const key = button.dataset.copyField;
    const fields =
      button.dataset.copyScope === "summary"
        ? [...this.#result.basicSummary, ...this.#result.summary]
        : (() => {
            const row = this.#result.rows.find(
              ({ index }) => String(index) === button.dataset.copyRow,
            );
            return row === undefined ? [] : rowFields(row);
          })();
    const field = fields.find((candidate) => candidate.key === key);
    if (field === undefined || (field.secret && !this.#revealed)) return;
    event.stopPropagation();
    // The button and the page's copy announcer confirm a copy; the status line, itself a live
    // region, speaks only when the copy fails, so that a copy is not announced twice.
    void CopyFeedback.after(button, this.#context.writeClipboard(field.value)).catch(
      () => (this.#status.textContent = "Copying failed."),
    );
  }

  #render(): void {
    if (this.#result === undefined) return;
    renderResults(this.#summary, this.#list, this.#notices, this.#result, {
      mode: this.#mode.mode,
      selected: new Set<number>(),
      secretsRevealed: this.#revealed,
      windowStart: this.#windowStart,
      windowSize: RESULT_WINDOW,
      onWindowChange: (start) => {
        this.#windowStart = start;
        this.#render();
      },
      onSelectionChange: () => undefined,
      canSignMessage: () => false,
      onSignMessage: () => undefined,
      encryptedBip38: new Map(),
    });
  }
}

export const recoveryFeature: RecoveryFeature = {
  install: (context) => {
    new MultisigWallet(context);
  },
};
