// One request of a token reader whose provider limits clients without a key and answers 429 past
// its limit (TronGrid, TON Center, Routescan, NearBlocks, Blockscout): a 429 is asked again once,
// after the wait its Retry-After header asks for (at most MAX_RETRY_AFTER_SECONDS), else after
// RATE_LIMIT_WAIT_MS. Any other error status, and a second 429,
// fail through the read's checks, never as an empty answer.
import { fetchJsonOfAnyStatus } from "../http.js";
import { waitFor } from "../pacer.js";
import type { TokenRead } from "./token-service.js";

const RATE_LIMITED = 429;
/** The wait before asking again where the provider names none. */
const RATE_LIMIT_WAIT_MS = 2_000;
/** The longest Retry-After honoured: a provider asking for more fails the read instead. */
const MAX_RETRY_AFTER_SECONDS = 30;

/** The JSON answer of `url` with `init`, asked again once after a 429. */
export async function fetchTokenJson(
  url: string,
  read: TokenRead,
  init: RequestInit = {},
): Promise<unknown> {
  const { checks, signal } = read;
  for (let attempt = 0; ; attempt += 1) {
    const answer = await fetchJsonOfAnyStatus(url, init, [], signal);
    if (answer.status === RATE_LIMITED && attempt === 0) {
      const { retryAfter } = answer;
      if (retryAfter !== null && retryAfter > MAX_RETRY_AFTER_SECONDS)
        throw checks.fail(`a rate limit of ${retryAfter} seconds`);
      await waitFor(retryAfter === null ? RATE_LIMIT_WAIT_MS : retryAfter * 1000, signal);
      continue;
    }
    if (answer.status < 200 || answer.status > 299)
      throw checks.fail(`HTTP status ${answer.status}`);
    if (answer.tooLarge) throw checks.fail("an answer over the size limit");
    if (answer.body === undefined) throw checks.fail("an answer that is not JSON");
    return answer.body;
  }
}
