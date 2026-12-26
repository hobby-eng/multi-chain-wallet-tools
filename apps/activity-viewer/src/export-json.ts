import { transactionJsonData } from "./export-transaction.js";
import { isCoreHashState } from "./export-model.js";
import type { PlatformIdentityLookupSnapshot } from "@ckd/dash-network/platform-identity-source.js";
import { ShieldedActivityState } from "@ckd/dash-network/shielded-activity-state.js";
import { directionCountsAgree } from "@ckd/dash-network/platform-proof-index.js";
import { CoreActivityState } from "./core-activity-state.js";
import { IdentityHistoryCoverage } from "@ckd/dash-network/identity-history-coverage.js";
import type { ViewerSingleExportState } from "./export-model.js";

function groupedIdentityProofs(snapshot: PlatformIdentityLookupSnapshot): unknown[] {
  const grouped = new Map<
    string,
    { proof: PlatformIdentityLookupSnapshot["proofs"][number]; responseCount: number }
  >();
  for (const proof of snapshot.proofs) {
    const key = [
      proof.height,
      proof.coreChainLockedHeight,
      proof.protocolVersion,
      proof.responseTimeMs,
    ].join(":");
    const existing = grouped.get(key);
    if (existing === undefined) grouped.set(key, { proof, responseCount: 1 });
    else existing.responseCount += 1;
  }
  return [...grouped.values()].map(({ proof, responseCount }) => ({ ...proof, responseCount }));
}

function identityJsonData(state: Extract<ViewerSingleExportState, { mode: "identity" }>): unknown {
  const { snapshot } = state;
  return {
    query: {
      kind: snapshot.inputKind,
      label: snapshot.inputLabel,
      value: snapshot.lookupValue,
      publicKeyHashHex: snapshot.publicKeyHashHex,
      resolvedDpnsName: snapshot.resolvedDpnsName,
      resolvedDpnsDocumentId: snapshot.resolvedDpnsDocumentId,
      resolvedRegistrationTransactionHash: snapshot.resolvedRegistrationTransactionHash,
      requests: snapshot.requests,
      proofs: groupedIdentityProofs(snapshot),
    },
    identities: snapshot.identities.map((identity) => {
      const result = state.histories.find(({ identifier }) => identifier === identity.identifier);
      const history = result?.history ?? null;
      const coverage = new IdentityHistoryCoverage(result);
      // What the proof says of the identity; its history from the index follows when it came.
      const proven = {
        identifier: identity.identifier,
        identifierHex: identity.identifierHex,
        names: identity.dpnsNames,
        state: {
          balanceCredits: identity.balanceCredits,
          revision: identity.revision,
          nonce: identity.nonce,
        },
        keys: identity.publicKeys,
      };
      if (history === null)
        return { ...proven, history: null, historyError: result?.error ?? null };
      return {
        ...proven,
        history: {
          historyWarnings: coverage.warnings,
          historyCoverage: coverage.status,
          source: {
            provider: history.provider,
            endpoint: history.endpoint,
            indexStatus: history.indexStatus,
            indexedHeight: history.indexedHeight,
            indexedTimeMs: history.indexedTimeMs,
            requests: history.requests,
          },
          explorerState: {
            owner: history.owner,
            balanceCredits: history.explorerBalanceCredits,
            revision: history.explorerRevision,
            nonce: history.explorerNonce,
            systemIdentity: history.systemIdentity,
          },
          registration: {
            timestampMs: history.registeredAtMs,
            type: history.registrationType,
            transactionHash: history.registrationTransactionHash,
            fundingSource: history.registrationFundingSource,
            coreTransactionHash: history.fundingCoreTransactionHash,
            coreTransactionOutputIndex: history.fundingCoreTransactionOutputIndex,
            coreTransactionError: history.fundingCoreTransactionError,
          },
          totals: {
            transactions: history.totalTransactions,
            transfers: history.totalTransfers,
            documents: history.totalDocuments,
            dataContracts: history.totalDataContracts,
            gasSpentCredits: history.totalGasSpentCredits,
            averageGasSpentCredits: history.averageGasSpentCredits,
            explorerReportedTopUps: history.totalTopUps,
            explorerReportedTopUpCredits: history.totalTopUpsCredits,
            withdrawals: history.totalWithdrawals,
            withdrawalCredits: history.totalWithdrawalsCredits,
            lastWithdrawalHash: history.lastWithdrawalHash,
            lastWithdrawalTimestampMs: history.lastWithdrawalTimestampMs,
          },
          aliases: history.aliases,
          activity: history.activity,
          documents: history.documents,
          dataContracts: history.dataContracts,
          withdrawals: history.withdrawals,
          tokens: history.tokens,
          historyLimit: history.historyLimit,
        },
        historyError: result?.error ?? null,
      };
    }),
  };
}

