// The fixtures of the Blockfrost-compatible API (packages/public-data-providers/tests/fixtures/
// blockfrost/) and a fake fetch that serves them as Demeter's endpoint, recording every request,
// for the Cardano reader's tests. Public data only: addresses of "abandon … about" (Ledger and
// Icarus accounts 0 and 1, from the Deriver's rows and Koios's public answers of 2026-11-14),
// CIP-19's published vectors and addresses built from their public parts, the OpenAPI document's
// example values, and synthetic amounts.
import { readFileSync } from "node:fs";
import { vi } from "vitest";
import { BlockfrostReader } from "../../packages/public-data-providers/src/cardano/blockfrost.js";
import { CARDANO_FACTS } from "../../packages/public-data-providers/src/cardano/cardano-facts.js";
import { ProviderKey } from "../../packages/public-data-providers/src/cardano/provider-key.js";
import { requestUrl } from "./fetch-request.js";

export { requestUrl };

/** Demeter's mainnet endpoint, as a request's URL starts with it. */
export const ENDPOINT = CARDANO_FACTS.endpoint;

/** A Demeter key of the admitted shape that is visibly fake; no real key is ever used in a test. */
export const TEST_KEY = "TESTONLY_TESTONLY_TESTONLY_TESTONLY";

/** The fake key as the reader takes it. */
export const key = new ProviderKey(TEST_KEY);

/** A new reader, with a pace and a wait of its own, as a page loaded again would make. */
export const reader = (): BlockfrostReader => new BlockfrostReader();

/** Stake addresses of "abandon … about": Ledger account 0, Icarus accounts 0 and 1. */
export const STAKE = Object.freeze({
  ledger: "stake1uywjy7h05jmhx9y3wzy94td6xz4txynuccgam0zfn800v8qq33z29",
  icarus: "stake1u8j40zgr2gy4788kl54h6x3gu0pukq5lfr8nflufpg5dzaskqlx2l",
  // Never seen on mainnet (Koios, 2026-11-14).
  unseen: "stake1uytze07evrznjvz5r3ny883pkcq3lmtf06l4gzlcdtkr0cqwlxrdw",
  // CIP-19's reward address of its test stake key, which no fixture account lists.
  cip19: "stake1uyehkck0lajq8gr28t9uxnuvgcqrc6070x3k9r8048z8y5gh6ffgw",
});

/** Addresses the fixtures list under Ledger account 0's stake key, and others. */
export const ADDRESS = Object.freeze({
  // m/1852'/1815'/0'/0/0, /1/0 and /0/5 of Ledger's root, with the stake key /2/0.
  ledgerReceive:
    "addr1qy2vzmtlgvjrhkq50rngh8d482zj3l20kyrc6kx4ffl3zfqayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwqf7zhh2",
  ledgerChange:
    "addr1qx666n5qs5c8gjqjfr2v4c3ny209ng5s0rsthnuels0el0sayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwq6avqke",
  ledgerFifth:
    "addr1q8muu868678ae33qfj2ccu6fu4t0492eewtujzq09kyrwwgayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwq5kt7sh",
  // CIP-19's script hash and payment key hash with Ledger's stake key (header types 1 and 0).
  ledgerScript:
    "addr1z8phkx6acpnf78fuvxn0mkew3l0fd058hzquvz7w36x4gtcayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwq938f7h",
  ledgerOtherKey:
    "addr1qx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzersayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwqeytmcx",
  // CIP-19's vectors: a pointer address (type 4), a base address of its own stake key (type 0),
  // an enterprise address (type 6) and a script's enterprise address (type 7).
  pointer: "addr1gx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer5pnz75xxcrzqf96k",
  cip19Base:
    "addr1qx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3n0d3vllmyqwsx5wktcd8cc3sq835lu7drv2xwl2wywfgse35a3x",
  enterprise: "addr1vx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzers66hrl8",
  scriptEnterprise: "addr1w8phkx6acpnf78fuvxn0mkew3l0fd058hzquvz7w36x4gtcyjy7wx",
});

/** The OpenAPI document's example units, which the fixtures hold. */
export const UNIT = Object.freeze({
  a: "b0d07d45fe9514f80213f4020e5a61241458be626841cde717cb38a76e7574636f696e",
  b: "d5e6bf0500378d4f0da4e8dde6becec7621cd8cbf5cbb9b87013d4cc537061636542756433343132",
});

/** The synthetic transactions of the history fixtures, oldest first, by their fixture name. */
export const TX = Object.freeze({
  received: "225815a99860d7d48370ebb1b647486b0ddf905a4708aeea0414268f01859ad7",
  "failed-script": "938986266f98c28185542f7b7252f0ef887581b987410a4cd207b423b66e7bb9",
  reference: "3eb173536c30511b226a8f8fcf1bfa9ce4be22d8384e68cbeb03a55ddefe9f02",
});

const FIXTURES = new URL(
  "../../packages/public-data-providers/tests/fixtures/blockfrost/",
  import.meta.url,
);

/** The text of the fixture file `name`. */
export function fixtureText(name: string): string {
  return readFileSync(new URL(name, FIXTURES), "utf8");
}

