import type { CoreTransactionLookupSnapshot } from "@ckd/dash-network/core-transaction-lookup.js";
import type { ViewerNetwork } from "@ckd/dash-network/types.js";
import type { CoreHashExportState } from "./export.js";
import type { ActivityViewerView } from "./view.js";

interface DashTransactionActivityOptions {
  view: ActivityViewerView;
  queryCoreTransaction: typeof import("@ckd/dash-network/core-transaction-lookup.js").queryCoreTransaction;
  cancelled(): boolean;
}

/** The result state of a transaction or masternode lookup, by the kind the lookup named. */
export function coreHashState(snapshot: CoreTransactionLookupSnapshot): CoreHashExportState {
  return snapshot.lookup === "masternode"
    ? { mode: "masternode", network: snapshot.network, snapshot }
    : { mode: "transaction", network: snapshot.network, snapshot };
}

/** The status line of a finished lookup: what was found, and what the index does not hold. */
export function coreHashStatus(snapshot: CoreTransactionLookupSnapshot): string {
  const { transaction, masternode } = snapshot;
  if (transaction === null)
    return "DashScan's synchronized index holds no transaction with this hash.";
  if (snapshot.masternodeError !== null)
    return "Masternode registration loaded. Its masternode could not be read from DashScan.";
  if (masternode === null) return "Transaction loaded.";
  if (masternode.state === null)
    return "Masternode registration loaded. DashScan's current masternode list has no entry for it.";
  return `Masternode loaded with ${masternode.activity.length.toLocaleString()} of ${masternode.activityTotal.toLocaleString()} transactions of its addresses.`;
}

/** Runs one transaction or masternode lookup at DashScan and its diagnostic presentation. */
export async function runDashTransactionActivity(
  options: DashTransactionActivityOptions,
  network: ViewerNetwork,
  value: string,
  signal: AbortSignal,
): Promise<CoreHashExportState> {
  const { view } = options;
  const limit = Number(view.historyLimitInput.value);
  view.setStatus(`Querying a Dash Core ${network} transaction…`);
  view.setDiagnosticDetail(
    "Checking DashScan synchronization, then loading the transaction and, for a masternode registration, the masternode.",
  );
  const started = performance.now();
  const snapshot = await options.queryCoreTransaction(value, network, limit, signal);
  const state = coreHashState(snapshot);
  // A lookup that settles after Cancel or Clear writes no figure either (AUD-037-API003).
  if (options.cancelled()) return state;
  view.addRemoteDuration(performance.now() - started);
  view.setRequestCount(snapshot.requests);
  view.renderTransaction(snapshot);
  view.setDiagnosticSource(snapshot.endpoint);
  view.setDiagnosticProof(`DashScan ok · Core height ${snapshot.indexedHeight.toLocaleString()}`);
  view.setDiagnosticRemoteTime(snapshot.indexedTimeMs);
  view.setStatus(coreHashStatus(snapshot));
  view.finishDiagnostics(
    `DashScan reported a synchronized index at Core height ${snapshot.indexedHeight.toLocaleString()}. The lookup took ${snapshot.requests} request(s).`,
  );
  return state;
}
