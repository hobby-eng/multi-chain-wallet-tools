// The summary of the loaded lookups of a coin besides Dash: the stat cards, the current balance with
// each account and each address counted once, and the lines that say what was read and how fully.
import { groupedCount } from "@ckd/export/amount-text.js";
import type { RecoveryHistory } from "@ckd/public-data-providers/types.js";
import type { AddressResult, ExternalActivityAdapter } from "./external-activity.js";
import { formatAtomic, formatCount, stat } from "./external-result-cards.js";

/**
 * The proof line of `loaded` lookups: the heights the account reads named; without any, confirmed
 * history where it was read, else the provider's current state, which claims no history.
 */
export function lookupProof(
  adapter: Pick<ExternalActivityAdapter, "readsHistory">,
  loaded: readonly Pick<AddressResult, "blockHeight">[],
): string {
  const heights = [
    ...new Set(
      loaded.flatMap(({ blockHeight }) => (blockHeight === null ? [] : [blockHeight.toString()])),
    ),
  ];
  if (heights.length > 0) return `Account query heights ${heights.join(", ")}`;
  return adapter.readsHistory
    ? "Confirmed history"
    : "Current provider state; the provider reports no height";
}

/**
 * The current balance of `loaded` lookups: their sum, except that an account two lookups reached
 * (a Hedera account by its number and by its key, say) counts once, with its latest balance read.
 * How many distinct accounts more than one loaded lookup reached comes with it.
 */
export function loadedBalance(
  loaded: readonly Pick<AddressResult, "balanceAtomic" | "accounts">[],
): {
  balance: bigint;
  repeated: number;
} {
  const accounts = new Map<string, bigint>();
  const repeats = new Set<string>();
  let balance = 0n;
  for (const result of loaded) {
    if (result.accounts === undefined) {
      balance += result.balanceAtomic;
      continue;
    }
    for (const { id, balance: held } of result.accounts) {
      if (accounts.has(id)) repeats.add(id);
      accounts.set(id, held);
    }
  }
  for (const held of accounts.values()) balance += held;
  return { balance, repeated: repeats.size };
}

/** The sum of `read` over `loaded` histories, or null when one of them is unknown. */
function knownTotal<Value extends string | number>(
  loaded: readonly AddressResult[],
  read: (history: RecoveryHistory) => Value | null,
): bigint | null {
  let total = 0n;
  for (const { history } of loaded) {
    const value = read(history);
    if (value === null) return null;
    total += BigInt(value);
  }
  return total;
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
  balance: bigint,
): HTMLElement[] {
  const { asset, decimals } = metadata;
  const transactions = knownTotal(counted, (history) => history.transactionCount);
  return [
    stat(document, "Current balance", formatAtomic(balance, asset, decimals), "◎", true),
    stat(
      document,
      "Total received",
      formatAtomic(
        knownTotal(counted, (history) => history.totalReceivedAtomic),
        asset,
        decimals,
      ),
      "↓",
    ),
    stat(
      document,
      "Total sent",
      formatAtomic(
        knownTotal(counted, (history) => history.totalSentAtomic),
        asset,
        decimals,
      ),
      "↑",
    ),
    stat(document, "Transactions", formatCount(transactions), "≡"),
    stat(document, "Addresses", groupedCount(loaded.length), "◇"),
  ];
}

/** The notes of `loaded` lookups, and how many accounts more than one of them reached. */
export function resultHelpText(
  loaded: readonly AddressResult[],
  repeated: number,
  included: number,
): string {
  return [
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

/** How complete the histories of `loaded` lookups are. */
export function completenessText(
  metadata: Pick<ExternalActivityAdapter, "completeHistoryText">,
  loaded: readonly AddressResult[],
): string {
  if (loaded.every(({ history }) => history.status === "complete"))
    return metadata.completeHistoryText ?? "Complete provider history was read for every address.";
  if (loaded.every(({ history }) => history.status === "unsupported"))
    return "Address history is not read for this network; received and sent totals and dates are unknown, not zero.";
  return "At least one provider history reached its bounded pagination limit; unavailable lifetime dates or sums are not inferred.";
}
