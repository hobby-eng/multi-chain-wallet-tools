// The summary of the loaded lookups of a coin besides Dash: the stat cards, the current balance with
// each account and each address counted once, and the lines that say what was read and how fully.
import { groupedCount } from "@ckd/export/amount-text.js";
import type { RecoveryHistory } from "@ckd/public-data-providers/types.js";
import type { AddressResult, ExternalActivityAdapter } from "./external-activity.js";
import { formatAtomic, formatCount, stat } from "./external-result-cards.js";

/**
 * The proof line of `loaded` lookups: the heights the account reads named; without any, confirmed
 * history where it was read, counted where it was for some of them only, and none claimed where
 * every read failed; else the provider's current state, which claims no history.
 */
export function lookupProof(
  adapter: Pick<ExternalActivityAdapter, "readsHistory">,
  loaded: readonly Pick<AddressResult, "blockHeight" | "history">[],
): string {
  const heights = [
    ...new Set(
      loaded.flatMap(({ blockHeight }) => (blockHeight === null ? [] : [blockHeight.toString()])),
    ),
  ];
  if (heights.length > 0) return `Account query heights ${heights.join(", ")}`;
  if (!adapter.readsHistory) return "Current provider state; the provider reports no height";
  const read = loaded.filter(({ history }) => ["complete", "partial"].includes(history.status));
  if (read.length === 0) return "No confirmed history was read";
  return read.length === loaded.length
    ? "Confirmed history"
    : `Confirmed history of ${groupedCount(read.length)} of ${groupedCount(loaded.length)} lookups`;
}

/** The account a stablecoin's result names: the canonical one its network read, whatever was typed. */
const tokenAccount = (networkName: string, address: string): string => `${networkName} ${address}`;

/** What the summary makes of the balances of its lookups (loadedBalance). */
export interface LoadedBalance {
  readonly balance: bigint | null;
  /** How many distinct accounts more than one lookup reached. */
  readonly repeated: number;
  /** The accounts whose reads disagree, by name. */
  readonly conflicting: readonly string[];
}

/**
 * The current balance of `loaded` lookups: their sum, except that an account two lookups reached
 * (a Hedera account by its number and by its key, say, or a stablecoin's account on one network by
 * two of its address forms) counts once, and a lookup whose balance is unknown is left out
 * (unreadBalances names it); null when no lookup read one, since no number was measured then. Two
 * reads of one account that differ, in its balance or in whether it was deleted, leave no balance
 * either: nothing in them says which is the later (AUD-048-FUN015).
 */
export function loadedBalance(
  loaded: readonly Pick<
    AddressResult,
    "balanceAtomic" | "accounts" | "deletedAccounts" | "token" | "address"
  >[],
): LoadedBalance {
  // Each account's balance, or null for a deleted one.
  const accounts = new Map<string, bigint | null>();
  const repeats = new Set<string>();
  const conflicts = new Set<string>();
  const count = (id: string, held: bigint | null): void => {
    const earlier = accounts.get(id);
    if (earlier === undefined) accounts.set(id, held);
    else (earlier === held ? repeats : conflicts).add(id);
  };
  let balance = 0n;
  let read = false;
  for (const result of loaded) {
    if (result.balanceAtomic !== null) read = true;
    for (const id of result.deletedAccounts ?? []) count(id, null);
    if (result.accounts !== undefined) {
      for (const { id, balance: held } of result.accounts) count(id, held);
    } else if (result.token !== undefined && result.balanceAtomic !== null) {
      count(tokenAccount(result.token.networkName, result.address), result.balanceAtomic);
    } else {
      balance += result.balanceAtomic ?? 0n;
    }
  }
  for (const held of accounts.values()) balance += held ?? 0n;
  return {
    balance: read && conflicts.size === 0 ? balance : null,
    repeated: repeats.size,
    conflicting: [...conflicts],
  };
}

/** What the summary calls a lookup: a stablecoin's network, or the address. */
const lookupName = ({ token, address }: Pick<AddressResult, "token" | "address">): string =>
  token?.networkName ?? address;

/** The lookups of `loaded` whose balance is unknown, by name: the summary leaves them out. */
export function unreadBalances(
  loaded: readonly Pick<AddressResult, "balanceAtomic" | "token" | "address">[],
): string[] {
  return loaded.filter(({ balanceAtomic }) => balanceAtomic === null).map(lookupName);
}

/**
 * The accounts whose transactions a lookup's history holds: those the history names itself, which
 * the balance read moments earlier need not have found (AUD-048-FUN005), else those of the balance;
 * null where neither names any.
 */
function historyAccounts({ history, ...result }: AddressResult): readonly string[] | null {
  const ids = history.accountIds ?? result.accounts?.map(({ id }) => id) ?? [];
  if (ids.length > 0) return [...ids].sort();
  if (result.token !== undefined) return [tokenAccount(result.token.networkName, result.address)];
  return null;
}

