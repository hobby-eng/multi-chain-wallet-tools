import { isExactRecord } from "@ckd/core/records.js";
import { DashHistoryBudget } from "./history-budget.js";
import { MISSING_RESOURCE, type FetchLike } from "./provider-http.js";
import type { ViewerNetwork } from "./types.js";
import {
  DASHSCAN_ENDPOINTS,
  DASHSCAN_HTTP,
  readDashScanTip,
  requireDashScanSynchronized,
} from "./dashscan-index.js";
import type { CoreAddressTransaction } from "./core-transaction.js";
import { CoreAddressHistory } from "./core-address-history.js";
import { validateCoreAddress } from "./address-forms.js";
export type { CoreAddressTransaction } from "./core-transaction.js";

/**
 * A Dash Core address's balance and history from DashScan: amounts in duffs, and its newest
 * transactions up to `historyLimit`, read at the index's height.
 */
export interface CoreAddressSnapshot {
  kind: "core";
  provider: string;
  address: string;
  network: ViewerNetwork;
  balanceDuffs: bigint;
  unconfirmedDuffs: bigint;
  totalReceivedDuffs: bigint;
  totalSentDuffs: bigint;
  /** The confirmed transactions, as DashScan's summary counts them. */
  transactionCount: number;
  /** The pending transactions, which `transactions` lists first. */
  pendingCount: number;
  /** The confirmed and pending transactions that `historyLimit` leaves out of `transactions`. */
  omittedCount: number;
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

export { DASHSCAN_ENDPOINTS } from "./dashscan-index.js";

const { object, requiredInteger, exactInteger: exactDuffs, fetchJsonOrMissing } = DASHSCAN_HTTP;

/**
 * DashScan's own answer for an address its index has not seen on chain: 404 with exactly this body
 * (AddressesController.getAddress), and no other field. Any other 404, such as a proxy's page, a
 * missing route or the same field beside a route's error, is a failure, never an empty address
 * (AUD-035-FUN003).
 */
function addressNotFound(body: unknown): boolean {
  return isExactRecord(body, { error: "Address not found" });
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
  await requireDashScanSynchronized(fetcher, network, signal);

  requests += 2;
  const [{ indexedHeight, indexedTimeMs }, summaryValue] = await Promise.all([
    readDashScanTip(fetcher, network, signal),
    fetchJsonOrMissing(
      fetcher,
      `${endpoint}/address/${encodeURIComponent(address)}`,
      signal,
      addressNotFound,
    ),
  ]);

  if (summaryValue === MISSING_RESOURCE) {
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
      pendingCount: 0,
      omittedCount: 0,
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
    pendingCount: history.pendingCount,
    omittedCount: history.omittedCount,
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

/**
 * Reads the balance and history of the Dash Core address `addressInput` on `network` from DashScan,
 * at most `historyLimit` (1 to 1,000) transactions. Throws on an invalid address or limit, an index
 * that is behind or answers inconsistently, and on cancellation through `signal`.
 */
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
