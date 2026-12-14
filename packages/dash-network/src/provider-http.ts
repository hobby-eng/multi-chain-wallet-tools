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

  function exactInteger(value: unknown, context: string, nullAsZero = false): bigint {
    if (nullAsZero && (value === null || value === undefined)) return 0n;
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

  function failed(status: number): ProviderHttpError {
    return new ProviderHttpError(status, `${provider} request failed with HTTP ${status}.`);
  }

  async function fetchJson(
    fetcher: FetchLike,
    url: string,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const response = await send(fetcher, url, signal);
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw failed(response.status);
    }
    return readProviderJson(response, signal);
  }

  /**
   * The JSON at `url`, or null where the provider answers 404 with a body that `missing` reads as
   * its own answer for an unknown resource. A 404 with another body, such as a renamed route's or
   * a proxy's, fails as ProviderHttpError, as every other failed status does.
   */
  async function fetchJsonOrMissing(
    fetcher: FetchLike,
    url: string,
    signal: AbortSignal | undefined,
    missing: (body: unknown) => boolean,
  ): Promise<unknown> {
    const response = await send(fetcher, url, signal);
    if (response.status !== 404) {
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw failed(response.status);
      }
      return readProviderJson(response, signal);
    }
    const body = await readProviderJson(response, signal).catch((cause: unknown) => {
      if (signal?.aborted === true) throw cause;
      return undefined;
    });
    if (missing(body)) return null;
    throw failed(response.status);
  }

  return { object, optionalInteger, requiredInteger, exactInteger, fetchJson, fetchJsonOrMissing };
}