/**
 * The lookups of `loaded` whose histories the summary adds: one of each group that read the same
 * accounts, since their histories are the same transfers; or null when two lookups share only some
 * of their accounts, which no sum of their histories counts once. A lookup whose totals are unknown
 * always stays, whatever it is grouped with, so that the sum is unknown in any order.
 */
export function distinctHistories(loaded: readonly AddressResult[]): AddressResult[] | null {
  const byAccounts = new Map<string, AddressResult>();
  const owner = new Map<string, string>();
  const distinct: AddressResult[] = [];
  for (const result of loaded) {
    const keys = historyAccounts(result);
    if (keys === null || !lifetimeTotalsKnown(result.history)) {
      distinct.push(result);
      continue;
    }
    const group = keys.join("\u0001");
    if (byAccounts.has(group)) continue;
    for (const key of keys) {
      if (owner.has(key)) return null;
      owner.set(key, group);
    }
    byAccounts.set(group, result);
    distinct.push(result);
  }
  return distinct;
}

/** The sum of `read` over `loaded` histories, or null when one of them is unknown. */
function knownTotal<Value extends string | number>(
  loaded: readonly AddressResult[] | null,
  read: (history: RecoveryHistory) => Value | null,
): bigint | null {
  if (loaded === null) return null;
  let total = 0n;
  for (const { history } of loaded) {
    const value = read(history);
    if (value === null) return null;
    total += BigInt(value);
  }
  return total;
}

/**
 * `loaded` with `includedIn` only where that lookup can count the result: a stake address whose
 * lookup failed counts nothing, so an address naming it stands on its own, on the page and in the
 * exports (AUD-048-FUN004).
 */
export function countedWhereRead(loaded: readonly AddressResult[]): AddressResult[] {
  const unread = new Set(
    loaded.filter(({ balanceAtomic }) => balanceAtomic === null).map(({ address }) => address),
  );
  return loaded.map((result) => {
    const { includedIn, ...own } = result;
    return includedIn !== undefined && unread.has(includedIn) ? own : result;
  });
}

/**
 * The lookups of `loaded` that the summary sums: all but those that another loaded lookup already
 * counts (includedIn), such as a Cardano address beside its stake address.
 */
export function countedOnce(loaded: readonly AddressResult[]): AddressResult[] {
  const values = new Set(loaded.map(({ address }) => address));
  return loaded.filter(({ includedIn }) => includedIn === undefined || !values.has(includedIn));
}

/** The summary cards of `loaded` lookups of `metadata`'s coin, `counted` of them summed. */
export function summaryStats(
  document: Document,
  metadata: ExternalActivityAdapter,
  loaded: readonly AddressResult[],
  counted: readonly AddressResult[],
  balance: bigint | null,
): HTMLElement[] {
  const { asset, decimals } = metadata;
  // An account two lookups reached adds its history once, as its balance (distinctHistories).
  const histories = distinctHistories(counted);
  const transactions = knownTotal(histories, (history) => history.transactionCount);
  // A sum that leaves out a lookup of unknown balance is no current balance; the help says which.
  // With none read there is no sum: the card says the current balance is unavailable.
  const label =
    balance === null || unreadBalances(counted).length === 0
      ? "Current balance"
      : "Partial balance";
  return [
    stat(document, label, formatAtomic(balance, asset, decimals), "◎", true),
    stat(
      document,
      "Total received",
      formatAtomic(
        knownTotal(histories, (history) => history.totalReceivedAtomic),
        asset,
        decimals,
      ),
      "↓",
    ),
    stat(
      document,
      "Total sent",
      formatAtomic(
        knownTotal(histories, (history) => history.totalSentAtomic),
        asset,
        decimals,
      ),
      "↑",
    ),
    stat(document, "Transactions", formatCount(transactions), "≡"),
    stat(document, "Addresses", groupedCount(loaded.length), "◇"),
  ];
}

/** `value` atomic units at `from` decimal places, written at `to` (at least `from`). */
function atPlaces(value: bigint, from: number, to: number): bigint {
  return value * 10n ** BigInt(to - from);
}

/**
 * `loaded` lookups of `metadata`'s coin written at the most decimal places any of them has, with
 * `metadata` at those places, so that a summary adds amounts of one unit: a stablecoin's networks
 * write it with different places (Stellar's 7, the places an XRP Ledger amount needs).
 */
