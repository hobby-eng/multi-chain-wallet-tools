// What Cardano is to the connected tools' public reads: its unit, and the endpoint, pace and bounds
// of its one provider, Demeter's Blockfrost-compatible API, which answers only requests that carry
// the person's own Demeter key. Cardano is no row of the account coin table (account-coins.json):
// its reads need that key, read stake accounts with their addresses and UTxOs, and page through
// lists. Demeter's facts below are those of https://demeter.run/docs/blockfrost and
// https://demeter.run/free-tier, checked against the live API on 2026-12-13.

/** The Cardano facts of the connected tools. */
export const CARDANO_FACTS = Object.freeze({
  label: "Cardano",
  /** The native asset's ticker. */
  asset: "ADA",
  /** The atomic unit that amounts count; 1 ADA is 1,000,000 lovelace. */
  atomicUnit: "lovelace",
  decimals: 6,
  /** The provider as a person reads its name. */
  provider: "Demeter",
  /** Demeter's Cardano mainnet endpoint of the Blockfrost-compatible API. */
  endpoint: "https://cardano-mainnet.blockfrost-m1.dmtr.host/api/v0",
  /**
   * The least time in milliseconds from the end of one request to the start of the next, one at a
   * time: Demeter's Free tier allows a port 5 requests a second, and this stays under it.
   */
  pace: 210,
  /**
   * The longest wait in seconds after an HTTP 429 before its one retry. Demeter's 429 carries
   * Retry-After; a longer wait than this (a day's requests used up) is not waited out.
   */
  rateLimitWaitMaximum: 60,
  /**
   * The wait in seconds after a 429 whose Retry-After a page cannot read: Demeter's limits count
   * over one-minute windows, and a browser hides the header unless the answer exposes it.
   */
  rateLimitWaitDefault: 60,
  /**
   * How old in seconds Demeter's answers about addresses and accounts may be: it caches them and
   * shares them among its callers, so two pages of one list may show the chain at two moments.
   * Assumed: an answer of /blocks/latest is no older either, which Demeter does not document; the
   * live check (pnpm test:cardano:demeter-mainnet) fails when its Age header says otherwise.
   */
  cacheAge: 20,
  /** Entries per page: the largest `count` of the Blockfrost-compatible API (1 to 100). */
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
  | "cardano.key-private"
  | "cardano.key-refused"
  | "cardano.rate-limited"
  | "cardano.invalid-request"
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

/** Where a person gets the key, as the messages name it. */
const KEY_SOURCE = "demeter.run";

/** The one source of the Cardano reads' refusals and failures, each built from its code. */
export const CARDANO_ERRORS = Object.freeze({
  keyShape: () =>
    new CardanoProviderError(
      "cardano.key-shape",
      `Enter your Demeter API key of a Cardano mainnet Blockfrost-compatible port, from ${KEY_SOURCE}: 16 to 128 letters, digits, "-" or "_".`,
    ),
  keyPrivate: () =>
    new CardanoProviderError(
      "cardano.key-private",
      "This is not a Demeter API key: it reads as a recovery phrase, a seed or a private key, so it was not sent. Enter your Demeter API key.",
    ),
  // A 401 is decided by its status alone: Demeter sends it with an empty body for a key that is
  // missing, unknown or deleted, and for a key of another network's port.
  keyRefused: () =>
    new CardanoProviderError(
      "cardano.key-refused",
      `Demeter refused the key (HTTP 401): it is missing, unknown or deleted, or not of a Cardano mainnet port. Get a free key at ${KEY_SOURCE}.`,
    ),
  rateLimited: () =>
    new CardanoProviderError(
      "cardano.rate-limited",
      "Demeter is limiting this key's requests: the free tier's request limit was reached. Try again later.",
    ),
  invalidRequest: () =>
    new CardanoProviderError(
      "cardano.invalid-request",
      "Demeter refused the request as invalid (HTTP 400). This is a defect of this tool: the lookup was stopped.",
    ),
  http: (status: number) =>
    new CardanoProviderError(
      "cardano.http",
      `Demeter answered HTTP ${status}, so this Cardano lookup failed.`,
    ),
  network: () =>
    new CardanoProviderError(
      "cardano.network",
      "Demeter could not be reached: the request failed, was redirected or timed out.",
    ),
  response: (what: string) =>
    new CardanoProviderError("cardano.response", `Demeter returned ${what}.`),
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

/**
 * The one source of what the pages say of Cardano's provider: the notice shown wherever Cardano is
 * chosen or its key field is shown, and the status of a wait.
 */
export const CARDANO_TEXTS = Object.freeze({
  /** What a person needs before a Cardano lookup or scan can start. */
  keyNotice: `Cardano lookups need your own free Demeter key. Sign up at ${KEY_SOURCE}, create a Cardano mainnet port of the Blockfrost-compatible API on the Free tier, and enrol your Demeter project in the free-tier program within 30 days. The key stays in this page and goes only to Demeter.`,
  /** The status of a read that waits `seconds` before it asks Demeter again. */
  rateLimitWait: (seconds: number) =>
    `Demeter is limiting this key's requests: waiting ${seconds} s before asking again.`,
  /**
   * The status of a read that has waited `seconds` for Demeter's answer, where the wait itself is
   * not seen (the Scanner's Network Worker makes it): a 429's wait or the cache's age.
   */
  answerWait: (seconds: number) =>
    `Waiting for Demeter's answer: ${seconds} s. A rate-limited request waits as Demeter asks, and a long list waits ${CARDANO_FACTS.cacheAge} s for its cache.`,
  /** The status of a list read that waits `seconds` for Demeter's cached answers to expire. */
  cacheWait: (seconds: number) =>
    `Waiting ${seconds} s for Demeter's cached answers to expire before reading a long list.`,
});
