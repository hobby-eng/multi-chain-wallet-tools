// The Cardano reads of the connected tools from Demeter's Blockfrost-compatible mainnet API, with
// the person's own Demeter key. Every request is a GET of the fixed endpoint, a fixed path whose
// segments are canonical bech32 texts checked here, and a query of whole numbers only; the key
// travels in the project_id header and nowhere else. Requests go one at a time at the Free tier's
// pace. An HTTP 429 is asked again once after the wait its Retry-After asks for, when that wait is
// short; a second 429 or a longer wait ends the read. A 401 refuses the key, a 400 is this tool's
// defect, every other status fails with a message built from the status alone, and a 404 means
// "never seen" only for an account or an address, and only as the API's documented 404 answer.
import { networkCancelledError } from "@ckd/core/error-handling.js";
import {
  readCardanoMainnetAddress,
  type CardanoAddressReading,
} from "@ckd/coins/cardano/address.js";
import { fetchJsonOfAnyStatus, type AnyStatusAnswer } from "../http.js";
import { Pacer, waitFor } from "../pacer.js";
import {
  addressPage,
  assetPage,
  isNotFoundAnswer,
  latestBlockOf,
  seenAddressOf,
  stakeAccountOf,
  totalsOf,
  transactionOf,
  transactionPage,
  transactionUtxosOf,
  unseenStakeAccount,
  utxoPage,
  type LatestBlock,
  type TransactionEntry,
} from "./blockfrost-answers.js";
import { addressTransaction, assertHistoryFits } from "./blockfrost-history.js";
import {
  CARDANO_ERRORS,
  CARDANO_FACTS,
  CARDANO_TEXTS,
  type CardanoProviderError,
} from "./cardano-facts.js";
import type {
  CardanoAddressHistory,
  CardanoAddressSummary,
  CardanoAsset,
  CardanoStakeAccount,
  CardanoStakeAccountDetail,
  CardanoStakeAccountSummary,
  CardanoUtxo,
} from "./chain-reader.js";
import type { ProviderKey } from "./provider-key.js";

/** The HTTP statuses that the reads tell apart (Demeter's documented answers). */
const STATUS = Object.freeze({
  invalidRequest: 400,
  unauthorized: 401,
  notFound: 404,
  rateLimited: 429,
});

/** Hears the status of a wait of the reader, as text a page shows (CARDANO_TEXTS). */
export type CardanoWaitListener = (status: string) => void;

/** A list read page by page: its entries, and whether they are the whole list. */
interface ListRead<T> {
  readonly entries: T[];
  readonly complete: boolean;
}

/**
 * One pass over a list's pages: what it read and how many pages it asked for, and whether it
 * stopped at an entry that came again (`repeated`, the list then incomplete).
 */
/** A read of a list whose entries can move (#movingList), with the latest block's height before it. */
interface MovingListRead<T> extends ListRead<T> {
  readonly height: string;
}

interface PagesRead<T> extends ListRead<T> {
  readonly pages: number;
  readonly repeated: boolean;
}

/** The failure of a list in which an entry came twice and no move of the chain explains it. */
const repeatedEntry = () => CARDANO_ERRORS.response("the same entry twice in one list");

/**
 * A list read page by page: its path, the entries of one page's answer, and the text that tells
 * two entries apart.
 */
interface PagedList<T> {
  readonly path: string;
  readonly parse: (body: unknown) => T[];
  readonly identity: (entry: T) => string;
}

/** Every address that ever named the stake key of the canonical stake address `account`. */
const addressList = (account: string): PagedList<string> => ({
  path: `/accounts/${account}/addresses`,
  parse: (body) => addressPage(body, account),
  identity: (address) => address,
});

/** The unspent outputs at the addresses that name the stake key of `account`. */
const utxoList = (account: string): PagedList<CardanoUtxo> => ({
  path: `/accounts/${account}/utxos`,
  parse: (body) => utxoPage(body, account),
  identity: ({ txHash, outputIndex }) => `${txHash}#${outputIndex}`,
});

/** The sums of the native assets that those outputs hold. */
const assetList = (account: string): PagedList<CardanoAsset> => ({
  path: `/accounts/${account}/addresses/assets`,
  parse: assetPage,
  identity: ({ unit }) => unit,
});

