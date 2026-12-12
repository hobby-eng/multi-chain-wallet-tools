// The Cardano reads of the connected tools from Blockfrost's mainnet API, with the person's own
// project ID. Every request is a GET of the fixed endpoint, a fixed path whose segments are
// canonical bech32 texts checked here, and a query of whole numbers only; the key travels in the
// project_id header and nowhere else. Requests go one at a time at the provider's pace. An HTTP
// 429 is asked again once after a rest; 402 (the project's requests for the day used up) and 418
// (the address banned) never are: after a 402 the reader sends nothing more with that project ID,
// and after a 418 nothing at all, since requests after them earn that ban. Every other status
// fails with a message built from the status alone, and a 404 means "never seen" only for an
// account or an address, and only as Blockfrost's documented 404 answer.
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
import { addressTransaction, assertWholeHistory } from "./blockfrost-history.js";
import { CARDANO_ERRORS, CARDANO_FACTS, type CardanoProviderError } from "./cardano-facts.js";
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

/** The HTTP statuses that the reads tell apart (OpenAPI "Errors"). */
const STATUS = Object.freeze({
  dailyLimit: 402,
  forbidden: 403,
  notFound: 404,
  banned: 418,
  rateLimited: 429,
});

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
 * PROVIDER_REQUEST_POLICY over it, whose refusal of every redirect keeps the key at Blockfrost:
 * Fetch keeps every header but Authorization across a redirect to another host. The policy also
 * sends no cookie or referrer and keeps no cache entry.
 */
function requestInit(key: ProviderKey): RequestInit {
  return { headers: { project_id: key.reveal() } };
}

/** The query of page `page` of a list, in pages of the largest size Blockfrost allows. */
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
    case STATUS.dailyLimit:
      return CARDANO_ERRORS.dailyLimit();
    case STATUS.forbidden:
      return CARDANO_ERRORS.keyRefused();
    case STATUS.banned:
      return CARDANO_ERRORS.banned();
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
 * The body of an answer about an account or an address, or null where Blockfrost's documented 404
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
 * Cardano mainnet read from Blockfrost. Each read takes the person's provider key for its requests
 * only and keeps nothing of it. Every refusal and every failure is a coded CardanoProviderError,
 * never an empty answer, and a read whose signal aborts rejects as cancelled.
 *
 * A reader keeps one pace for all of its reads, whichever caller sent them, so a page or a worker
 * keeps one reader. It keeps Blockfrost's stops the same way, until the page is loaded again: after
 * a 402 it sends nothing more with that project ID, whose later reads fail at once with the 402's
 * error, while another project ID is still asked, since Blockfrost counts each project's requests
 * on its own; after a 418, which bans the IP address, it sends nothing more at all. After a read
 * that ended rate-limited, or was cancelled during its rest after a 429, the next request waits out
 * that rest.
 */
