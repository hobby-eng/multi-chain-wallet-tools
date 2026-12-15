import { providerValues } from "@ckd/core/provider-values.js";
import { networkCancelledError } from "@ckd/core/error-handling.js";
import { boundedFetch } from "@ckd/network-boundary/bounded-fetch.js";
import { BoundedJsonError, readBoundedJson } from "@ckd/network-boundary/bounded-json.js";

/** Byte ceiling for one Bitcoin or Ethereum provider response; the earlier check used it too. */
const MAX_PUBLIC_PROVIDER_JSON_BYTES = 20_000_000;

// boundedFetch turns an abort during body reading into the caller's abort or timeout error.
function readProviderJson(response: Response, signal: AbortSignal): Promise<unknown> {
  return readBoundedJson(response, signal, MAX_PUBLIC_PROVIDER_JSON_BYTES);
}

export const { record, decimal, unsignedInteger } = providerValues("Public provider");

/**
 * Runs `read` under the caller's `signal` and a total deadline of `seconds`, for a lookup of many
 * requests such as an address history. The readers report any abort as a cancellation, so a
 * deadline that passes fails here as "<what> did not finish within N seconds", never as the
 * person's Cancel.
 */
export async function withinDeadline<T>(
  what: string,
  seconds: number,
  signal: AbortSignal | undefined,
  read: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const deadline = new AbortController();
  const timer = setTimeout(
    () => deadline.abort(new DOMException(`${what} timed out.`, "TimeoutError")),
    seconds * 1000,
  );
  try {
    return await read(AbortSignal.any([...(signal ? [signal] : []), deadline.signal]));
  } catch (cause) {
    if (deadline.signal.aborted && signal?.aborted !== true)
      throw new Error(`${what} did not finish within ${seconds} seconds.`, { cause });
    throw cause;
  } finally {
    clearTimeout(timer);
  }
}

/** The time one provider request may take, headers and body together. */
const PROVIDER_TIMEOUT_MS = 30_000;

export function fetchJson(
  url: string,
  signal?: AbortSignal,
  init: RequestInit = {},
  timeoutMs = PROVIDER_TIMEOUT_MS,
): Promise<unknown> {
  return boundedFetch(url, {
    signal,
    init,
    timeoutMs,
    abortError: networkCancelledError,
    read: readProviderJson,
  });
}

/** Every HTTP error status: what fetchJsonOfAnyStatus hands back as an answer instead of failing. */
const HTTP_ERROR_STATUSES: readonly number[] = Object.freeze(
  Array.from({ length: 200 }, (_, offset) => 400 + offset),
);

/** An answer of fetchJsonOfAnyStatus: its HTTP status and what its body held. */
export interface AnyStatusAnswer {
  readonly status: number;
  /**
   * The seconds its Retry-After header asks a client to wait, where the header holds a whole
   * number of seconds (RFC 9110, delay-seconds); null where it is absent or holds a date or text.
   */
  readonly retryAfter: number | null;
  /** The body's JSON; undefined where the body was not read, not JSON or over the ceiling. */
  readonly body: unknown;
  /** Whether the body was refused for exceeding the provider ceiling. */
  readonly tooLarge: boolean;
}

/** A delay-seconds value of RFC 9110's Retry-After: one or more digits. */
const DELAY_SECONDS = /^[0-9]{1,9}$/u;

/** The seconds that the Retry-After header of `response` asks for, as AnyStatusAnswer says. */
function retryAfterOf(response: Response): number | null {
  const value = response.headers.get("retry-after")?.trim();
  return value !== undefined && DELAY_SECONDS.test(value) ? Number(value) : null;
}

/**
 * One request of `url` with `init` whose HTTP status is always an answer, for a caller that turns
 * each status into its own coded error. The body of a 2xx status or of a status in `bodyStatuses`
 * is read under the provider ceiling; the body of every other status is discarded unread. A
 * request that fails, times out or is cancelled fails as fetchJson's does.
 */
export function fetchJsonOfAnyStatus(
  url: string,
  init: RequestInit,
  bodyStatuses: readonly number[],
  signal?: AbortSignal,
): Promise<AnyStatusAnswer> {
  return boundedFetch(url, {
    signal,
    init,
    timeoutMs: PROVIDER_TIMEOUT_MS,
    abortError: networkCancelledError,
    answerStatuses: HTTP_ERROR_STATUSES,
    read: async (response, requestSignal) => {
      const { status } = response;
      const retryAfter = retryAfterOf(response);
      if (!response.ok && !bodyStatuses.includes(status)) {
        void response.body?.cancel().catch(() => {});
        return { status, retryAfter, body: undefined, tooLarge: false };
      }
      try {
        return {
          status,
          retryAfter,
          body: await readProviderJson(response, requestSignal),
          tooLarge: false,
        };
      } catch (cause) {
        // A body cut off by the caller's abort or by the deadline is boundedFetch's to report.
        if (requestSignal.aborted) throw cause;
        const tooLarge =
          cause instanceof BoundedJsonError && cause.code === "bounded-json.too-large";
        return { status, retryAfter, body: undefined, tooLarge };
      }
    },
  });
}

/**
 * The JSON answer of a GET of `url` with its HTTP status, where an error status of
 * `answerStatuses` (such as a provider's 404 for an unknown account) is an answer too; any other
 * error status fails as fetchJson fails.
 */
export function fetchJsonAnswer(
  url: string,
  answerStatuses: readonly number[],
  signal?: AbortSignal,
): Promise<{ readonly status: number; readonly body: unknown }> {
  return boundedFetch(url, {
    signal,
    init: {},
    timeoutMs: PROVIDER_TIMEOUT_MS,
    abortError: networkCancelledError,
    answerStatuses,
    read: async (response, requestSignal) => ({
      status: response.status,
      body: await readProviderJson(response, requestSignal),
    }),
  });
}