/**
 * This module's part of every request: the key, in its header and nowhere else. boundedFetch puts
 * PROVIDER_REQUEST_POLICY over it, whose refusal of every redirect keeps the key at Demeter:
 * Fetch keeps every header but Authorization across a redirect to another host. The policy also
 * sends no cookie or referrer and keeps no cache entry.
 */
function requestInit(key: ProviderKey): RequestInit {
  return { headers: { project_id: key.reveal() } };
}

/** The query of page `page` of a list, in pages of the largest size the API allows. */
const pageQuery = (page: number): string => `?count=${CARDANO_FACTS.pageSize}&page=${page}`;

/** `value` as a canonical stake address (stake1…), or the refusal, before any request. */
function canonicalStakeAddress(value: string): string {
  if (readCardanoMainnetAddress(value)?.kind !== "reward")
    throw CARDANO_ERRORS.address("stake address (stake1…)");
  return value;
}

/** `value` read as a canonical base, pointer or enterprise address, or the refusal. */
function canonicalAddress(value: string): CardanoAddressReading {
  const reading = readCardanoMainnetAddress(value);
  if (reading === undefined || reading.kind === "reward")
    throw CARDANO_ERRORS.address("address (addr1…)");
  return reading;
}

/**
 * One request; a failure without an HTTP answer ends as cancelled when `signal` aborted, and
 * otherwise as the coded network failure.
 */
async function send(
  url: string,
  init: RequestInit,
  signal: AbortSignal | undefined,
): Promise<AnyStatusAnswer> {
  try {
    return await fetchJsonOfAnyStatus(url, init, [STATUS.notFound], signal);
  } catch {
    // Replaced, never passed on: the error's text is the host's or the runtime's and may name the
    // request, and an AbortError that this read's own signal did not cause is no cancellation.
    if (signal?.aborted) throw networkCancelledError();
    throw CARDANO_ERRORS.network();
  }
}

/** The coded failure of the HTTP error status `status`, built from the status alone. */
function statusError(status: number): CardanoProviderError {
  switch (status) {
    case STATUS.invalidRequest:
      return CARDANO_ERRORS.invalidRequest();
    case STATUS.unauthorized:
      return CARDANO_ERRORS.keyRefused();
    case STATUS.rateLimited:
      return CARDANO_ERRORS.rateLimited();
    default:
      return CARDANO_ERRORS.http(status);
  }
}

/** The body of a 2xx answer; every error status fails with its coded error. */
function bodyOf({ status, body, tooLarge }: AnyStatusAnswer): unknown {
  if (status < 200 || status >= 300) throw statusError(status);
  if (tooLarge) throw CARDANO_ERRORS.response("an answer too large to read");
  if (body === undefined) throw CARDANO_ERRORS.response("an answer that is not JSON");
  return body;
}

/**
 * The seconds the 429 `answer` asks a client to wait: its Retry-After, or the default where a page
 * cannot read the header.
 */
const askedWait = ({ retryAfter }: AnyStatusAnswer): number =>
  retryAfter ?? CARDANO_FACTS.rateLimitWaitDefault;

/**
 * The seconds to wait after the 429 `answer` before its retry; null where Demeter asks for longer
 * than the reader waits, which ends the read.
 */
function rateLimitWait(answer: AnyStatusAnswer): number | null {
  const seconds = askedWait(answer);
  return seconds <= CARDANO_FACTS.rateLimitWaitMaximum ? seconds : null;
}

/**
 * The body of an answer about an account or an address, or null where the API's documented 404
 * says that the chain never saw it. A 404 of another form (a proxy's page, say) says nothing about
 * the chain and fails.
 */
function seenBodyOf(answer: AnyStatusAnswer): { readonly body: unknown } | null {
  if (answer.status !== STATUS.notFound) return { body: bodyOf(answer) };
  if (!isNotFoundAnswer(answer.body))
    throw CARDANO_ERRORS.response("a 404 answer that is not its documented error");
  return null;
}

/** Whether two reads of the latest block found the same block: no block came between them. */
function sameBlock(before: LatestBlock, after: LatestBlock): boolean {
  return before.hash === after.hash && before.height === after.height;
}