/** Projects public activity with explicit auxiliary-history coverage and exact monetary integers. */
export class ViewerJson {
  /** Returns a public data projection; BigInts remain exact for the shared serializer. */
  static data(state: ViewerSingleExportState): unknown {
    if (state.mode === "identity") return identityJsonData(state);
    if (isCoreHashState(state)) return transactionJsonData(state);
    if (state.mode === "platform") {
      const { snapshot, history } = state;
      return {
        address: snapshot.address,
        state: {
          exists: snapshot.exists,
          balanceCredits: snapshot.balanceCredits,
          nonce: snapshot.nonce,
          proofHeight: snapshot.proofHeight,
          coreChainLockedHeight: snapshot.coreChainLockedHeight,
          protocolVersion: snapshot.protocolVersion,
          responseTimeMs: snapshot.responseTimeMs,
        },
        history: {
          provider: history.provider,
          endpoint: history.endpoint,
          base58Address: history.base58Address,
          totals: {
            transitions: history.totalTransitions,
            incomingTransitions: history.incomingTransitions,
            outgoingTransitions: history.outgoingTransitions,
            directionCountsAgree: directionCountsAgree(history),
            incomingCredits: history.totalIncomingCredits,
            outgoingCredits: history.totalOutgoingCredits,
          },
          explorerState: {
            balanceCredits: history.explorerBalanceCredits,
            nonce: history.explorerNonce,
          },
          transitions: history.transitions,
          historyLimit: history.historyLimit,
          indexStatus: history.indexStatus,
          indexedHeight: history.indexedHeight,
          indexedTimeMs: history.indexedTimeMs,
          requests: history.requests,
        },
      };
    }
    if (state.mode === "core") {
      const { snapshot } = state;
      return {
        address: snapshot.address,
        provider: snapshot.provider,
        endpoint: snapshot.endpoint,
        balance: new CoreActivityState(snapshot).balance,
        transactionCount: snapshot.transactionCount,
        pendingCount: snapshot.pendingCount,
        omittedCount: snapshot.omittedCount,
        transactions: snapshot.transactions.map((transaction) => ({
          ...transaction,
          confirmationStatus: CoreActivityState.confirmationStatus(transaction),
        })),
        historyLimit: snapshot.historyLimit,
        indexStatus: snapshot.indexStatus,
        indexedHeight: snapshot.indexedHeight,
        indexedTimeMs: snapshot.indexedTimeMs,
        requests: snapshot.requests,
      };
    }
    const activity = new ShieldedActivityState(state.snapshot);
    return {
      keyCapability: state.snapshot.keyKind,
      complete: state.snapshot.complete,
      summary: {
        scannedNotes: state.snapshot.scannedNotes,
        proofHeight: state.snapshot.proofHeight,
        protocolVersion: state.snapshot.protocolVersion,
        balanceCredits: activity.balance,
        externalReceivedCredits: state.snapshot.receivedExternal,
        externalSentCredits: state.snapshot.sentExternal,
        selfChangeCredits: state.snapshot.selfOrChange,
        visibleReceivedCredits: state.snapshot.receivedVisible,
        visibleSentCredits: state.snapshot.sentVisible,
      },
      notes: state.snapshot.records.map((record) => {
        const spendStatus = activity.noteSpendStatus(record);
        return {
          ...record,
          spent: spendStatus === "unknown" ? null : spendStatus === "spent",
          spendStatus,
        };
      }),
    };
  }
}

/** Compatibility entry point for one public JSON data projection. */
export function viewerJsonData(state: ViewerSingleExportState): unknown {
  return ViewerJson.data(state);
}