export function atCommonScale<Adapter extends Pick<ExternalActivityAdapter, "decimals">>(
  metadata: Adapter,
  loaded: readonly AddressResult[],
): { metadata: Adapter; loaded: AddressResult[] } {
  const decimals = loaded.reduce(
    (most, { decimals: own }) => Math.max(most, own ?? metadata.decimals),
    metadata.decimals,
  );
  const scaled = loaded.map((result) => {
    const from = result.decimals ?? metadata.decimals;
    if (from === decimals) return result;
    const at = (value: string | null): string | null =>
      value === null ? null : atPlaces(BigInt(value), from, decimals).toString();
    return {
      ...result,
      decimals,
      balanceAtomic:
        result.balanceAtomic === null ? null : atPlaces(result.balanceAtomic, from, decimals),
      ...(result.accounts === undefined
        ? {}
        : {
            accounts: result.accounts.map(({ id, balance }) => ({
              id,
              balance: atPlaces(balance, from, decimals),
            })),
          }),
      history: {
        ...result.history,
        decimals,
        totalReceivedAtomic: at(result.history.totalReceivedAtomic),
        totalSentAtomic: at(result.history.totalSentAtomic),
        totalFeesAtomic: at(result.history.totalFeesAtomic),
      },
    };
  });
  return { metadata: { ...metadata, decimals }, loaded: scaled };
}

/** What `loaded` lookups are, counted: public addresses, or a stablecoin's network results. */
export function loadedNoun(loaded: readonly AddressResult[]): string {
  const tokens = loaded.some(({ token }) => token !== undefined);
  const noun = tokens ? "network result" : "public address";
  return `${groupedCount(loaded.length)} ${noun}${loaded.length === 1 ? "" : tokens ? "s" : "es"}`;
}

/**
 * The notes of `loaded` lookups, how many accounts more than one of them reached and which of those
 * were read in different states, and how many lookups another one counts (`included`).
 */
export function resultHelpText(
  loaded: readonly AddressResult[],
  { repeated, conflicting }: Pick<LoadedBalance, "repeated" | "conflicting">,
  included: number,
): string {
  const unread = unreadBalances(loaded);
  return [
    ...(unread.length === 0
      ? []
      : unread.length === loaded.length
        ? [`No balance could be read for ${unread.join(", ")}, so the summary shows none.`]
        : [
            `The balance leaves out ${unread.join(", ")}, whose balance could not be read, so it is not a complete total.`,
          ]),
    ...(conflicting.length === 0
      ? []
      : [
          `The provider gave different states of ${conflicting.join(", ")} to the lookups that reached ${conflicting.length === 1 ? "it" : "them"}, so the summary shows no balance. Look ${conflicting.length === 1 ? "it" : "them"} up again.`,
        ]),
    ...new Set(loaded.map(({ history }) => history.note)),
    ...(repeated === 0
      ? []
      : [
          `${groupedCount(repeated)} account${repeated === 1 ? " was" : "s were"} reached by more than one lookup and ${repeated === 1 ? "counts" : "count"} once in the current balance.`,
        ]),
    ...(included === 0
      ? []
      : [
          `${groupedCount(included)} address${included === 1 ? " is" : "es are"} also counted in a stake address of this batch, so the summary counts ${included === 1 ? "it" : "them"} there only.`,
        ]),
  ].join(" ");
}

/** Each status of a history that was not read whole, with what it means. */
const NOT_WHOLE: readonly (readonly [RecoveryHistory["status"], string])[] = [
  ["partial", "Partial, each note says why"],
  ["unsupported", "Balance only, no history read"],
  ["unavailable", "Provider failed"],
];

/** `lookups` by name where they are a stablecoin's networks, else counted. */
function whichLookups(lookups: readonly AddressResult[]): string {
  if (lookups.every(({ token }) => token !== undefined)) return lookups.map(lookupName).join(", ");
  return `${groupedCount(lookups.length)} address${lookups.length === 1 ? "" : "es"}`;
}

/** How complete the histories of `loaded` lookups are. */
export function completenessText(
  metadata: Pick<ExternalActivityAdapter, "completeHistoryText">,
  loaded: readonly AddressResult[],
): string {
  if (loaded.every(({ history }) => history.status === "complete"))
    return metadata.completeHistoryText ?? "Complete provider history was read for every address.";
  if (loaded.every(({ history }) => history.status === "unsupported"))
    return "Address history is not read for this network; received and sent totals and dates are unknown, not zero.";
  const parts = NOT_WHOLE.flatMap(([status, what]) => {
    const of = loaded.filter(({ history }) => history.status === status);
    return of.length === 0 ? [] : [`${what}: ${whichLookups(of)}.`];
  });
  // A history cut short at its page limit may still give its lifetime totals from the address's
  // own summary (Bitcoin's); only its dates are then unknown.
  const unknown = loaded.every(({ history }) => lifetimeTotalsKnown(history))
    ? "Lifetime totals are known; the dates of a history not read in full are unknown, not inferred."
    : "Lifetime totals and dates are unknown, not inferred.";
  return `Not every history was read in full. ${parts.join(" ")} ${unknown}`;
}

/** Whether `history` gives its lifetime totals: received, sent and its count of transactions. */
function lifetimeTotalsKnown(history: RecoveryHistory): boolean {
  return (
    history.totalReceivedAtomic !== null &&
    history.totalSentAtomic !== null &&
    history.transactionCount !== null
  );
}
