// What Cardano is to the connected tools' public reads: its unit, and the endpoint, pace and bounds
// of its one provider, Blockfrost, which answers only requests that carry the person's own project
// ID. Cardano is no row of the account coin table (account-coins.json): its reads need that key,
// read stake accounts with their addresses and UTxOs, and page through lists.

/** The Cardano facts of the connected tools. */
export const CARDANO_FACTS = Object.freeze({
  label: "Cardano",
  /** The native asset's ticker. */
  asset: "ADA",
  /** The atomic unit that amounts count; 1 ADA is 1,000,000 lovelace. */
  atomicUnit: "lovelace",
  decimals: 6,
  /** Blockfrost's Cardano mainnet endpoint (OpenAPI @1d4d5d8, "Available networks"). */
  endpoint: "https://cardano-mainnet.blockfrost.io/api/v0",
  /**
   * The least time in milliseconds from the end of one request to the start of the next, one at a
   * time: Blockfrost limits a client to 10 requests a second (OpenAPI "Limits"), and this stays
   * under it without ever drawing on its burst allowance.
   */
  pace: 110,
  /** The rest in milliseconds after an HTTP 429 before its one retry. */
  rateLimitRest: 1_100,
  /** Entries per page: Blockfrost's largest `count` (OpenAPI, 1 to 100). */
  pageSize: 100,
  /** Pages read of one list at most (2,000 entries); a longer list is read as incomplete. */
  maxPages: 20,
  /**
   * Reads of one list whose entries can leave it while it is read (the unspent outputs under a
   * stake key, the assets they hold): a second read when a block came during the first, and none
   * after it.
   */
  listReads: 2,
  /** The most stake addresses one stake account lookup reads. */
  stakeBatch: 10,
  /**
   * The newest transactions of an address that a lookup reads by default and at most: each costs
   * two requests (its content and its inputs and outputs) after the list's pages.
   */
  historyDefault: 20,
  historyMaximum: 200,
});

/** The most lovelace there can ever be: Cardano's supply of 45 billion ADA. */
export const MAX_LOVELACE = 45_000_000_000n * 1_000_000n;

/** The largest quantity of one native asset that one output can hold: the ledger's Word64. */
export const MAX_OUTPUT_ASSET_QUANTITY = (1n << 64n) - 1n;

/** The stable codes of a refused Cardano read and of a provider answer that cannot be trusted. */
export type CardanoErrorCode =
  | "cardano.key-shape"
  | "cardano.key-network"
  | "cardano.key-refused"
  | "cardano.daily-limit"
  | "cardano.banned"
  | "cardano.rate-limited"
  | "cardano.http"
  | "cardano.network"
  | "cardano.response"
  | "cardano.address"
  | "cardano.batch";

/**
 * A refused Cardano read or a failed one; never read as an empty account. Its message is built from
 * its code alone (and an HTTP status), so that it never holds the provider key, the provider's own
 * text or what a person typed.
 */
export class CardanoProviderError extends Error {
  readonly code: CardanoErrorCode;

  constructor(code: CardanoErrorCode, message: string) {
    super(message);
    this.name = "CardanoProviderError";
    this.code = code;
  }
}

/** What a stake address or address check refused, as its message names it. */
type CardanoAddressWhat = "stake address (stake1…)" | "address (addr1…)";

/** The one source of the Cardano reads' refusals and failures, each built from its code. */
export const CARDANO_ERRORS = Object.freeze({
  keyShape: () =>
    new CardanoProviderError(
      "cardano.key-shape",
      "Enter a Blockfrost mainnet project ID: mainnet followed by 32 letters and digits.",
    ),
  keyNetwork: () =>
    new CardanoProviderError(
      "cardano.key-network",
      "Cardano mainnet only: enter the project ID of a Blockfrost mainnet project, not of preprod or preview.",
    ),
  // A 403 is decided by its status alone, since a stalled body must not hold a refusal: it is the
  // API's refusal of the project ID, or the edge's block of the request, which sends HTML.
  keyRefused: () =>
    new CardanoProviderError(
      "cardano.key-refused",
      "Blockfrost refused the request (HTTP 403): the project ID is not valid or not for mainnet, or Blockfrost blocked the request.",
    ),
  dailyLimit: () =>
    new CardanoProviderError(
      "cardano.daily-limit",
      "This Blockfrost project has used its requests for today; the count restarts at midnight UTC.",
    ),
  banned: () =>
    new CardanoProviderError(
      "cardano.banned",
      "Blockfrost is refusing requests from this IP address for a while after too many requests.",
    ),
  rateLimited: () =>
    new CardanoProviderError(
      "cardano.rate-limited",
      "Blockfrost is limiting requests from this IP address; try again in a minute.",
    ),
  http: (status: number) =>
    new CardanoProviderError(
      "cardano.http",
      `Blockfrost answered HTTP ${status}, so this Cardano lookup failed.`,
    ),
  network: () =>
    new CardanoProviderError(
      "cardano.network",
      "Blockfrost could not be reached: the request failed, was redirected or timed out.",
    ),
  response: (what: string) =>
    new CardanoProviderError("cardano.response", `Blockfrost returned ${what}.`),
  address: (what: CardanoAddressWhat) =>
    new CardanoProviderError(
      "cardano.address",
      `Cardano lookups take a Cardano mainnet ${what} in its canonical lower-case form.`,
    ),
  batch: () =>
    new CardanoProviderError(
      "cardano.batch",
      `Cardano stake lookups take 1 to ${CARDANO_FACTS.stakeBatch} stake addresses at a time.`,
    ),
});
