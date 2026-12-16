// The lookup of one Dash Core transaction, or of a masternode by its ProTx hash, at DashScan. A
// masternode's ProTx hash is the ID of its registration (ProRegTx), so both read that transaction;
// for a ProRegTx the masternode's current state and the newest transactions of its addresses come
// with it. Only the hash leaves the page.
import { isExactRecord } from "@ckd/core/records.js";
import { normalizeCoreHashLookupInput, type CoreHashLookupKind } from "./core-hash-lookup-input.js";
import {
  PROVIDER_REGISTRATION,
  readCoreTransactionDetail,
  type CoreTransactionDetail,
} from "./core-transaction-detail.js";
import {
  DASHSCAN_ENDPOINTS,
  DASHSCAN_HTTP,
  DASHSCAN_NAME,
  readDashScanTip,
  requireDashScanSynchronized,
} from "./dashscan-index.js";
import {
  MasternodeError,
  readDashScanMasternode,
  type MasternodeSnapshot,
} from "./dashscan-masternode.js";
import { DashHistoryBudget } from "./history-budget.js";
import { MISSING_RESOURCE, type FetchLike } from "./provider-http.js";
import type { ViewerNetwork } from "./types.js";

/** A transaction or masternode lookup; a null transaction is one DashScan's index does not hold. */
export interface CoreTransactionLookupSnapshot {
  readonly kind: "core-transaction";
  readonly lookup: CoreHashLookupKind;
  readonly hash: string;
  readonly network: ViewerNetwork;
  readonly provider: string;
  readonly endpoint: string;
  readonly transaction: CoreTransactionDetail | null;
  /** Present for a masternode registration (ProRegTx) whose masternode could be read. */
  readonly masternode: MasternodeSnapshot | null;
  /**
   * Why the masternode of a registration looked up by txid: could not be read; the transaction
   * stays shown. A protx: lookup fails instead.
   */
  readonly masternodeError: string | null;
  readonly historyLimit: number;
  readonly indexedHeight: number;
  readonly indexedTimeMs: number;
  /** The requests made; after a failed masternode read, a floor that counts that read as one. */
  readonly requests: number;
}

/**
 * DashScan's answer for a transaction its index does not hold: exactly this body, no other field
 * (AUD-035-FUN003).
 */
function transactionNotFound(body: unknown): boolean {
  return isExactRecord(body, { error: "Transaction not found" });
}

/**
 * Looks up `value`, txid:<hash> or protx:<hash>, on `network`: DashScan's synchronization, its
 * latest block, the transaction and, for a ProRegTx, the masternode with up to `historyLimit`
 * transactions of its addresses. A masternode lookup of another transaction type is refused
 * (MasternodeError "core.masternode.registration"); a hash the index does not hold is a result
 * without a transaction.
 */
export async function queryCoreTransaction(
  value: string,
  network: ViewerNetwork,
  historyLimit: number,
  signal?: AbortSignal,
  fetcher: FetchLike = fetch,
): Promise<CoreTransactionLookupSnapshot> {
  const lookup = normalizeCoreHashLookupInput(value);
  DashHistoryBudget.admit(historyLimit, "Transaction history limit");
  const endpoint = DASHSCAN_ENDPOINTS[network];
  await requireDashScanSynchronized(fetcher, network, signal);
  const [tip, answer] = await Promise.all([
    readDashScanTip(fetcher, network, signal),
    DASHSCAN_HTTP.fetchJsonOrMissing(
      fetcher,
      `${endpoint}/transaction/${lookup.hash}`,
      signal,
      transactionNotFound,
    ),
  ]);
  const transaction =
    answer === MISSING_RESOURCE ? null : readCoreTransactionDetail(answer, lookup.hash, network);
  const registration = transaction?.type === PROVIDER_REGISTRATION;
  if (lookup.kind === "masternode" && transaction !== null && !registration)
    throw new MasternodeError("core.masternode.registration");
  let masternode: MasternodeSnapshot | null = null;
  let masternodeError: string | null = null;
  try {
    if (registration)
      masternode = await readDashScanMasternode(
        fetcher,
        network,
        lookup.hash,
        historyLimit,
        signal,
      );
  } catch (cause) {
    // A transaction lookup keeps the transaction it read and shows why its masternode could not
    // be read, a network failure (a TypeError of fetch) included; a masternode lookup and a
    // cancelled lookup fail whole.
    if (lookup.kind === "masternode" || signal?.aborted === true || !(cause instanceof Error))
      throw cause;
    masternodeError = cause.message;
  }
  return {
    kind: "core-transaction",
    lookup: lookup.kind,
    hash: lookup.hash,
    network,
    provider: DASHSCAN_NAME,
    endpoint,
    transaction,
    masternode,
    masternodeError,
    historyLimit,
    ...tip,
    requests: 3 + (masternode?.requests ?? (masternodeError === null ? 0 : 1)),
  };
}
