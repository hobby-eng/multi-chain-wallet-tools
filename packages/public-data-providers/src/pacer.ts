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
 * The paces of the provider origins that several readers share: a composed build gives one to the
 * account coins' readers and the token service of a page or a Network Worker, since a provider's
 * limit counts every request of the client, whichever reader sent it.
 */
export class OriginPaces {
  readonly #pacers = new Map<string, Pacer>();

  /** The one pace of `endpoint`'s origin, at least `pace` milliseconds. */
  pacer(endpoint: string, pace: number): Pacer {
    const origin = new URL(endpoint).origin;
    const found = this.#pacers.get(origin);
    if (found !== undefined) {
      found.atLeast(pace);
      return found;
    }
    const pacer = new Pacer(pace);
    this.#pacers.set(origin, pacer);
    return pacer;
  }
}

/** A read in the turns of a provider's pace: the caller's signal, and how a request waits its turn. */
export interface PacedRead {
  readonly signal: AbortSignal | undefined;
  /**
   * Runs `request` in its turn: under a pace, alone and at least the pace after the end of the
   * previous paced request; a read cancelled while it waits leaves its place at once. Rejects as
   * cancelled when the signal aborts before `request` starts.
   */
  paced<T>(request: () => Promise<T>): Promise<T>;
  /** Waits one pace (none without a pace), as before a retry; rejects when cancelled. */
  readonly rest: () => Promise<void>;
}

/** The turns of `pacer` (none where it is null) for a read cancelled by `signal`. */
export function pacedTurns(pacer: Pacer | null, signal: AbortSignal | undefined): PacedRead {
  return {
    signal,
    paced: (request) => {
      if (pacer !== null) return pacer.run(request, signal);
      return signal?.aborted ? Promise.reject(networkCancelledError()) : request();
    },
    rest: () => (pacer === null ? Promise.resolve() : pacer.rest(signal)),
  };
}

/**
 * The pace of one provider: one read at a time, each starting at least `pace` milliseconds after
 * the previous one ended (a monotonic clock), since a provider's limit counts the requests that
 * reach it, and a slow connection must not bring two of them closer. Reads wait their turn in
 * order; one cancelled while it waits leaves the queue without delaying the others.
 */
export class Pacer {
  #pace: number;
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

  /** Raises the pace to `pace` where it is shorter, as a second reader of the same provider asks. */
  atLeast(pace: number): void {
    this.#pace = Math.max(this.#pace, pace);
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
