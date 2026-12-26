// The cards of the Viewer's coins besides Dash: a loaded address's card with its rows, and the
// summary's stat cards, with their amounts and dates as text. Every value is set as text, never as
// HTML, since a provider's answer (a native asset's name among them) is another party's text.
import { groupedAmount, groupedCount } from "@ckd/export/amount-text.js";
import type {
  AddressResult,
  ExternalActivityAdapter,
  PublicTransactionRecord,
} from "./external-activity.js";

/** An amount of `asset` in its atomic units, grouped the same in every locale, or "Unavailable". */
export function formatAtomic(
  value: bigint | string | null,
  asset: string,
  decimals: number,
): string {
  if (value === null) return "Unavailable";
  const atomic = typeof value === "bigint" ? value : BigInt(value);
  return `${groupedAmount(atomic, decimals, { negativeSign: "−" })} ${asset}`;
}

/** A count or a height, grouped like the amounts beside it in every locale, or "Unavailable". */
export function formatCount(value: number | bigint | null): string {
  return value === null ? "Unavailable" : groupedCount(value);
}

function formatDate(value: string | null): string {
  if (value === null) return "Unavailable";
  return (
    new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(value)) + " UTC"
  );
}

function textElement(document: Document, className: string, text: string): HTMLElement {
  const element = document.createElement("span");
  element.className = className;
  element.textContent = text;
  return element;
}

/** Appends one term and definition per row to a card's detail list. */
function appendDetailRows(
  document: Document,
  details: HTMLDListElement,
  rows: readonly (readonly [string, string])[],
): void {
  for (const [name, value] of rows) {
    const term = document.createElement("dt");
    term.textContent = name;
    const definition = document.createElement("dd");
    definition.textContent = value;
    details.append(term, definition);
  }
}

export function stat(
  document: Document,
  label: string,
  value: string,
  icon: string,
  emphasis = false,
): HTMLElement {
  const card = document.createElement("div");
  card.className = emphasis ? "viewer-stat viewer-stat-balance" : "viewer-stat";
  card.append(
    textElement(document, "viewer-stat-icon", icon),
    textElement(document, "viewer-stat-label", label),
    textElement(document, "viewer-stat-value", value),
  );
  return card;
}

export function resultCard(
  document: Document,
  result: AddressResult,
  metadata: ExternalActivityAdapter,
): HTMLElement {
  const { label, asset } = metadata;
  const decimals = result.decimals ?? metadata.decimals;
  const card = document.createElement("article");
  card.className = "viewer-activity-card viewer-address-card direction-neutral";
  const head = document.createElement("div");
  head.className = "viewer-activity-head";
  const title = document.createElement("div");
  title.append(
    textElement(
      document,
      "viewer-direction",
      result.token === undefined
        ? `${label} public address`
        : `${asset} on ${result.token.networkName}`,
    ),
    textElement(document, "viewer-position", result.address),
  );
  head.append(
    title,
    textElement(document, "viewer-amount", formatAtomic(result.balanceAtomic, asset, decimals)),
  );
  const details = document.createElement("dl");
  const rows: Array<readonly [string, string]> = [
    ["Current balance", formatAtomic(result.balanceAtomic, asset, decimals)],
    ["Total received", formatAtomic(result.history.totalReceivedAtomic, asset, decimals)],
    ["Total sent", formatAtomic(result.history.totalSentAtomic, asset, decimals)],
    // A token's fees are paid in its network's own coin, which its details name.
    ...(result.token === undefined
      ? [["Total fees", formatAtomic(result.history.totalFeesAtomic, asset, decimals)] as const]
      : []),
    ["Transactions", formatCount(result.history.transactionCount)],
    ["Pending transactions", formatCount(result.history.pendingTransactionCount)],
    ["First seen", formatDate(result.history.firstSeen)],
    ["Last seen", formatDate(result.history.lastSeen)],
    ...(result.accounts === undefined
      ? []
      : [
          [
            "Account IDs",
            result.accounts.length === 0
              ? result.deletedAccounts === undefined
                ? "None on the network"
                : "None in use"
              : result.accounts.map(({ id }) => id).join(", "),
          ] as const,
        ]),
    ...(result.accounts === undefined || result.accounts.length < 2
      ? []
      : [
          [
            "Account balances",
            result.accounts
              .map(({ id, balance }) => `${id}: ${formatAtomic(balance, asset, decimals)}`)
              .join(", "),
          ] as const,
        ]),
    ...(result.deletedAccounts === undefined
      ? []
      : [["Deleted accounts", result.deletedAccounts.join(", ")] as const]),
    ...(result.nonce === null || metadata.nonceLabel === undefined
      ? []
      : [[metadata.nonceLabel, groupedCount(result.nonce)] as const]),
    ...(result.blockHeight === null
      ? []
      : [["Account query block height", groupedCount(result.blockHeight)] as const]),
    ...(result.details ?? []),
    ["History source", result.history.source],
  ];
  appendDetailRows(document, details, rows);
  card.append(head, details);
  return card;
}

/** The card class and title of each direction, as Dash Core's transaction cards name them. */
const DIRECTIONS: Readonly<
  Record<PublicTransactionRecord["direction"], { className: string; label: string }>
> = Object.freeze({
  received: { className: "direction-received", label: "Received" },
  sent: { className: "direction-sent", label: "Sent / spent" },
  self: { className: "direction-self", label: "Self / change" },
  related: { className: "direction-neutral", label: "Related transaction" },
});

/** One transaction of a loaded address, as `metadata`'s coin writes its amounts. */
export function transactionCard(
  document: Document,
  record: PublicTransactionRecord,
  metadata: Pick<ExternalActivityAdapter, "asset" | "decimals">,
): HTMLElement {
  const { asset, decimals } = metadata;
  const direction = DIRECTIONS[record.direction];
  const net = BigInt(record.netAtomic);
  const card = document.createElement("article");
  card.className = `viewer-activity-card viewer-address-card ${direction.className}`;
  const head = document.createElement("div");
  head.className = "viewer-activity-head";
  const title = document.createElement("div");
  title.append(
    textElement(document, "viewer-direction", direction.label),
    textElement(document, "viewer-position", record.hash),
  );
  head.append(
    title,
    textElement(
      document,
      `viewer-amount${net < 0n ? " negative" : net > 0n ? " positive" : ""}`,
      `${net > 0n ? "+" : ""}${formatAtomic(net, asset, decimals)}`,
    ),
  );
  const details = document.createElement("dl");
  appendDetailRows(document, details, [
    ["Date / time", formatDate(record.time)],
    ["Block height", groupedCount(record.height)],
    ["Script result", record.valid ? "Valid" : "Script failed: only its collateral moved"],
    ["Outputs received by address", formatAtomic(record.receivedAtomic, asset, decimals)],
    ["Inputs spent from address", formatAtomic(record.sentAtomic, asset, decimals)],
    [
      "Transaction fee",
      record.feeAtomic === null
        ? "Not paid by this address"
        : formatAtomic(record.feeAtomic, asset, decimals),
    ],
    ["Native assets moved", groupedCount(record.assetsMoved)],
  ] as const);
  card.append(head, details);
  return card;
}
