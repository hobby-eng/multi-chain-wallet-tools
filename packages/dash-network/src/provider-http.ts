import { PROVIDER_REQUEST_POLICY } from "@ckd/network-boundary/bounded-fetch.js";
import { readProviderJson } from "./provider-json.js";
import { MAX_PROVIDER_INTEGER, PROVIDER_SIGNED_DECIMAL } from "@ckd/core/numeric-limits.js";
import { requireRecord } from "@ckd/core/records.js";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class ProviderHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** The time one request may take, headers and body together, as for every other provider. */
export const PROVIDER_REQUEST_DEADLINE_MS = 30_000;

/**
 * What fetchJsonOrMissing answers for a resource that the provider says it does not have: a value
 * of its own, so that JSON null, which a provider or a proxy may send with 200, is never taken for
 * it and fails as a malformed answer instead (AUD-035-FUN003).
 */
export const MISSING_RESOURCE: unique symbol = Symbol("missing provider resource");

export function createProviderHttp(provider: string) {
  function object(value: unknown, context: string): Record<string, unknown> {
    return requireRecord(value, `${provider} returned malformed ${context}.`);
  }

  function optionalInteger(value: unknown): number | null {
    const number = typeof value === "string" && /^\d+$/u.test(value) ? Number(value) : value;
    return typeof number === "number" && Number.isSafeInteger(number) && number >= 0
      ? number
      : null;
  }

  function requiredInteger(value: unknown, context: string): number {
    const number = optionalInteger(value);
    if (number === null) throw new Error(`${provider} returned an invalid ${context}.`);
    return number;
  }

  /** An exact integer; a total left null or absent is 0 only when `countedItems`, what it sums, is 0. */
  function exactInteger(value: unknown, context: string, countedItems?: number): bigint {
    if (countedItems === 0 && (value === null || value === undefined)) return 0n;
    if (
      typeof value === "bigint" &&
      value >= -MAX_PROVIDER_INTEGER &&
      value <= MAX_PROVIDER_INTEGER
    )
      return value;
    if (typeof value === "number" && Number.isSafeInteger(value)) return BigInt(value);
    if (typeof value === "string" && PROVIDER_SIGNED_DECIMAL.test(value)) return BigInt(value);
    throw new Error(`${provider} returned an invalid ${context}.`);
  }

  function send(fetcher: FetchLike, url: string, signal?: AbortSignal): Promise<Response> {
    return fetcher(url, {
      ...PROVIDER_REQUEST_POLICY,
      ...(signal === undefined ? {} : { signal }),
    });
  }

  /**
   * Runs `request` under the caller's `signal` and the request deadline: a provider that never
   * answers fails after PROVIDER_REQUEST_DEADLINE_MS instead of holding the lookup until Cancel.
   */
  async function bounded<T>(
    signal: AbortSignal | undefined,
    request: (signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    const deadline = AbortSignal.timeout(PROVIDER_REQUEST_DEADLINE_MS);
    try {
      return await request(signal === undefined ? deadline : AbortSignal.any([signal, deadline]));
    } catch (cause) {
      if (deadline.aborted && signal?.aborted !== true)
        throw new Error(`${provider} did not answer within 30 seconds.`, { cause });
      throw cause;
    }
  }

  function failed(status: number): ProviderHttpError {
    return new ProviderHttpError(status, `${provider} request failed with HTTP ${status}.`);
  }

  function fetchJson(fetcher: FetchLike, url: string, signal?: AbortSignal): Promise<unknown> {
    return bounded(signal, async (bound) => {
      const response = await send(fetcher, url, bound);
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw failed(response.status);
      }
      return readProviderJson(response, bound);
    });
  }

  /**
   * The JSON at `url`, or MISSING_RESOURCE where the provider answers 404 with a body that
   * `missing` reads as its own answer for an unknown resource. A 404 with another body, such as a
   * renamed route's or a proxy's, fails as ProviderHttpError, as every other failed status does.
   */
  function fetchJsonOrMissing(
    fetcher: FetchLike,
    url: string,
    signal: AbortSignal | undefined,
    missing: (body: unknown) => boolean,
  ): Promise<unknown> {
    return bounded(signal, async (bound) => {
      const response = await send(fetcher, url, bound);
      if (response.status !== 404) {
        if (!response.ok) {
          void response.body?.cancel().catch(() => {});
          throw failed(response.status);
        }
        return readProviderJson(response, bound);
      }
      const body = await readProviderJson(response, bound).catch((cause: unknown) => {
        if (bound.aborted) throw cause;
        return undefined;
      });
      if (missing(body)) return MISSING_RESOURCE;
      throw failed(response.status);
    });
  }

  return { object, optionalInteger, requiredInteger, exactInteger, fetchJson, fetchJsonOrMissing };
}