/** The JSON of the fixture file `name`, as a fresh value each time. */
export function fixture(name: string): unknown {
  return JSON.parse(fixtureText(name)) as unknown;
}

/** One request the fake fetch received. */
export interface Sent {
  readonly url: string;
  readonly init: RequestInit | undefined;
  /** performance.now() when it arrived. */
  readonly at: number;
}

/**
 * A fake answer: a status (200 by default), a body, JSON unless it is text already, and its
 * headers.
 */
export interface Reply {
  readonly status?: number;
  readonly body: unknown;
  readonly headers?: Readonly<Record<string, string>>;
}

/** An answer of `status` with the fixture body of that error (error-<status>.json). */
export const errorReply = (status: number): Reply => ({
  status,
  body: fixture(`error-${status}.json`),
});

/** Demeter's answer of `status` with an empty body, as its 401 and 429 come, with `headers`. */
export const emptyReply = (status: number, headers: Record<string, string> = {}): Reply => ({
  status,
  body: "",
  headers,
});

/**
 * Stubs fetch with a provider whose answer to each request is `answer(path, query)`: the path
 * below the endpoint and the query. It returns the requests received, in order, with how many
 * were ever pending at once.
 */
export function serveBlockfrost(answer: (path: string, query: URLSearchParams) => Reply): {
  readonly sent: Sent[];
  readonly mostPending: () => number;
} {
  const sent: Sent[] = [];
  let pending = 0;
  let mostPending = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push({ url: requestUrl(input), init, at: performance.now() });
      pending += 1;
      mostPending = Math.max(mostPending, pending);
      await new Promise((resolve) => setTimeout(resolve, 0));
      pending -= 1;
      const url = new URL(requestUrl(input));
      const {
        status = 200,
        body,
        headers,
      } = answer(url.pathname.replace(/^\/api\/v0/u, ""), url.searchParams);
      return new Response(typeof body === "string" ? body : JSON.stringify(body), {
        status,
        headers: headers ?? {},
      });
    }),
  );
  return { sent, mostPending: () => mostPending };
}

/**
 * The page of Ledger's receive address's transactions that `query` asks for: its count, its page
 * and its order (oldest first by default, as Blockfrost's).
 */
function transactionsPage(query: URLSearchParams): Reply {
  const entries = fixture("address-transactions.json") as unknown[];
  const ordered = query.get("order") === "desc" ? entries : entries.reverse();
  const count = Number(query.get("count") ?? 100);
  const page = Number(query.get("page") ?? 1);
  return { body: ordered.slice((page - 1) * count, page * count) };
}

/** The answers of the history fixtures' transactions, by path. */
const TX_ANSWERS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(TX).flatMap(([name, hash]) => [
    [`/txs/${hash}`, `tx-${name}.json`],
    [`/txs/${hash}/utxos`, `tx-${name}-utxos.json`],
  ]),
);

/**
 * The fixture answers of Ledger account 0, Icarus account 0, the unseen account, and Ledger's
 * receive address with its transactions, by path.
 */
export function fixtureAnswer(path: string, query: URLSearchParams): Reply {
  if (path === `/addresses/${ADDRESS.ledgerReceive}/transactions`) return transactionsPage(query);
  const firstPage = query.get("page") === "1";
  const pages: Readonly<Record<string, string>> = {
    [`/accounts/${STAKE.ledger}/addresses`]: "account-addresses.json",
    [`/accounts/${STAKE.ledger}/utxos`]: "account-utxos.json",
    [`/accounts/${STAKE.ledger}/addresses/assets`]: "account-addresses-assets.json",
  };
  const listed = pages[path];
  if (listed !== undefined) return { body: firstPage ? fixture(listed) : [] };
  const single: Readonly<Record<string, string>> = {
    "/blocks/latest": "blocks-latest.json",
    [`/accounts/${STAKE.ledger}`]: "account-registered.json",
    [`/accounts/${STAKE.icarus}`]: "account-unregistered.json",
    [`/accounts/${STAKE.ledger}/addresses/total`]: "account-addresses-total.json",
    [`/addresses/${ADDRESS.ledgerReceive}`]: "address.json",
    [`/addresses/${ADDRESS.ledgerReceive}/total`]: "address-total.json",
    ...TX_ANSWERS,
  };
  const name = single[path];
  return name === undefined ? errorReply(404) : { body: fixture(name) };
}

/** The fixture answers, with `changes` answering some paths instead. */
export const serve = (changes: Readonly<Record<string, Reply>> = {}) =>
  serveBlockfrost((path, query) => changes[path] ?? fixtureAnswer(path, query));

/** The paths and queries of the requests `sent`, below the endpoint. */
export const paths = (sent: readonly { url: string }[]): string[] =>
  sent.map(({ url }) => url.slice(ENDPOINT.length));

/** The fixture `name` (an object) with `change` merged in. */
export const changed = (
  name: string,
  change: Record<string, unknown>,
): Record<string, unknown> => ({
  ...(fixture(name) as Record<string, unknown>),
  ...change,
});
