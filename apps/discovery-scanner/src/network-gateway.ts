import { SecretEgressGuard } from "@ckd/secret-boundary/secret-guard.js";
import type { RecoveryTaskLimiter } from "./concurrency.js";
import type { RecoveryNetworkApi } from "@ckd/network-boundary/protocol.js";

interface RecoveryOperationStats {
  count: number;
  totalMs: number;
  averageMs: number;
  maxMs: number;
}

/**
 * What a request says. `network`, `coin` and `token` are the page's own words: the network of the
 * run and ids of the page's coin and token tables, which the Network Worker looks up again before it
 * asks anyone. Every other field may come from what a person typed.
 */
export interface PublicRequest {
  readonly network?: unknown;
  readonly coin?: string;
  readonly token?: string;
  readonly [field: string]: unknown;
}

export class RecoveryNetworkGateway {
  #requests = 0;
  readonly #operationTimes = new Map<string, number[]>();

  constructor(
    readonly guard: SecretEgressGuard,
    readonly networkApi: RecoveryNetworkApi,
    readonly limiter?: RecoveryTaskLimiter,
  ) {}

  get requestCount(): number {
    return this.#requests;
  }

  operationStats(operations: readonly string[]): RecoveryOperationStats {
    const durations = operations.flatMap((operation) => this.#operationTimes.get(operation) ?? []);
    const totalMs = durations.reduce((sum, duration) => sum + duration, 0);
    return {
      count: durations.length,
      totalMs,
      averageMs: durations.length === 0 ? 0 : totalMs / durations.length,
      maxMs: durations.length === 0 ? 0 : Math.max(...durations),
    };
  }

  #record(operation: string, startedAt: number): void {
    const durations = this.#operationTimes.get(operation) ?? [];
    durations.push(performance.now() - startedAt);
    this.#operationTimes.set(operation, durations);
  }

  /**
   * Refuses a request that carries a secret of the scan. The page's own words are not compared: a
   * passphrase such as "mainnet" or "ethereum" is a valid one, and equal to a word that every
   * request holds, it would stop the whole scan (AUD-047-FUN002). The network is checked here, as
   * the vault holds none of the Network Worker's modules.
   */
  #assertPublic(request: PublicRequest | undefined, operation: string): void {
    const { network, coin: _coin, token: _token, ...derived } = request ?? {};
    if (network !== undefined && network !== "mainnet" && network !== "testnet")
      throw new Error(`The isolated network operation ${operation} names an unsupported network.`);
    this.guard.assertPublic(derived, `isolated network operation ${operation}`);
  }

  async runPublic<T>(
    request: PublicRequest | undefined,
    operation: string,
    run: () => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    this.#assertPublic(request, operation);
    const counted = async (): Promise<T> => {
      this.#requests += 1;
      const startedAt = performance.now();
      try {
        return await run();
      } finally {
        this.#record(operation, startedAt);
      }
    };
    return this.limiter === undefined ? counted() : this.limiter.run(counted, signal);
  }
}
