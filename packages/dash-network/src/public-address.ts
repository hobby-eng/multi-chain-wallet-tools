import { AtomicAmount } from "@ckd/core/atomic-amount.js";
import { DashHistoryBudget } from "./history-budget.js";
import { createProviderHttp, ProviderHttpError, type FetchLike } from "./provider-http.js";
import type { ViewerNetwork } from "./types.js";
import type { CoreAddressTransaction } from "./core-transaction.js";
import { CoreAddressHistory } from "./core-address-history.js";
import { validateCoreAddress } from "./address-forms.js";
export type { CoreAddressTransaction } from "./core-transaction.js";

export interface CoreAddressSnapshot {
  kind: "core";
  provider: string;
  address: string;
  network: ViewerNetwork;
  balanceDuffs: bigint;
  unconfirmedDuffs: bigint;
  totalReceivedDuffs: bigint;
  totalSentDuffs: bigint;
  transactionCount: number;
  transactions: CoreAddressTransaction[];
  historyLimit: number;
  endpoint: string;
  indexStatus: "ok";
  indexedHeight: number;
  indexedTimeMs: number;
  requests: number;
}

interface CoreAddressProvider {
  readonly id: string;
  readonly displayName: string;
  endpoint(network: ViewerNetwork): string;
  query(
    address: string,
    network: ViewerNetwork,
    historyLimit: number,
    signal: AbortSignal | undefined,
    fetcher: FetchLike,
  ): Promise<CoreAddressSnapshot>;
}

/** The DashScan origin of each network, which every Core-chain lookup of the tools asks. */
export const DASHSCAN_ENDPOINTS: Readonly<Record<ViewerNetwork, string>> = {
  mainnet: "https://dashscan.pshenmic.dev",
  testnet: "https://testnet.dashscan.pshenmic.dev",
};

const {
  object,
  requiredInteger,
  exactInteger: exactDuffs,
  fetchJson,
} = createProviderHttp("DashScan");

/**
 * Adapter helper for a `CoreAddressProvider` that reports decimal DASH instead
 * of exact duffs. DashScan reports integer duffs and does not need it; it is
 * kept and vector-tested so a second provider cannot be added with a lossy
 * float conversion written inline.
 */
export function dashDecimalToDuffs(value: unknown): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value !== "number" && typeof value !== "string") return 0n;
  const text = typeof value === "number" ? value.toFixed(8) : value.trim();
  if (text.length > 110) throw new Error("Decimal DASH amount exceeds the safety limit.");
  if (!/^(-?)(\d{1,100})(?:\.(\d{0,8}))?$/u.test(text)) return 0n;
  return AtomicAmount.parseDecimal(text, 8) ?? 0n;
}

async function queryDashScan(
  address: string,
  network: ViewerNetwork,
  historyLimit: number,
  signal: AbortSignal | undefined,
  fetcher: FetchLike,
): Promise<CoreAddressSnapshot> {
  const endpoint = DASHSCAN_ENDPOINTS[network];
  let requests = 0;
  requests += 1;
  const status = object(await fetchJson(fetcher, `${endpoint}/status`, signal), "index status");
  if (status.status !== "ok")
    throw new Error("DashScan reports that its index is not synchronized with Dash Core.");

  requests += 2;
  const [tipValue, summaryValue] = await Promise.all([
    fetchJson(fetcher, `${endpoint}/blocks?page=1&limit=1&order=desc`, signal),
    fetchJson(fetcher, `${endpoint}/address/${encodeURIComponent(address)}`, signal).catch(
      (cause: unknown) => {
        if (cause instanceof ProviderHttpError && cause.status === 404) return null;
        throw cause;
      },
    ),
  ]);
  const tipPage = object(tipValue, "latest-block page");
  const tipItems = Array.isArray(tipPage.resultSet) ? tipPage.resultSet : [];
  if (tipItems.length !== 1) throw new Error("DashScan did not return its latest indexed block.");
  const tip = object(tipItems[0], "latest indexed block");
  const indexedHeight = requiredInteger(tip.height, "latest indexed block height");
  const indexedTimeMs = typeof tip.timestamp === "string" ? Date.parse(tip.timestamp) : Number.NaN;
  if (!Number.isFinite(indexedTimeMs))
    throw new Error("DashScan returned an invalid latest indexed block time.");

  if (summaryValue === null) {
    return {
      kind: "core",
      provider: DASHSCAN_CORE_PROVIDER.displayName,
      address,
      network,
      balanceDuffs: 0n,
      unconfirmedDuffs: 0n,
      totalReceivedDuffs: 0n,
      totalSentDuffs: 0n,
      transactionCount: 0,
      transactions: [],
      historyLimit,
      endpoint,
      indexStatus: "ok",
      indexedHeight,
      indexedTimeMs,
      requests,
    };
  }

  const summary = object(summaryValue, "address summary");
  if (summary.address !== address)
    throw new Error("Core explorer returned a summary for a different or missing address.");
  const balanceDuffs = exactDuffs(summary.balance, "address balance");
  const totalReceivedDuffs = exactDuffs(summary.received, "total received");
  const totalSentDuffs = exactDuffs(summary.sent, "total sent");
  const transactionCount = requiredInteger(summary.txCount, "transaction count");
  const history = await new CoreAddressHistory(
    address,
    endpoint,
    historyLimit,
    signal,
    fetcher,
  ).read(transactionCount);
  requests += history.requests;
  // Difference between the reported balance and the confirmed inflow minus
  // outflow. It equals the mempool delta only if the provider includes
  // unconfirmed value in `balance` and excludes it from `received`/`sent`;
  // that is not documented, so the value is presented as a discrepancy rather
  // than asserted to be a pending amount.
  const confirmedNet = totalReceivedDuffs - totalSentDuffs;
  return {
    kind: "core",
    provider: DASHSCAN_CORE_PROVIDER.displayName,
    address,
    network,
    balanceDuffs,
    unconfirmedDuffs: balanceDuffs - confirmedNet,
    totalReceivedDuffs,
    totalSentDuffs,
    transactionCount,
    transactions: history.transactions,
    historyLimit,
    endpoint,
    indexStatus: "ok",
    indexedHeight,
    indexedTimeMs,
    requests,
  };
}

const DASHSCAN_CORE_PROVIDER: CoreAddressProvider = {
  id: "dashscan",
  displayName: "DashScan",
  endpoint(network) {
    return DASHSCAN_ENDPOINTS[network];
  },
  query: queryDashScan,
};

export async function queryCoreAddress(
  addressInput: string,
  network: ViewerNetwork,
  historyLimit: number,
  signal?: AbortSignal,
  fetcher: FetchLike = fetch,
  provider: CoreAddressProvider = DASHSCAN_CORE_PROVIDER,
): Promise<CoreAddressSnapshot> {
  const address = validateCoreAddress(addressInput, network);
  DashHistoryBudget.admit(historyLimit, "Transaction history limit");
  return provider.query(address, network, historyLimit, signal, fetcher);
}
