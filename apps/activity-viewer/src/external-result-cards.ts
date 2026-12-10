// The cards of the Viewer's coins besides Dash: a loaded address's card with its rows, and the
// summary's stat cards, with their amounts and dates as text. Every value is set as text, never as
// HTML, since a provider's answer (a native asset's name among them) is another party's text.
import { AtomicAmount } from "@ckd/core/atomic-amount.js";
import type { AddressResult, ExternalActivityAdapter } from "./external-activity.js";

export function formatAtomic(
  value: bigint | string | null,
  asset: string,
  decimals: number,
): string {
  if (value === null) return "Unavailable";
  const atomic = typeof value === "bigint" ? value : BigInt(value);
  return `${AtomicAmount.format(atomic, decimals, { negativeSign: "−", whole: (value) => value.toLocaleString() })} ${asset}`;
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
  const { label, asset, decimals } = metadata;
  const card = document.createElement("article");
  card.className = "viewer-activity-card viewer-address-card direction-neutral";
  const head = document.createElement("div");
  head.className = "viewer-activity-head";
  const title = document.createElement("div");
  title.append(
    textElement(document, "viewer-direction", `${label} public address`),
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
    ["Total fees", formatAtomic(result.history.totalFeesAtomic, asset, decimals)],
    ["Transactions", result.history.transactionCount?.toLocaleString() ?? "Unavailable"],
    [
      "Pending transactions",
      result.history.pendingTransactionCount?.toLocaleString() ?? "Unavailable",
    ],
    ["First seen", formatDate(result.history.firstSeen)],
    ["Last seen", formatDate(result.history.lastSeen)],
    ...(result.accounts === undefined
      ? []
      : [
          [
            "Account IDs",
            result.accounts.length === 0
              ? "None on the network"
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
    ...(result.nonce === null || metadata.nonceLabel === undefined
      ? []
      : [[metadata.nonceLabel, result.nonce.toLocaleString()] as const]),
    ...(result.blockHeight === null
      ? []
      : [["Account query block height", result.blockHeight.toLocaleString()] as const]),
    ...(result.details ?? []),
    ["History source", result.history.source],
  ];
  for (const [name, value] of rows) {
    const term = document.createElement("dt");
    term.textContent = name;
    const definition = document.createElement("dd");
    definition.textContent = value;
    details.append(term, definition);
  }
  card.append(head, details);
  return card;
}
