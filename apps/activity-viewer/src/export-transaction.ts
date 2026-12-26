// The export of a transaction or masternode lookup: its JSON projection and its CSV records (the
// transaction, each input and output, the masternode and the transactions of its addresses), with
// amounts as exact integers in duffs.
import type { CsvValue } from "@ckd/export/csv.js";
import type { CoreTransactionDetail } from "@ckd/dash-network/core-transaction-detail.js";
import type { MasternodeSnapshot } from "@ckd/dash-network/dashscan-masternode.js";
import { CoreActivityState } from "./core-activity-state.js";
import {
  CSV_HEADER,
  csvRecord,
  directionFromNet,
  metadata,
  timestamp,
  type CsvRecord,
} from "./export-csv-record.js";
import { exportQueryLabel } from "./export-labels.js";
import type { CoreHashExportState } from "./export-model.js";

/** `record` with its confirmation status, as the CSV and an address's JSON transactions give it. */
function withStatus<T extends Parameters<typeof CoreActivityState.confirmationStatus>[0]>(
  record: T,
): T & { confirmationStatus: string } {
  return { ...record, confirmationStatus: CoreActivityState.confirmationStatus(record) };
}

/** The public JSON projection of a transaction or masternode lookup; amounts stay bigints. */
export function transactionJsonData(state: CoreHashExportState): unknown {
  const { snapshot } = state;
  const { transaction, masternode } = snapshot;
  return {
    lookup: snapshot.lookup,
    hash: snapshot.hash,
    provider: snapshot.provider,
    endpoint: snapshot.endpoint,
    indexedHeight: snapshot.indexedHeight,
    indexedTimeMs: snapshot.indexedTimeMs,
    requests: snapshot.requests,
    found: transaction !== null,
    transaction: transaction === null ? null : withStatus(transaction),
    masternode:
      masternode === null ? null : { ...masternode, activity: masternode.activity.map(withStatus) },
    masternodeError: snapshot.masternodeError,
  };
}

type RecordFields = Omit<CsvRecord, "queryLabel" | "resourceId" | "source">;

function transactionRecords(transaction: CoreTransactionDetail): RecordFields[] {
  const { txid } = transaction;
  return [
    {
      recordType: "transaction",
      recordId: txid,
      timestamp: timestamp(transaction.timestampMs),
      status: CoreActivityState.confirmationStatus(transaction),
      type: transaction.type,
      direction: "related",
      amountAtomic: transaction.outputTotalDuffs,
      amountUnit: "duffs",
      transactionHash: txid,
      blockHeight: transaction.blockHeight,
      metadata: metadata([
        ["confirmations", transaction.confirmations],
        ["instant_locked", transaction.instantLocked],
        ["chain_locked", transaction.chainLocked],
        ["input_total_duffs", transaction.inputTotalDuffs],
        ["fee_duffs", transaction.feeDuffs],
        ["size_bytes", transaction.sizeBytes],
        ["coinjoin", transaction.coinjoin],
        ["block_hash", transaction.blockHash],
        ["pro_tx_hash", transaction.proTxHash],
        ...transaction.special.map(({ key, value }): [string, string] => [key, String(value)]),
      ]),
    },
    ...transaction.inputs.map((input, at): RecordFields => ({
      recordType: "transaction_input",
      recordId: `${txid}:input:${at}`,
      direction: "sent",
      amountAtomic: input.amountDuffs,
      amountUnit: "duffs",
      transactionHash: txid,
      metadata: metadata([
        ["address", input.address],
        ["previous_txid", input.previousTxid],
        ["previous_index", input.previousIndex],
      ]),
    })),
    ...transaction.outputs.map((output): RecordFields => ({
      recordType: "transaction_output",
      recordId: `${txid}:${output.index}`,
      direction: "received",
      amountAtomic: output.valueDuffs,
      amountUnit: "duffs",
      transactionHash: txid,
      metadata: metadata([
        ["address", output.address],
        ["shared_addresses", output.sharedAddresses.length === 0 ? null : output.sharedAddresses],
        ["script_type", output.scriptType],
        ["spent_by_txid", output.spentByTxid],
      ]),
    })),
  ];
}

function masternodeRecords(hash: string, masternode: MasternodeSnapshot): RecordFields[] {
  const { state } = masternode;
  if (state === null) return [{ recordType: "masternode", recordId: hash, status: "not_listed" }];
  return [
    {
      recordType: "masternode",
      recordId: hash,
      timestamp: timestamp(state.indexUpdatedMs),
      status: state.status,
      type: state.type,
      blockHeight: state.lastPaidBlock,
      metadata: metadata([
        ["pose_penalty_score", state.posPenaltyScore],
        ["service_address", state.serviceAddress],
        ["payout_address", state.payoutAddress],
        ["owner_address", state.ownerAddress],
        ["voting_address", state.votingAddress],
        ["collateral_address", state.collateralAddress],
        ["collateral_outpoint", state.collateralOutpoint],
        ["operator_public_key", state.operatorPublicKey],
        ["platform_node_id", state.platformNodeId],
        ["last_paid_block", state.lastPaidBlock],
        ["last_paid_time", timestamp(state.lastPaidTimeMs)],
        ["consecutive_payments", state.consecutivePayments],
        ["activity_total", masternode.activityTotal],
        ["activity_loaded", masternode.activity.length],
        ["history_limit", masternode.historyLimit],
      ]),
    },
    ...masternode.activity.map((activity): RecordFields => ({
      recordType: "masternode_transaction",
      recordId: activity.txid,
      timestamp: timestamp(activity.timestampMs),
      status: CoreActivityState.confirmationStatus(activity),
      type: activity.type,
      direction: directionFromNet(activity.payoutNetDuffs),
      amountAtomic: activity.payoutNetDuffs,
      amountUnit: "duffs",
      transactionHash: activity.txid,
      blockHeight: activity.blockHeight,
      metadata: metadata([
        ["confirmations", activity.confirmations],
        ["amount_meaning", "net for the payout address"],
        ["payout_received_duffs", activity.payoutReceivedDuffs],
      ]),
    })),
  ];
}

/** The CSV header and records of a transaction or masternode lookup. */
export function transactionCsvRows(state: CoreHashExportState, generatedAt: string): CsvValue[][] {
  const { snapshot } = state;
  const queryLabel = exportQueryLabel(state);
  const records: RecordFields[] =
    snapshot.transaction === null
      ? [
          {
            recordType: "transaction",
            recordId: snapshot.hash,
            status: "not_found",
            blockHeight: snapshot.indexedHeight,
            metadata: metadata([["indexed_height", snapshot.indexedHeight]]),
          },
        ]
      : [
          ...transactionRecords(snapshot.transaction),
          ...(snapshot.masternodeError === null
            ? []
            : [
                {
                  recordType: "masternode",
                  recordId: snapshot.hash,
                  status: "failed",
                  metadata: metadata([["message", snapshot.masternodeError]]),
                },
              ]),
          ...(snapshot.masternode === null
            ? []
            : masternodeRecords(snapshot.hash, snapshot.masternode)),
        ];
  return [
    CSV_HEADER,
    ...records.map((record) =>
      csvRecord(state.mode, state.network, generatedAt, {
        queryLabel,
        resourceId: snapshot.hash,
        source: snapshot.provider,
        ...record,
      }),
    ),
  ];
}
