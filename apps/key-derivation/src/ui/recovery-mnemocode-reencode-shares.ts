// Re-encode from Shamir shares, as MnemoCode's re-encode takes shares given in place of codes: the
// shares go through Restore's search first, in the worker, with the old mode, dates and last word;
// the person chooses the phrase where they give several, never the first silently, and the phrase
// chosen is confirmed like any old backup's before it goes to Encode.
import { fingerprintWithoutPassphrase } from "@ckd/recovery-backup/fingerprint.js";
import { mnemocode } from "@ckd/recovery-backup/mnemocode-engine.js";
import type { MaskingMode } from "@ckd/recovery-backup/mnemocode-facts.js";
import type { RestoreOutcome } from "@ckd/recovery-backup/mnemocode-shares.js";
import { readStitchShareLegendLine } from "@ckd/recovery-backup/mnemocode-stitch.js";
import { runSharesJob, type MnemoCodeSharesRequest } from "./recovery-mnemocode-shares-job.js";
import { MnemoCodeWorkerJob } from "./recovery-mnemocode-worker-job.js";
import { paragraph, type RecoveryFeatureContext } from "./recovery-workspace-shared.js";

// The MnemoCode worker's script, bundled and embedded by build-key-derivation-html.mjs.
declare const __MNEMOCODE_SEARCH_WORKER_SOURCE__: string;

/** What the shares are restored with: the old backup's mode, dates and last word. */
export interface ReEncodeSharesRequest {
  readonly shares: string;
  readonly mode: MaskingMode;
  readonly dates: string | undefined;
  readonly lastWord: string | undefined;
}

export class ReEncodeShares {
  readonly #context: RecoveryFeatureContext;
  readonly #status: HTMLElement;
  readonly #result: HTMLElement;
  readonly #job: MnemoCodeWorkerJob<MnemoCodeSharesRequest, RestoreOutcome>;

  constructor(
    context: RecoveryFeatureContext,
    elements: {
      readonly read: HTMLButtonElement;
      readonly cancel: HTMLButtonElement;
      readonly status: HTMLElement;
      readonly result: HTMLElement;
    },
  ) {
    this.#context = context;
    this.#status = elements.status;
    this.#result = elements.result;
    this.#job = new MnemoCodeWorkerJob(__MNEMOCODE_SEARCH_WORKER_SOURCE__, {
      button: elements.read,
      cancel: elements.cancel,
      status: elements.status,
    });
  }

  /** Whether `text` is Shamir shares, a share pattern's legend among them, rather than codes. */
  holds(text: string): boolean {
    const trimmed = text.trim();
    return (
      readStitchShareLegendLine(trimmed) !== undefined || mnemocode().shareKind(trimmed) === "share"
    );
  }

  /** Drops a restore still running, or its result, for inputs that changed. */
  revise(): void {
    this.#job.revise();
  }

  /**
   * The original seed phrases that `request`'s shares restore, Seedshift removed; undefined where
   * the restore stopped, asked, or found trouble, which the status line says.
   */
  async restore(request: ReEncodeSharesRequest): Promise<readonly string[] | undefined> {
    const inputs = JSON.stringify(request);
    const outcome = await runSharesJob(
      this.#job,
      {
        type: "restore",
        answer: request.shares,
        mode: request.mode,
        dates: request.dates,
        ...(request.lastWord === undefined ? {} : { lastWord: request.lastWord }),
      },
      inputs,
      { status: this.#status, result: this.#result },
    );
    return outcome?.phrases.map((phrase) => phrase.mnemonic);
  }

  /**
   * Asks which of `phrases` to re-encode, each by its original fingerprint, as MnemoCode's
   * re-encode asks: `choose` takes the one pressed.
   */
  choose(phrases: readonly string[], choose: (phrase: string) => void): void {
    this.#result.append(
      paragraph(
        `These shares give ${phrases.length} seed phrases. Which original seed phrase should be re-encoded? Compare each fingerprint with your wallet.`,
        "warning-callout",
      ),
    );
    for (const [at, phrase] of phrases.entries()) {
      const fingerprint = fingerprintWithoutPassphrase(phrase, this.#context.mnemonicToSeed);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary compact";
      button.textContent = `Phrase ${at + 1}, original fingerprint ${fingerprint}`;
      button.addEventListener("click", () => choose(phrase));
      this.#result.append(button);
    }
  }
}
