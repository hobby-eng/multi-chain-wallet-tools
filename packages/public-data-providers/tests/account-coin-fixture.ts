// What the account coins' reader tests share: the public responses recorded on 2026-11-10
// (Origin: null, as the Network Worker sends it) for addresses of the public "abandon … about"
// phrase, kept verbatim in test/fixtures/account-coins/, and a provider that answers with them.
import { readFileSync } from "node:fs";
import { vi } from "vitest";
import { accountCoin, accountStatesReader } from "../src/account-coins.js";
import { requestBodyText, requestUrl } from "../../../test/support/fetch-request.js";

/** Puts the real clock and fetch back after a test that replaced them; each file's afterEach. */
export function restoreClockAndFetch(): void {
  vi.useRealTimers();
  vi.unstubAllGlobals();
}

/** The recorded response `name` of test/fixtures/account-coins/. */
export const recorded = (name: string): unknown =>
  JSON.parse(
    readFileSync(
      new URL(`../../../test/fixtures/account-coins/${name}.json`, import.meta.url),
      "utf8",
    ),
  );

/** A request the provider received: its URL and its JSON body. */
export interface Sent {
  readonly url: string;
  readonly body: unknown;
}

/** A provider that answers each request with `answer` (a body, or a body and an HTTP status). */
export function provider(answer: (sent: Sent) => unknown) {
  const sent: Sent[] = [];
  let pending = 0;
  let mostPending = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      pending += 1;
      mostPending = Math.max(mostPending, pending);
      await new Promise((resolve) => setTimeout(resolve, 0));
      const request = {
        url: requestUrl(input),
        body: init?.body === undefined ? undefined : JSON.parse(requestBodyText(init.body)),
      };
      sent.push(request);
      pending -= 1;
      const reply = answer(request);
      const withStatus =
        typeof reply === "object" && reply !== null && "status" in reply && "body" in reply
          ? (reply as { status: number; body: unknown })
          : { status: 200, body: reply };
      return new Response(JSON.stringify(withStatus.body), { status: withStatus.status });
    }),
  );
  return { sent, mostPending: () => mostPending };
}

/** Reads `addresses` with the account reader of `coin`. */
export const read = (coin: string, addresses: string[], signal?: AbortSignal) =>
  accountStatesReader(accountCoin(coin)).read(addresses, signal);