export class BlockfrostReader {
  readonly #pacer = new Pacer(CARDANO_FACTS.pace);
  /** Whether Blockfrost answered 418, after which the reader sends nothing more. */
  #banned = false;
  /**
   * The projects that answered 402, by their digest (ProviderKey.projectDigest), never by the ID:
   * the reader sends nothing more with them (0.1.5 Scanner review L-3).
   */
  readonly #spentProjects = new Set<string>();
  /** When the rest after the last 429 ends, on performance.now()'s clock. */
  #restEnd = Number.NEGATIVE_INFINITY;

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
   * are read first, as #movingList says; the addresses after them, in one pass: Blockfrost orders
   * them by the first output that named each, so the list grows only at its end and no address
   * moves onto a page already read. Every address that held one of the outputs is therefore in a
   * complete address list, and an output at an address it lacks fails the read.
   */
  async stakeAccountDetail(
    stakeAddress: string,
    key: ProviderKey,
    signal?: AbortSignal,
  ): Promise<CardanoStakeAccountDetail> {
    const account = canonicalStakeAddress(stakeAddress);
    const utxos = await this.#movingList(utxoList(account), key, signal);
    const addresses = await this.#onePassList(addressList(account), key, signal);
    if (addresses.complete) {
      const listed = new Set(addresses.entries);
      if (!utxos.entries.every(({ address }) => listed.has(address)))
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
   * transaction, a page that ends before the address's transaction count, or entries out of
   * descending order fail the read, as does a transaction whose content names another height.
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
    if (!summary.seen || total === 0) return { transactions: [], total: 0, firstTime: null };
    const entries = await this.#newestTransactions(
      address,
      Math.min(limit, total),
      total,
      key,
      signal,
    );
    const transactions = [];
    for (const { hash, height } of entries) {
      const content = transactionOf(await this.#get(`/txs/${hash}`, key, signal), hash);
      if (content.height !== height)
        throw CARDANO_ERRORS.response("a transaction at another height");
      const io = transactionUtxosOf(await this.#get(`/txs/${hash}/utxos`, key, signal), hash);
      transactions.push(addressTransaction(address, hash, content, io));
    }
    if (transactions.length === total) assertWholeHistory(summary, transactions);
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

  /** The newest `wanted` of the `total` transactions of `address`, checked as addressHistory says. */
  async #newestTransactions(
    address: string,
    wanted: number,
    total: number,
    key: ProviderKey,
    signal: AbortSignal | undefined,
  ): Promise<TransactionEntry[]> {
    const entries: TransactionEntry[] = [];
    const hashes = new Set<string>();
    for (let page = 1; entries.length < wanted; page += 1) {
      const found = transactionPage(
        await this.#get(
          `/addresses/${address}/transactions${pageQuery(page)}&order=desc`,
          key,
          signal,
        ),
      );
      for (const entry of found) {
        const last = entries.at(-1);
        if (hashes.has(entry.hash)) throw repeatedEntry();
        if (
          last !== undefined &&
          (entry.height > last.height ||
            (entry.height === last.height && entry.index >= last.index))
        )
          throw CARDANO_ERRORS.response("a transaction list out of order");
        hashes.add(entry.hash);
        entries.push(entry);
      }
      if (found.length < CARDANO_FACTS.pageSize && entries.length < Math.min(total, wanted))
        throw CARDANO_ERRORS.response("a transaction list shorter than the address's count");
      if (found.length < CARDANO_FACTS.pageSize) break;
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

  /** The state of the canonical `stakeAddress`; Blockfrost's 404 says the chain never saw it. */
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
   * One pass over the pages of `list`, up to CARDANO_FACTS.maxPages: a page shorter than a full one
   * is the list's end, and a list whose last page read is full may hold more and is incomplete.
   *
   * Blockfrost pages by offset over the list as it stands when each page is asked, so a list that
   * changes between two pages shifts under the pass. An entry pushed onto a later page (one that
   * moved later in the list, or an entry before it that a rollback brought back) comes again
   * there: the pass stops at the first entry that comes twice and says so, and its caller decides.
   * A list that only grows at its end fails on it (#onePassList); a list whose entries can move
   * asks the latest block (#movingList). An entry pulled onto a page already read, as when an entry
   * before it leaves the list, is skipped without a sign that the pass could see: #movingList
   * brackets such a list with the latest block.
   */
  async #pass<T>(
    { path, parse, identity }: PagedList<T>,
    key: ProviderKey,
    signal: AbortSignal | undefined,
  ): Promise<PagesRead<T>> {
    const entries: T[] = [];
    const identities = new Set<string>();
    for (let page = 1; page <= CARDANO_FACTS.maxPages; page += 1) {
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
    return { entries, complete: false, pages: CARDANO_FACTS.maxPages, repeated: false };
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
   * output is spent and moves later when its first one is. A pass of more than one page is
   * bracketed by the latest block, read before its first page and after its last.
   * A pass of one page, unless an entry came twice in it, is one answer and needs no second block,
   * and a pass that reached CARDANO_FACTS.maxPages is incomplete whatever the chain did.
   *
   * When a block came between the two reads, entries may have left the list, come into it or moved
   * later in it under the pass, an entry that came twice among them, and the list is read once
   * more; when a block came during that read too, its entries come back incomplete
   * (CARDANO_FACTS.listReads). When the block is the same, the chain held still: an entry that
   * came twice is the answer's own, and the read fails.
   */
  async #movingList<T>(
    list: PagedList<T>,
    key: ProviderKey,
    signal: AbortSignal | undefined,
  ): Promise<MovingListRead<T>> {
    let before = await this.#latestBlock(key, signal);
    for (let read = 1; ; read += 1) {
      const { entries, complete, pages, repeated } = await this.#pass(list, key, signal);
      const { height } = before;
      if (!repeated && (pages === 1 || !complete)) return { entries, complete, height };
      const after = await this.#latestBlock(key, signal);
      if (sameBlock(before, after)) {
        if (repeated) throw repeatedEntry();
        return { entries, complete, height };
      }
      if (read === CARDANO_FACTS.listReads) return { entries, complete: false, height };
      before = after;
    }
  }

  /**
   * One read of `path` in its turn under the pace, asked again once when Blockfrost rate-limited
   * it; the retry keeps the turn, so no other request comes between them. Once the reader has
   * stopped for the key's project or for every project, it fails at once and sends nothing.
   */
  async #exchange(
    path: string,
    key: ProviderKey,
    signal: AbortSignal | undefined,
  ): Promise<AnyStatusAnswer> {
    const project = key.projectDigest();
    this.#refuseWhenStopped(project);
    const url = `${CARDANO_FACTS.endpoint}${path}`;
    return this.#pacer.run(async () => {
      const init = requestInit(key);
      const first = await this.#request(url, init, project, signal);
      return first.status === STATUS.rateLimited
        ? this.#request(url, init, project, signal)
        : first;
    }, signal);
  }

  /**
   * One request of the project whose digest is `project`, sent once the rest after the last 429 is
   * over; a 402 stops the reader for that project, a 418 for every project, and a 429 starts a new
   * rest.
   */
  async #request(
    url: string,
    init: RequestInit,
    project: string,
    signal: AbortSignal | undefined,
  ): Promise<AnyStatusAnswer> {
    // A read that waited for its turn behind the one that stopped it sends nothing either.
    this.#refuseWhenStopped(project);
    await waitFor(this.#restEnd - performance.now(), signal);
    const answer = await send(url, init, signal);
    if (answer.status === STATUS.dailyLimit) this.#spentProjects.add(project);
    if (answer.status === STATUS.banned) this.#banned = true;
    if (answer.status === STATUS.rateLimited)
      this.#restEnd = performance.now() + CARDANO_FACTS.rateLimitRest;
    return answer;
  }

  /** Fails with the 418's error once the reader is banned, or the 402's once `project` is spent. */
  #refuseWhenStopped(project: string): void {
    if (this.#banned) throw statusError(STATUS.banned);
    if (this.#spentProjects.has(project)) throw statusError(STATUS.dailyLimit);
  }
}
