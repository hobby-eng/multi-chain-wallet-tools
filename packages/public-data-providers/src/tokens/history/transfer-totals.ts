// The totals of a token history: each transfer that moved the token to or from the address, in the
// token's units, summed exactly, with its date. A history read to its end is complete; one that
// reached its page limit, or that its provider keeps only in part, is partial, and its sums and
// dates are withheld rather than shown for less than the whole history (CORE-22).
import {
  emptyRecoveryHistory,
  RECOVERY_HISTORY_DATE_FIELDS,
} from "@ckd/network-boundary/recovery-history.js";
import { AtomicAmount } from "@ckd/core/atomic-amount.js";
import type { RecoveryHistory } from "../../types.js";
import { tokenAmountUnit, type TokenNetworkFacts } from "../token-facts.js";
import type { TokenRead } from "../token-service.js";

/** The most pages one token history reads before it calls itself partial. */
export const TOKEN_HISTORY_MAX_PAGES = 20;

/** One movement of the token at the address, in its units at the history's decimals. */
export interface TokenTransfer {
  /**
   * The transaction it belongs to, as its network writes it: one transaction counts once, also when
   * it moves the token at several accounts of the history.
   */
  readonly transaction: string;
  /**
   * The movement's own identity within the history: its transaction with the event's place in it
   * where the provider gives one. One identity read twice is one movement on two overlapping pages,
   * and the history fails rather than count it twice (AUD-036-FUN003).
   */
  readonly event: string;
  /** Its block time, ISO 8601 in UTC. */
  readonly time: string;
  readonly received: bigint;
  readonly sent: bigint;
}

/** What a history says about itself besides its amounts. */
export interface TokenHistoryText {
  /** Who served it, with the attribution its provider asks for. */
  readonly source: string;
  readonly scope: string;
  readonly note: string;
}

/** The date of `seconds` since the Unix epoch, ISO 8601 in UTC; refused when out of range. */
export function isoSeconds(read: TokenRead, seconds: number): string {
  const date = new Date(seconds * 1000);
  if (!Number.isSafeInteger(seconds) || seconds < 0 || Number.isNaN(date.getTime()))
    throw read.checks.fail("an invalid transfer time");
  return date.toISOString();
}

/**
 * The event identities of one page of a provider that gives no event index (Routescan, TronGrid):
 * the transfer's own fields and its place among the equal transfers of that page. Equal transfers
 * of one transaction on one page are distinct movements, such as two zero-value transferFrom calls
 * that anyone can make to a victim's address, so they never fail a history; the same transfer on a
 * later page is an overlap and does. Equal transfers of one transaction that a page boundary
 * splits fail the history too: without an event index they cannot be told from an overlap.
 */
export class PageEvents {
  readonly #counts = new Map<string, number>();

  /** The identity of the next transfer whose fields read `fields`. */
  next(fields: string): string {
    const place = this.#counts.get(fields) ?? 0;
    this.#counts.set(fields, place + 1);
    return `${fields}#${place}`;
  }
}

/** The transfers of one address's history, summed as they arrive. */
export class TransferTotals {
  readonly #facts: TokenNetworkFacts;
  readonly #fail: (reason: string) => Error;
  readonly #transactions = new Set<string>();
  readonly #events = new Set<string>();
  #received = 0n;
  #sent = 0n;
  #first: string | null = null;
  #last: string | null = null;
  #firstReceived: string | null = null;
  #lastReceived: string | null = null;
  #firstSent: string | null = null;
  #lastSent: string | null = null;

  /** `fail` makes the error of a history that reads one movement twice. */
  constructor(facts: TokenNetworkFacts, fail: (reason: string) => Error) {
    this.#facts = facts;
    this.#fail = fail;
  }

  /** How many transfers were added, several of one transaction each on its own. */
  get count(): number {
    return this.#events.size;
  }

