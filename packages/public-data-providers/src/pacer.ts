// The pace of a public provider that limits how often a client may ask: one request at a time, each
// starting a fixed time after the previous one ended. The account coins' reader and the Cardano
// reader share it; it names no coin and no endpoint, so that a build of either holds no module of
// the other.
import { networkCancelledError } from "@ckd/core/error-handling.js";

/** Resolves after `delay` milliseconds, or rejects as cancelled once `signal` aborts. */
export function waitFor(delay: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(networkCancelledError());
      return;
    }
    if (delay <= 0) {
      resolve();
      return;
    }
    const cancel = (): void => {
      clearTimeout(timer);
      reject(networkCancelledError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }, delay);
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

/**
 * The pace of one provider: one read at a time, each starting at least `pace` milliseconds after
 * the previous one ended (a monotonic clock), since a provider's limit counts the requests that
 * reach it, and a slow connection must not bring two of them closer. Reads wait their turn in
 * order; one cancelled while it waits leaves the queue without delaying the others.
 */
export class Pacer {
  readonly #pace: number;
  #busy = false;
  readonly #queue: (() => void)[] = [];
  #lastEnd = Number.NEGATIVE_INFINITY;

  constructor(pace: number) {
    this.#pace = pace;
  }

  /**
   * Runs `request` in its turn, alone and at least the pace after the end of the previous one;
   * rejects as cancelled when `signal` aborts before `request` starts.
   */
  async run<T>(request: () => Promise<T>, signal: AbortSignal | undefined): Promise<T> {
    await this.#acquire(signal);
    let started = false;
    try {
      await waitFor(this.#lastEnd + this.#pace - performance.now(), signal);
      started = true;
      return await request();
    } finally {
      if (started) this.#lastEnd = performance.now();
      this.#release();
    }
  }

  /** Waits one pace, as before a retry; rejects when cancelled. */
  rest(signal: AbortSignal | undefined): Promise<void> {
    return waitFor(this.#pace, signal);
  }

  #acquire(signal: AbortSignal | undefined): Promise<void> {
    if (signal?.aborted) return Promise.reject(networkCancelledError());
    if (!this.#busy) {
      this.#busy = true;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const grant = (): void => {
        signal?.removeEventListener("abort", cancel);
        resolve();
      };
      const cancel = (): void => {
        const at = this.#queue.indexOf(grant);
        if (at >= 0) this.#queue.splice(at, 1);
        reject(networkCancelledError());
      };
      this.#queue.push(grant);
      signal?.addEventListener("abort", cancel, { once: true });
    });
  }

  /** Hands the turn to the next waiting read, if any. */
  #release(): void {
    const next = this.#queue.shift();
    if (next === undefined) this.#busy = false;
    else next();
  }
}
