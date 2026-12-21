// The build of a multisig wallet's addresses in batches, as the main derivation streams its rows
// (DerivationStream): each batch is one worker request of at most MAX_BATCH_SIZE addresses, the
// most the core builds at once (assertBatch), and the build ends between two batches once its host
// no longer wants it.
import { DerivationStream } from "@ckd/coins/derivation-stream.js";
import type { MultisigWalletOptions } from "@ckd/coins/multisig-wallet.js";
import { clearDerivationResult } from "@ckd/core/secrets.js";
import type { DerivationResult } from "@ckd/core/types.js";

/**
 * The worker request of one batch (DerivationWorkerClient.deriveMultisigWallet), which sends its
 * own copies of the seeds, so that every batch has them whole.
 */
export interface MultisigBatchWorker {
  deriveMultisigWallet(
    seeds: readonly Uint8Array[],
    options: MultisigWalletOptions,
  ): Promise<DerivationResult>;
}

/** What the host of a build answers and is told between two batches. */
export interface MultisigBuildHost {
  /** False once the build's inputs changed or the build was cancelled. */
  readonly current: () => boolean;
  /** After each batch: how many addresses are built so far. */
  readonly progress: (built: number) => void;
  /** A turn of the event loop between two batches, for input, Cancel and painting. */
  readonly yieldTurn: () => Promise<void>;
}

/** Builds a multisig wallet over a range longer than one worker request. */
export class MultisigWalletBatches {
  /**
   * The wallet of `options`: the first batch's result, with the rows of every later batch
   * appended in order. Undefined when the host stopped wanting it between two batches; every
   * batch built until then is wiped. A refusal of the core or of the worker rejects, with the
   * same cleanup. `seeds` are borrowed until the promise settles.
   */
  static async build(
    worker: MultisigBatchWorker,
    seeds: readonly Uint8Array[],
    options: MultisigWalletOptions,
    host: MultisigBuildHost,
  ): Promise<DerivationResult | undefined> {
    const { network, account, branch, start, count } = options;
    const stream = new DerivationStream({
      // A batch is one request of the same wallet over its part of the range. The request carries
      // the cosigners' seeds itself, so the stream's own seed slot stays empty.
      worker: {
        derive: (_adapterId, batch) =>
          worker.deriveMultisigWallet(seeds, {
            ...options,
            start: batch.start,
            count: batch.count,
          }),
      },
      adapter: { id: `multisig-${options.schemeId}` },
      input: {
        network,
        account,
        branch,
        start,
        count,
        includeChange: false,
        includeCoinJoin: false,
      },
      branches: [{ kind: branch === 1 ? "change" : "receive", branch }],
    });
    let result: DerivationResult | undefined;
    try {
      const outcome = await stream.run(new Uint8Array(0), {
        isStale: () => !host.current(),
        // Cancel ends the build as an edit does: the host stops wanting it (current).
        isCancelled: () => false,
        onInitialBatch: (_branch, first) => {
          result = first;
        },
        onAppendedBatch: () => undefined,
        onProgress: (_branch, built) => host.progress(built),
        yieldTurn: host.yieldTurn,
      });
      if (outcome.stale) return undefined;
      const built = result;
      result = undefined;
      return built;
    } finally {
      if (result !== undefined) clearDerivationResult(result);
    }
  }
}