  /** Adds `transfer`; a transfer whose event was added already fails the history. */
  add(transfer: TokenTransfer): void {
    const { time } = transfer;
    if (this.#events.has(transfer.event)) throw this.#fail("a transfer read twice");
    this.#events.add(transfer.event);
    this.#transactions.add(transfer.transaction);
    this.#received += transfer.received;
    this.#sent += transfer.sent;
    if (this.#first === null || time < this.#first) this.#first = time;
    if (this.#last === null || time > this.#last) this.#last = time;
    if (transfer.received > 0n) {
      if (this.#firstReceived === null || time < this.#firstReceived) this.#firstReceived = time;
      if (this.#lastReceived === null || time > this.#lastReceived) this.#lastReceived = time;
    }
    if (transfer.sent > 0n) {
      if (this.#firstSent === null || time < this.#firstSent) this.#firstSent = time;
      if (this.#lastSent === null || time > this.#lastSent) this.#lastSent = time;
    }
  }

  /**
   * The history of `source` at the token's decimal places, with the scope and note every token
   * history opens with (`extra` added to the note): as history() writes it.
   */
  result(source: string, complete: boolean, partialNote: string, extra = ""): RecoveryHistory {
    return this.history(
      {
        source,
        scope: transferScope(this.#facts),
        note: extra === "" ? TRANSFER_NOTE : `${TRANSFER_NOTE} ${extra}`,
      },
      this.#facts.decimals ?? 0,
      complete,
      partialNote,
    );
  }

  /**
   * The history at `decimals` places: complete with its sums, count and dates, or partial without
   * them, `partialNote` saying why.
   */
  history(
    text: TokenHistoryText,
    decimals: number,
    complete: boolean,
    partialNote: string,
  ): RecoveryHistory {
    const unit = tokenAmountUnit(this.#facts, decimals);
    const history = emptyRecoveryHistory(unit.asset, unit.atomicUnit, unit.decimals);
    history.source = text.source;
    history.scope = text.scope;
    history.note = text.note;
    if (!complete) {
      history.status = "partial";
      for (const key of RECOVERY_HISTORY_DATE_FIELDS) history[key] = null;
      history.note += ` ${partialNote} Lifetime sums and dates are withheld.`;
      return history;
    }
    history.status = "complete";
    history.totalReceivedAtomic = this.#received.toString();
    history.totalSentAtomic = this.#sent.toString();
    history.transactionCount = this.#transactions.size;
    history.firstSeen = this.#first;
    history.lastSeen = this.#last;
    history.firstReceived = this.#firstReceived;
    history.lastReceived = this.#lastReceived;
    history.firstSpent = this.#firstSent;
    history.lastSpent = this.#lastSent;
    return history;
  }
}

/** What every history read starts from: its row, checks, history provider and empty totals. */
export function startHistory(read: TokenRead) {
  const { facts, checks } = read;
  const history = facts.history;
  if (history === undefined) throw checks.fail("no history endpoint");
  return {
    facts,
    checks,
    history,
    totals: new TransferTotals(facts, (reason) => checks.fail(reason)),
  };
}

/** The entries of one history page's list `value`, each a plain object, at most `size`. */
export function pageEntries(
  read: TokenRead,
  value: unknown,
  size: number,
): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length > size)
    throw read.checks.fail("an error instead of a history page");
  return (value as unknown[]).map((entry) => read.checks.record(entry, "a malformed transfer"));
}

/**
 * `history` as partial where it was read whole but its provider leaves out movements of the token
 * (`reason`): its sums, count and dates withheld, as every partial history's are.
 */
export function withheld(history: RecoveryHistory, reason: string | undefined): RecoveryHistory {
  if (reason === undefined) return history;
  if (history.status !== "complete") return { ...history, note: `${history.note} ${reason}` };
  const amount = (value: string | null): string =>
    `${AtomicAmount.format(BigInt(value ?? "0"), history.decimals)} ${history.asset}`;
  // What the read proves is told, never shown as lifetime totals.
  const read =
    history.transactionCount === 0
      ? "No transfer of the token was read."
      : `Read: ${history.transactionCount} transactions from ${history.firstSeen ?? "?"} to ${history.lastSeen ?? "?"}, received ${amount(history.totalReceivedAtomic)}, sent ${amount(history.totalSentAtomic)}.`;
  const partial: RecoveryHistory = {
    ...history,
    status: "partial",
    note: `${history.note} ${reason} ${read} Lifetime sums and dates are withheld.`,
    totalReceivedAtomic: null,
    totalSentAtomic: null,
    transactionCount: null,
  };
  for (const key of RECOVERY_HISTORY_DATE_FIELDS) partial[key] = null;
  return partial;
}

/** The note of a history that reached its page limit after reading `count` transfers. */
export function pageLimitNote(count: number, pages = TOKEN_HISTORY_MAX_PAGES): string {
  return `The provider's pages ran past the limit of ${pages} pages after ${count} transfers.`;
}

/** The scope of every token history: the token's own transfers at the address. */
export function transferScope(facts: TokenNetworkFacts): string {
  return `Confirmed ${facts.symbol} transfers of the ${facts.idLabel} ${facts.id} on ${facts.name}`;
}

/** The sentence every token history's note opens with. */
export const TRANSFER_NOTE =
  "Dates are block times in UTC. Only transfers of this token's identifier count, never another token of the same symbol. Self-transfers appear in both totals. Fees are paid in the network's own coin and are not part of this history.";