/**
 * Cardano mainnet read from Demeter's Blockfrost-compatible API. Each read takes the person's
 * provider key for its requests only and keeps nothing of it. Every refusal and every failure is a
 * coded CardanoProviderError, never an empty answer, and a read whose signal aborts rejects as
 * cancelled.
 *
 * A reader keeps one pace for all of its reads, whichever caller sent them, so a page or a worker
 * keeps one reader. After a 429 every request of the reader waits out the wait Demeter asked for;
 * the listeners of onWait hear each wait as it starts.
 */
export class BlockfrostReader {
  readonly #pacer = new Pacer(CARDANO_FACTS.pace);
  /** When the wait after the last 429 ends, on performance.now()'s clock. */
  #restEnd = Number.NEGATIVE_INFINITY;
  readonly #listeners = new Set<CardanoWaitListener>();

  /** Lets `listener` hear each wait of the reader until the returned function is called. */
  onWait(listener: CardanoWaitListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** The height of the latest block, as decimal text. */
  async tip(key: ProviderKey, signal?: AbortSignal): Promise<string> {
    return (await this.#latestBlock(key, signal)).height;
  }

  /** The states of 1 to CARDANO_FACTS.stakeBatch canonical stake addresses, in their order. */
  async stakeAccounts(
    stakeAddresses: readonly string[],
    key: ProviderKey,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccount[]> {
    if (stakeAddresses.length < 1 || stakeAddresses.length > CARDANO_FACTS.stakeBatch)
      throw CARDANO_ERRORS.batch();
    // Every value is checked before the first request goes out.
    const checked = stakeAddresses.map(canonicalStakeAddress);
    const accounts: CardanoStakeAccount[] = [];
    for (const stakeAddress of checked)
      accounts.push(await this.#stakeAccount(stakeAddress, key, signal));
    return accounts;
  }

  /**
   * The addresses and unspent outputs under a stake address the chain has seen. The unspent outputs
   * are read first, as #movingList says; the addresses after them, in one pass: the API orders
   * them by the first output that named each, so the list grows only at its end and no address
   * moves onto a page already read. Every address that held one of the outputs is therefore in a
   * complete address list read as new as the outputs. Demeter's cache can answer the addresses
   * older than the outputs, so a list that lacks the address of an output is read once more after
   * the cache's age; an output at an address that list lacks too fails the read.
   */
  async stakeAccountDetail(
    stakeAddress: string,
    key: ProviderKey,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccountDetail> {
    const account = canonicalStakeAddress(stakeAddress);
    const utxos = await this.#movingList(utxoList(account), key, signal);
    const listsEvery = ({ entries, complete }: ListRead<string>): boolean => {
      const listed = new Set(entries);
      return !complete || utxos.entries.every(({ address }) => listed.has(address));
    };
    let addresses = await this.#onePassList(addressList(account), key, signal);
    if (!listsEvery(addresses)) {
      await this.#waitOutCache(signal);
      addresses = await this.#onePassList(addressList(account), key, signal);
      if (!listsEvery(addresses))
        throw CARDANO_ERRORS.response(
          "an unspent output at an address the stake key does not list",
        );
    }
    return {
      stakeAddress: account,
      height: utxos.height,
      addresses: addresses.entries,
      addressesComplete: addresses.complete,
      utxos: utxos.entries,
      utxosComplete: utxos.complete,
    };
  }

  /** One canonical base, pointer or enterprise address. */
  async addressSummary(
    address: string,
    key: ProviderKey,
    signal?: AbortSignal,
  ): Promise<CardanoAddressSummary> {
    const reading = canonicalAddress(address);
    const answer = seenBodyOf(await this.#exchange(`/addresses/${address}`, key, signal));
    if (answer === null)
      return {
        address,
        seen: false,
        balance: { lovelace: "0", assets: [] },
        stakeAddress: reading.stakeAddress,
        script: reading.script,
        totals: null,
      };
    const seen = seenAddressOf(answer.body, address, reading);
    const totals = totalsOf(
      await this.#get(`/addresses/${address}/total`, key, signal),
      "address",
      address,
    );
    return { address, seen: true, ...seen, totals };
  }

  /**
   * The newest `limit` transactions of the address that `summary` (addressSummary) read, newest
   * first, each as the address saw it (blockfrost-history.ts); when they are all of them, they must
   * add up to its totals and balance. The list is read in pages of the newest first; a repeated
   * transaction or entries out of descending order of height or block time fail the read, as does a
   * transaction whose content names another height or block time than its entry. A list that ends
   * at another number than the address's transaction count, whatever the limit, gives that number
   * alone (CardanoAddressHistory.listed).
   */
  async addressHistory(
    summary: CardanoAddressSummary,
    limit: number,
    key: ProviderKey,
    signal?: AbortSignal,
  ): Promise<CardanoAddressHistory> {
    const { address } = summary;
    canonicalAddress(address);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > CARDANO_FACTS.historyMaximum)
      throw CARDANO_ERRORS.response("a history limit out of range");
    const total = summary.totals?.transactions ?? 0;
    if (!summary.seen || total === 0) {
      // No transaction is a whole history too: the address must then hold nothing (AUD-042-FUN005).
      assertHistoryFits(summary, [], true);
      return { transactions: [], total: 0, firstTime: null };
    }
    const entries = await this.#newestTransactions(
      address,
      Math.min(limit, total),
      total,
      key,
      signal,
    );
    if (!Array.isArray(entries)) return { transactions: [], total, firstTime: null, ...entries };
    const transactions = [];
    for (const { hash, height, time } of entries) {
      const content = transactionOf(await this.#get(`/txs/${hash}`, key, signal), hash);
      if (content.height !== height)
        throw CARDANO_ERRORS.response("a transaction at another height");
      // The first date comes from the list and the newest from the content (AUD-042-FUN016).
      if (content.time !== time)
        throw CARDANO_ERRORS.response("a transaction at another block time");
      const io = transactionUtxosOf(await this.#get(`/txs/${hash}/utxos`, key, signal), hash);
      transactions.push(addressTransaction(address, hash, content, io));
    }
    assertHistoryFits(summary, transactions, transactions.length === total);
    const oldest = entries.at(-1);
    const firstTime =
      transactions.length === total || oldest === undefined
        ? (oldest?.time ?? null)
        : await this.#firstTime(address, oldest, key, signal);
    return { transactions, total, firstTime };
  }

  /**
   * The block time of the first transaction of `address`, whose newest transactions read end at
   * `oldest`: the first can be no later than it.
   */
  async #firstTime(
    address: string,
    oldest: TransactionEntry,
    key: ProviderKey,
    signal: AbortSignal | undefined,
  ): Promise<number> {
    const [first] = transactionPage(
      await this.#get(`/addresses/${address}/transactions?count=1&page=1&order=asc`, key, signal),
    );
    if (first === undefined || first.height > oldest.height || first.time > oldest.time)
      throw CARDANO_ERRORS.response("a first transaction after the newest ones");
    return first.time;
  }

  /**
   * The newest `wanted` of the `total` transactions of `address`, checked as addressHistory says;
   * or, where the list ends at another number than `total`, that number.
   */
  async #newestTransactions(
    address: string,
    wanted: number,
    total: number,
    key: ProviderKey,
    signal: AbortSignal | undefined,
  ): Promise<TransactionEntry[] | { readonly listed: number }> {
    const entries: TransactionEntry[] = [];
    const hashes = new Set<string>();
    for (let page = 1; entries.length < wanted; page += 1) {
      // Pages after the first end at the height of the first page's newest entry: the list up to a
      // block never changes, so a later page that Demeter's cache answers from another moment
      // than the first, or a transaction that came meanwhile, cannot shift an entry past both.
      const anchor = page === 1 ? "" : `&to=${entries[0]?.height ?? 0}`;
      const found = transactionPage(
        await this.#get(
          `/addresses/${address}/transactions${pageQuery(page)}&order=desc${anchor}`,
          key,
          signal,
        ),
      );
      for (const entry of found) {
        const last = entries.at(-1);
        if (hashes.has(entry.hash)) throw repeatedEntry();
        // A block's time is never below an older block's, and its transactions share it: down the
        // list, times never rise (AUD-042-FUN016).
        if (
          last !== undefined &&
          (entry.height > last.height ||
            entry.time > last.time ||
            (entry.height === last.height && entry.index >= last.index))
        )
          throw CARDANO_ERRORS.response("a transaction list out of order");
        hashes.add(entry.hash);
        entries.push(entry);
      }
      // A short page ends the list, whatever was asked of it: it then holds the address's count.
      if (found.length < CARDANO_FACTS.pageSize) {
        if (entries.length !== total) return { listed: entries.length };
        break;
      }
    }
    return entries.slice(0, wanted);
  }

  /**
   * One stake address with the totals, addresses and assets of every address naming it; the
   * addresses are read as in stakeAccountDetail, the assets as #movingList says.
   */
  async stakeAccountSummary(
    stakeAddress: string,
    key: ProviderKey,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccountSummary> {
    const checked = canonicalStakeAddress(stakeAddress);
    const account = await this.#stakeAccount(checked, key, signal);
    // An account the chain never saw has no address and no asset; nothing more is asked.
    if (!account.seen)
      return {
        account,
        totals: null,
        addresses: [],
        addressesComplete: true,
        assets: [],
        assetsComplete: true,
      };
    const totals = totalsOf(
      await this.#get(`/accounts/${checked}/addresses/total`, key, signal),
      "stake_address",
      checked,
    );
    const addresses = await this.#onePassList(addressList(checked), key, signal);
    const assets = await this.#movingList(assetList(checked), key, signal);
    return {
      account,
      totals,
      addresses: addresses.entries,
      addressesComplete: addresses.complete,
      assets: assets.entries,
      assetsComplete: assets.complete,
    };
  }

  /** The state of the canonical `stakeAddress`; the API's 404 says the chain never saw it. */
  async #stakeAccount(
    stakeAddress: string,
    key: ProviderKey,
    signal: AbortSignal | undefined,
  ): Promise<CardanoStakeAccount> {
    const answer = seenBodyOf(await this.#exchange(`/accounts/${stakeAddress}`, key, signal));
    return answer === null
      ? unseenStakeAccount(stakeAddress)
      : stakeAccountOf(answer.body, stakeAddress);
  }

  /** The latest block: its hash and height. */
  async #latestBlock(key: ProviderKey, signal: AbortSignal | undefined): Promise<LatestBlock> {
    return latestBlockOf(await this.#get("/blocks/latest", key, signal));
  }

  /** The body of `path`'s answer, where a 404 fails like any other error status. */
  async #get(path: string, key: ProviderKey, signal: AbortSignal | undefined): Promise<unknown> {
    return bodyOf(await this.#exchange(path, key, signal));
  }

  /**
   * One pass over the pages of `list`, up to `maxPages`: a page shorter than a full one is the
   * list's end, and a list whose last page read is full may hold more and is incomplete.
   *
   * The API pages by offset over the list as it stands when each page is asked, and Demeter may
   * answer each page from its cache, up to CARDANO_FACTS.cacheAge old, so a list that changes
   * between the moments two pages show shifts under the pass. An entry pushed onto a later page
   * (one that moved later in the list, or an entry before it that a rollback brought back) comes
   * again there: the pass stops at the first entry that comes twice and says so, and its caller decides.
   * A list that only grows at its end fails on it (#onePassList); a list whose entries can move
   * asks the latest block (#movingList). An entry pulled onto a page already read, as when an entry
   * before it leaves the list, is skipped without a sign that the pass could see: #movingList
   * brackets such a list with the latest block.
   */
  async #pass<T>(
    { path, parse, identity }: PagedList<T>,
    key: ProviderKey,
    signal: AbortSignal | undefined,
    maxPages: number = CARDANO_FACTS.maxPages,
  ): Promise<PagesRead<T>> {
    const entries: T[] = [];
    const identities = new Set<string>();
    for (let page = 1; page <= maxPages; page += 1) {
      const found = parse(await this.#get(`${path}${pageQuery(page)}`, key, signal));
      for (const entry of found) {
        const id = identity(entry);
        if (identities.has(id)) return { entries, complete: false, pages: page, repeated: true };
        identities.add(id);
        entries.push(entry);
      }
      if (found.length < CARDANO_FACTS.pageSize)
        return { entries, complete: true, pages: page, repeated: false };
    }
    return { entries, complete: false, pages: maxPages, repeated: false };
  }

  /**
   * A list that only grows at its end, such as the addresses under a stake key, read in one pass:
   * no move of the chain brings one of its entries back, so an entry that comes twice is the
   * answer's own and fails the read.
   */
  async #onePassList<T>(
    list: PagedList<T>,
    key: ProviderKey,
    signal: AbortSignal | undefined,
  ): Promise<ListRead<T>> {
    const { entries, complete, repeated } = await this.#pass(list, key, signal);
    if (repeated) throw repeatedEntry();
    return { entries, complete };
  }

  /**
   * A list whose entries can leave it or move later in it while it is read: the unspent outputs
   * under a stake key, and the sums of the assets they hold, of which an asset leaves when its last
   * output is spent and moves later when its first one is. Its first page is read after the latest
   * block: a list that ends on it, without an entry twice, is one answer and needs no bracket; its
   * height is that block's, though Demeter's cache may answer the page up to
   * CARDANO_FACTS.cacheAge older.
   *
   * A longer list is read under a bracket: the latest block is read, the reader waits out the
   * cache's age, so that no page can show the chain before that block, the pass is made, the reader
   * waits out the cache's age again, so that the closing read of the latest block shows the chain
   * no earlier than the pass's end even when Demeter caches it, and that read is made. A pass that
   * reached CARDANO_FACTS.maxPages is incomplete at once, whatever the chain did.
   *
   * When the block is the same, the chain held still from the moment the oldest page can show to
   * the end of the pass: an entry that came twice is the
   * answer's own, and the read fails. When a block came, the bracketed read is made once more; when
   * a block came during that one too, its entries come back incomplete (CARDANO_FACTS.listReads).
   */
  async #movingList<T>(
    list: PagedList<T>,
    key: ProviderKey,
    signal: AbortSignal | undefined,
  ): Promise<MovingListRead<T>> {
    const { height } = await this.#latestBlock(key, signal);
    const first = await this.#pass(list, key, signal, 1);
    if (first.complete) return { entries: first.entries, complete: true, height };
    for (let read = 1; ; read += 1) {
      const before = await this.#latestBlock(key, signal);
      await this.#waitOutCache(signal);
      const { entries, complete, pages, repeated } = await this.#pass(list, key, signal);
      if (!repeated && !complete && pages === CARDANO_FACTS.maxPages)
        return { entries, complete: false, height: before.height };
      await this.#waitOutCache(signal);
      const after = await this.#latestBlock(key, signal);
      if (sameBlock(before, after)) {
        if (repeated) throw repeatedEntry();
        return { entries, complete, height: before.height };
      }
      if (read === CARDANO_FACTS.listReads)
        return { entries, complete: false, height: before.height };
    }
  }

  /** Waits CARDANO_FACTS.cacheAge, which the listeners hear, until no cached answer is older. */
  async #waitOutCache(signal: AbortSignal | undefined): Promise<void> {
    this.#announce(CARDANO_TEXTS.cacheWait(CARDANO_FACTS.cacheAge));
    await waitFor(CARDANO_FACTS.cacheAge * 1_000, signal);
  }

  /** Tells every listener `status`. */
  #announce(status: string): void {
    for (const listener of this.#listeners) listener(status);
  }

  /**
   * One read of `path` in its turn under the pace, asked again once when Demeter rate-limited it
   * and asked for a wait the reader takes; the retry keeps the turn, so no other request comes
   * between them. A second 429 ends the read as the free tier's limit reached, and so does a 429
   * that asks for a longer wait.
   */
  async #exchange(
    path: string,
    key: ProviderKey,
    signal: AbortSignal | undefined,
  ): Promise<AnyStatusAnswer> {
    const url = `${CARDANO_FACTS.endpoint}${path}`;
    return this.#pacer.run(async () => {
      const init = requestInit(key);
      const first = await this.#request(url, init, signal);
      const wait = first.status === STATUS.rateLimited ? rateLimitWait(first) : null;
      if (wait === null) return first;
      this.#announce(CARDANO_TEXTS.rateLimitWait(wait));
      return this.#request(url, init, signal);
    }, signal);
  }

  /**
   * One request, sent once the wait after the last 429 is over; a 429 starts a new wait, of what
   * it asks for and at most CARDANO_FACTS.rateLimitWaitMaximum, so that the reads after one that a
   * longer wait ended do not each meet a 429 at once.
   */
  async #request(
    url: string,
    init: RequestInit,
    signal: AbortSignal | undefined,
  ): Promise<AnyStatusAnswer> {
    await waitFor(this.#restEnd - performance.now(), signal);
    const answer = await send(url, init, signal);
    if (answer.status === STATUS.rateLimited) {
      const wait = Math.min(askedWait(answer), CARDANO_FACTS.rateLimitWaitMaximum);
      this.#restEnd = performance.now() + wait * 1_000;
    }
    return answer;
  }
}
